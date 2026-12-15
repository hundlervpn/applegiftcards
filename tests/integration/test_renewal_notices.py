import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, Mock

from sqlalchemy import select

from app.models.enums import SubscriptionStatus
from app.models.gift_card import GiftCard
from app.models.order import Order
from app.models.price import Price
from app.models.subscription import Subscription
from app.models.user import User
from app.services.payments import RecurringPayment
from app.services.scheduler import run_billing_tick
from app.services.tokens import create_access_token

NOW = datetime(2026, 12, 14, 12, 30, tzinfo=timezone.utc)
DUE = NOW + timedelta(hours=24)
AMOUNT = Decimal("1299.95")


async def seed(factory, stock):
    await stock(price=str(AMOUNT))
    async with factory() as session:
        owner = User(email="subscriber@example.com")
        session.add(owner)
        await session.flush()
        subscription = Subscription(
            user_id=owner.id, nominal_usd=10, payment_method_id="saved-method", next_billing_at=DUE
        )
        session.add(subscription)
        await session.commit()
        return subscription.id, {"Authorization": "Bearer " + create_access_token(owner.id)}


async def change_price(factory):
    async with factory() as session:
        price = await session.get(Price, 10)
        price.price_rub = Decimal("1599.99")
        await session.commit()


async def test_reminder_once_per_period_and_price_survives_change(
    session_factory, stock, smtp, client, monkeypatch
):
    sid, headers = await seed(session_factory, stock)
    await run_billing_tick(session_factory, now=lambda: NOW - timedelta(seconds=1))
    smtp.assert_not_awaited()
    await asyncio.gather(*(run_billing_tick(session_factory, now=lambda: NOW) for _ in range(3)))
    await change_price(session_factory)
    await run_billing_tick(session_factory, now=lambda: NOW + timedelta(hours=1))
    smtp.assert_awaited_once()
    mail = smtp.await_args.args[0]
    assert mail["To"] == "subscriber@example.com"
    assert "15.12.2026 в 12:30 UTC" in mail.get_content()
    assert "1299.95 ₽" in mail.get_content()
    assert "saved-method" not in mail.get_content()
    monkeypatch.setattr(
        "app.services.user_subscriptions.get_card_masks",
        AsyncMock(return_value={"saved-method": "**** 4242"}),
    )
    response = await client.get("/api/v1/me/subscriptions", headers=headers)
    assert response.status_code == 200
    assert Decimal(response.json()["subscriptions"][0]["price_rub"]) == AMOUNT

    pay = AsyncMock(
        return_value=RecurringPayment(
            external_payment_id="renewal",
            status="succeeded",
            paid=True,
            amount_value=AMOUNT,
            currency="RUB",
        )
    )
    deliver = Mock()
    monkeypatch.setattr("app.services.recurring_payments.create_recurring_payment", pay)
    monkeypatch.setattr("app.services.recurring_payments.enqueue_gift_card_delivery", deliver)
    await run_billing_tick(session_factory, now=lambda: DUE)
    pay.assert_awaited_once()
    assert pay.await_args.kwargs["amount_rub"] == AMOUNT
    deliver.assert_called_once()
    async with session_factory() as session:
        order = await session.scalar(select(Order))
        card = await session.scalar(select(GiftCard).where(GiftCard.order_id == order.id))
        assert card.sale_price_rub == order.total_amount_rub == AMOUNT
        assert order.items[0]["price_rub"] == "1299.95"
        subscription = await session.get(Subscription, sid)
        assert subscription.next_billing_at == DUE + timedelta(days=30)
        assert subscription.renewal_price_rub is None and subscription.renewal_notified_at is None
    await run_billing_tick(session_factory, now=lambda: NOW + timedelta(days=30))
    assert smtp.await_count == 2
    assert "1599.99 ₽" in smtp.await_args.args[0].get_content()


async def test_cancellation_after_notice_stops_charge(
    session_factory, stock, smtp, client, monkeypatch
):
    sid, headers = await seed(session_factory, stock)
    await run_billing_tick(session_factory, now=lambda: NOW)
    smtp.assert_awaited_once()
    monkeypatch.setattr(
        "app.services.subscription_cancellation.enqueue_subscription_cancelled_email", Mock()
    )
    result = await client.post(f"/api/v1/subscriptions/{sid}/cancel", headers=headers)
    assert result.status_code == 200
    charge = AsyncMock()
    await run_billing_tick(session_factory, now=lambda: DUE, charge=charge)
    charge.assert_not_awaited()
    smtp.assert_awaited_once()
    async with session_factory() as session:
        assert (await session.get(Subscription, sid)).status == SubscriptionStatus.cancelled
        assert await session.scalar(select(Order)) is None


async def test_smtp_failure_retries_without_repricing(session_factory, stock, smtp):
    sid, _ = await seed(session_factory, stock)
    smtp.side_effect = [TimeoutError(), ({}, "accepted")]
    await run_billing_tick(session_factory, now=lambda: NOW)
    async with session_factory() as session:
        subscription = await session.get(Subscription, sid)
        assert subscription.renewal_price_rub == AMOUNT
        assert subscription.renewal_notified_at is None
    await change_price(session_factory)
    for minutes in (10, 20):
        await run_billing_tick(session_factory, now=lambda: NOW + timedelta(minutes=minutes))
    assert smtp.await_count == 2
    assert "1299.95 ₽" in smtp.await_args.args[0].get_content()


async def test_bank_retry_keeps_price_without_another_reminder(
    session_factory, stock, smtp, monkeypatch
):
    sid, _ = await seed(session_factory, stock)
    await run_billing_tick(session_factory, now=lambda: NOW)
    pay = AsyncMock(
        side_effect=[
            RecurringPayment(
                external_payment_id="declined",
                status="canceled",
                paid=False,
                amount_value=AMOUNT,
                currency="RUB",
            ),
            RecurringPayment(
                external_payment_id="accepted",
                status="succeeded",
                paid=True,
                amount_value=AMOUNT,
                currency="RUB",
            ),
        ]
    )
    monkeypatch.setattr("app.services.recurring_payments.create_recurring_payment", pay)
    monkeypatch.setattr("app.services.recurring_payments.utcnow", lambda: DUE)
    monkeypatch.setattr("app.services.recurring_payments.enqueue_gift_card_delivery", Mock())
    monkeypatch.setattr("app.services.recurring_payments.enqueue_dunning_notice", Mock())
    await run_billing_tick(session_factory, now=lambda: DUE)
    await change_price(session_factory)
    async with session_factory() as session:
        assert (await session.get(Subscription, sid)).status == SubscriptionStatus.past_due
    await run_billing_tick(session_factory, now=lambda: DUE + timedelta(days=1))
    smtp.assert_awaited_once()
    assert [call.kwargs["amount_rub"] for call in pay.await_args_list] == [AMOUNT, AMOUNT]
