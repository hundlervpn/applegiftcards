import logging
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.models.enums import SubscriptionStatus
from app.repositories import prices, users
from app.repositories.subscriptions import SubscriptionRepository
from app.services.email import send_renewal_email

logger = logging.getLogger(__name__)


async def send_renewal_notices(maker: async_sessionmaker[AsyncSession], as_of: datetime) -> None:
    after_id = 0
    while True:
        async with maker() as session:
            repository = SubscriptionRepository(session)
            subscription = await repository.lock_next_renewal_notice(as_of, after_id)
            if subscription is None:
                return
            after_id = subscription.id
            owner = await users.get_by_id(session, subscription.user_id)
            if owner is None or not owner.is_active:
                continue
            recipient = owner.email
            if subscription.renewal_price_rub is None:
                price = await prices.get_by_nominal(session, subscription.nominal_usd)
                if price is None:
                    continue
                subscription.renewal_price_rub = price.price_rub
                billing_at = subscription.next_billing_at
                await session.commit()
                subscription = await repository.get_for_update(after_id)
                if (
                    subscription is None
                    or subscription.status != SubscriptionStatus.active
                    or subscription.next_billing_at != billing_at
                    or subscription.renewal_notified_at is not None
                    or subscription.renewal_price_rub is None
                ):
                    continue
            try:
                await send_renewal_email(
                    recipient=recipient,
                    subscription_id=subscription.id,
                    nominal_usd=subscription.nominal_usd,
                    billing_at=subscription.next_billing_at,
                    amount_rub=subscription.renewal_price_rub,
                )
            except Exception:
                logger.warning("Renewal notice failed for subscription %s, will retry", after_id)
            else:
                subscription.renewal_notified_at = as_of
            await session.commit()
