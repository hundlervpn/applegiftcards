import asyncio
import re
from datetime import datetime, timedelta, timezone

import aiosmtplib
import httpx
import pytest
from sqlalchemy import select

from app.models.registration_code import RegistrationCode
from app.models.subscription import Subscription
from app.models.user import User
from app.services import tokens
from app.services.registration_codes import (
    LIFETIME,
    MAX_ATTEMPTS,
    InvalidRegistrationCode,
    consume_code,
)

REGISTER = "/api/v1/auth/register"
GUEST = {"email": "  Buyer@Example.COM  ", "password": "GuestPass123"}


def emailed_code(smtp):
    message = smtp.await_args.args[0]
    assert message["To"] == "buyer@example.com"
    return re.search(r"\b[0-9]{8}\b", message.get_content()).group()


async def test_guest_registration_sends_one_code_without_login(
    client, stock, checkout, db_session, smtp, caplog
):
    await stock()
    await checkout()
    results = await asyncio.gather(*(client.post(REGISTER, json=GUEST) for _ in range(2)))
    accepted, throttled = sorted(results, key=lambda r: r.status_code)
    assert accepted.status_code == 202
    assert accepted.json() == {"detail": "Email verification required"}
    assert throttled.status_code == 429
    assert 0 < int(throttled.headers["Retry-After"]) <= 60
    smtp.assert_awaited_once()
    code = emailed_code(smtp)
    assert code not in accepted.text + throttled.text + caplog.text
    user = await db_session.scalar(select(User))
    assert user.hashed_password is None
    challenge = await db_session.get(RegistrationCode, user.id)
    assert len(challenge.digest) == 64 and challenge.digest != code
    assert (await client.post("/api/v1/auth/login", json=GUEST)).status_code == 401
    responses = (await client.get("/openapi.json")).json()["paths"][REGISTER]["post"]["responses"]
    assert {"201", "202", "409", "429", "503"} <= set(responses)


async def test_expired_replaced_and_reused_codes_are_rejected(
    client, db_session, smtp, monkeypatch
):
    user = User(email="buyer@example.com")
    db_session.add(user)
    await db_session.commit()
    numbers = iter([123, 456])
    monkeypatch.setattr(
        "app.services.registration_codes.secrets.randbelow", lambda _: next(numbers)
    )
    assert (await client.post(REGISTER, json=GUEST)).status_code == 202
    first = emailed_code(smtp)
    challenge = await db_session.get(RegistrationCode, user.id)
    challenge.issued_at -= LIFETIME
    await db_session.commit()
    with pytest.raises(InvalidRegistrationCode):
        await consume_code(db_session, user, first)
    assert (await client.post(REGISTER, json=GUEST)).status_code == 202
    second = emailed_code(smtp)
    assert first != second
    await db_session.refresh(challenge)
    with pytest.raises(InvalidRegistrationCode):
        await consume_code(db_session, user, first)
    await consume_code(db_session, user, second)
    await db_session.commit()
    with pytest.raises(InvalidRegistrationCode):
        await consume_code(db_session, user, second)


async def test_code_attempt_limit_survives_new_sessions_and_blocks_resend(
    client, db_session, smtp, session_factory
):
    user = User(email="buyer@example.com")
    db_session.add(user)
    await db_session.commit()
    await client.post(REGISTER, json=GUEST)
    code = emailed_code(smtp)
    wrong = "1" * 8 if code != "1" * 8 else "2" * 8
    for _ in range(MAX_ATTEMPTS):
        async with session_factory() as session:
            with pytest.raises(InvalidRegistrationCode):
                await consume_code(session, user, wrong)
    with pytest.raises(InvalidRegistrationCode):
        await consume_code(db_session, user, code)
    challenge = await db_session.get(RegistrationCode, user.id)
    assert challenge.attempts == MAX_ATTEMPTS
    challenge.issued_at -= timedelta(minutes=2)
    await db_session.commit()
    assert (await client.post(REGISTER, json=GUEST)).status_code == 429
    smtp.assert_awaited_once()


async def test_inactive_guest_cannot_request_code(client, db_session, smtp):
    db_session.add(User(email="buyer@example.com", is_active=False))
    await db_session.commit()
    assert (await client.post(REGISTER, json=GUEST)).status_code == 409
    smtp.assert_not_awaited()


async def test_mail_failure_does_not_issue_credentials(client, db_session, smtp, caplog):
    db_session.add(User(email="buyer@example.com"))
    await db_session.commit()
    smtp.side_effect = aiosmtplib.SMTPException("private SMTP details")
    response = await client.post(REGISTER, json=GUEST)
    assert response.status_code == 503
    assert "private SMTP details" not in response.text + caplog.text
    user = await db_session.scalar(select(User))
    assert user.hashed_password is None
    with pytest.raises(InvalidRegistrationCode):
        await consume_code(db_session, user, emailed_code(smtp))


async def test_code_for_another_guest_is_rejected(client, db_session, smtp, monkeypatch):
    other = User(email="other@example.com")
    db_session.add_all([other, User(email="buyer@example.com")])
    await db_session.commit()
    numbers = iter([123, 456])
    monkeypatch.setattr(
        "app.services.registration_codes.secrets.randbelow", lambda _: next(numbers)
    )
    await client.post(REGISTER, json=GUEST)
    code = emailed_code(smtp)
    await client.post(REGISTER, json={**GUEST, "email": other.email})
    with pytest.raises(InvalidRegistrationCode):
        await consume_code(db_session, other, code)


async def test_guest_keeps_orders_codes_and_can_cancel_existing_subscription(
    client, db_session, stock, checkout, provider, smtp
):
    await stock()
    paid = await checkout()
    payment = provider.notification(paid)
    assert (await client.post("/api/v1/payments/webhook", json=payment)).status_code == 200
    pending = await checkout()
    owner = await db_session.scalar(select(User))
    subscription = Subscription(
        user_id=owner.id,
        nominal_usd=10,
        payment_method_id="legacy-method",
        next_billing_at=datetime.now(timezone.utc) + timedelta(days=1),
    )
    db_session.add(subscription)
    await db_session.commit()
    assert (await client.post(REGISTER, json=GUEST)).status_code == 202
    assert (await client.get("/api/v1/me/orders")).status_code == 401
    credentials = {**GUEST, "password": "ChosenPass456"}
    response = await client.post(
        REGISTER, json={**credentials, "verification_code": emailed_code(smtp)}
    )
    assert response.status_code == 201
    assert tokens.decode_access_token(response.json()["access_token"]) == owner.id
    assert tokens.decode_refresh_token(response.json()["refresh_token"]) == owner.id
    assert (await db_session.scalars(select(User.id))).all() == [owner.id]
    assert await db_session.get(RegistrationCode, owner.id) is None
    assert (await client.post("/api/v1/auth/login", json=GUEST)).status_code == 401
    login = await client.post("/api/v1/auth/login", json=credentials)
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    history = await client.get("/api/v1/me/orders", headers=headers)
    orders = {row["id"]: row for row in history.json()["orders"]}
    assert set(orders) == {paid, pending}
    assert orders[paid]["cards"] == [{"nominal_usd": 10, "code": "TEST-10-0"}]
    assert orders[pending]["cards"] == []

    provider.respond = lambda request: httpx.Response(
        200, json={"id": "legacy-method", "type": "bank_card", "card": {"last4": "4242"}}
    )
    subscriptions = await client.get("/api/v1/me/subscriptions", headers=headers)
    assert [s["id"] for s in subscriptions.json()["subscriptions"]] == [subscription.id]
    cancelled = await client.post(
        f"/api/v1/subscriptions/{subscription.id}/cancel", headers=headers
    )
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "cancelled"


async def test_one_confirmation_wins_and_password_cannot_be_overwritten(client, db_session, smtp):
    guest = User(email="buyer@example.com")
    db_session.add(guest)
    await db_session.commit()
    assert (await client.post(REGISTER, json=GUEST)).status_code == 202
    code = emailed_code(smtp)
    requests = [{**GUEST, "password": f"Choice{n}Pass"} for n in (1, 2)]
    results = await asyncio.gather(
        *(
            client.post(REGISTER, json={**request, "verification_code": code})
            for request in requests
        )
    )
    assert sorted(result.status_code for result in results) == [201, 409]
    for request, result in zip(requests, results, strict=True):
        login = await client.post("/api/v1/auth/login", json=request)
        assert login.status_code == (200 if result.status_code == 201 else 401)
    assert await db_session.get(RegistrationCode, guest.id) is None


async def test_confirmation_does_not_create_new_user_or_reactivate_guest(client, db_session, smtp):
    guest = User(email="buyer@example.com")
    db_session.add(guest)
    await db_session.commit()
    await client.post(REGISTER, json=GUEST)
    body = {**GUEST, "verification_code": emailed_code(smtp)}
    unknown = await client.post(REGISTER, json={**body, "email": "new@example.com"})
    assert unknown.status_code == 400
    guest.is_active = False
    await db_session.commit()
    assert (await client.post(REGISTER, json=body)).status_code == 409
    await db_session.refresh(guest)
    assert not guest.is_active and guest.hashed_password is None
    assert (await db_session.scalars(select(User.id))).all() == [guest.id]


async def test_invalid_confirmation_does_not_set_password_or_return_tokens(
    client, db_session, smtp
):
    guest = User(email="buyer@example.com")
    db_session.add(guest)
    await db_session.commit()
    await client.post(REGISTER, json=GUEST)
    code = emailed_code(smtp)
    wrong = "1" * 8 if code != "1" * 8 else "2" * 8
    for value, expected in [(wrong, 400), ("123", 422)]:
        response = await client.post(REGISTER, json={**GUEST, "verification_code": value})
        assert response.status_code == expected
        assert "access_token" not in response.json()
    await db_session.refresh(guest)
    assert guest.hashed_password is None
    assert (await db_session.get(RegistrationCode, guest.id)).attempts == 1
