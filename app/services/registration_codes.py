import hmac
import math
import secrets
from datetime import datetime, timedelta, timezone

from aiosmtplib import SMTPException
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.registration_code import RegistrationCode
from app.models.user import User
from app.services.email import EmailConfigurationError, send_registration_code

LIFETIME = timedelta(minutes=10)
RESEND_INTERVAL = timedelta(minutes=1)
MAX_ATTEMPTS = 5


class CodeThrottled(Exception):
    def __init__(self, wait: timedelta):
        self.retry_after = math.ceil(wait.total_seconds())


class CodeDeliveryFailed(Exception):
    pass


class InvalidRegistrationCode(Exception):
    pass


def _digest(user: User, code: str) -> str:
    payload = f"guest-registration:{user.id}:{user.email}:{code}".encode()
    return hmac.digest(get_settings().jwt_secret_key.encode(), payload, "sha256").hex()


async def send_code(session: AsyncSession, user: User) -> None:
    challenge = await session.get(RegistrationCode, user.id)
    now = datetime.now(timezone.utc)
    if challenge is None:
        challenge = RegistrationCode(user_id=user.id)
        session.add(challenge)
    else:
        interval = LIFETIME if challenge.attempts >= MAX_ATTEMPTS else RESEND_INTERVAL
        remaining = challenge.issued_at + interval - now
        if remaining > timedelta(0):
            raise CodeThrottled(remaining)

    code = f"{secrets.randbelow(100_000_000):08d}"
    while _digest(user, code) == challenge.digest:
        code = f"{secrets.randbelow(100_000_000):08d}"
    challenge.digest = _digest(user, code)
    challenge.issued_at = now
    challenge.attempts = 0
    await session.commit()
    try:
        await send_registration_code(user.email, code, int(LIFETIME.total_seconds() // 60))
    except (EmailConfigurationError, SMTPException, OSError) as exc:
        await session.execute(
            update(RegistrationCode)
            .where(RegistrationCode.user_id == user.id, RegistrationCode.issued_at == now)
            .values(digest="")
        )
        await session.commit()
        raise CodeDeliveryFailed() from exc


async def consume_code(session: AsyncSession, user: User, code: str) -> None:
    challenge = await session.get(RegistrationCode, user.id)
    if (
        not challenge
        or not challenge.digest
        or challenge.issued_at + LIFETIME <= datetime.now(timezone.utc)
    ):
        raise InvalidRegistrationCode()
    if challenge.attempts >= MAX_ATTEMPTS:
        raise InvalidRegistrationCode()
    if not hmac.compare_digest(challenge.digest, _digest(user, code)):
        challenge.attempts += 1
        await session.commit()
        raise InvalidRegistrationCode()
    await session.delete(challenge)
