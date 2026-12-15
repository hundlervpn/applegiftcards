import asyncio
import logging
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.config import get_settings
from app.db.session import get_session_maker
from app.models.enums import GiftCardStatus, OrderStatus
from app.models.order import Order
from app.repositories.inventory import lock_reserved_cards_for_order
from app.repositories.orders import lock_next_expired
from app.services.alerts import notify_low_stock_task
from app.services.email import send_gift_card_code_email
from app.services.order_fulfillment import (
    GiftCardDelivery,
    fulfill_verified_payment,
    mark_order_delivered,
    payment_order_id,
)
from app.services.payment_webhooks import (
    InvalidYooKassaNotification,
    YooKassaVerificationUnavailable,
    fetch_payment,
)

logger = logging.getLogger(__name__)


async def reconcile_locked_order(session: AsyncSession, order: Order) -> GiftCardDelivery | None:
    if not order.external_payment_id or order.status != OrderStatus.pending_payment:
        return None
    payment = await fetch_payment(order.external_payment_id, get_settings())
    if (
        payment.id != order.external_payment_id
        or payment_order_id(payment) != order.id
        or payment.amount.currency != "RUB"
        or payment.amount.value != order.total_amount_rub
    ):
        logger.warning("Payment details differ for order %s, keeping reservation", order.id)
        return None
    if payment.status == "succeeded":
        return await fulfill_verified_payment(session, payment)
    if payment.status == "canceled":
        for card in await lock_reserved_cards_for_order(session, order.id):
            card.status = GiftCardStatus.available
            card.order_id = None
            card.sale_price_rub = None
        order.status = OrderStatus.cancelled
        await session.commit()
    return None


async def reconcile_payments(maker: async_sessionmaker[AsyncSession], as_of: datetime) -> None:
    after_id = 0
    while True:
        async with maker() as session:
            order = await lock_next_expired(session, as_of, after_id)
            if order is None:
                return
            after_id = order.id
            try:
                delivery = await reconcile_locked_order(session, order)
            except (InvalidYooKassaNotification, YooKassaVerificationUnavailable):
                logger.warning("Payment lookup for order %s will be retried", after_id)
                continue
            except Exception:
                logger.exception("Could not reconcile order %s", after_id)
                continue
        if delivery is not None:
            try:
                await send_gift_card_code_email(delivery)
                await mark_order_delivered(delivery.order_id)
                await notify_low_stock_task()
            except Exception:
                logger.exception("Post-payment processing failed for order %s", after_id)


async def run_payment_scheduler() -> None:
    while True:
        try:
            await reconcile_payments(get_session_maker(), datetime.now(timezone.utc))
        except Exception:
            logger.exception("Payment reconciliation failed")
        await asyncio.sleep(60)
