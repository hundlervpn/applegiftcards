import asyncio
from datetime import timedelta

import httpx
import pytest

from app.models.enums import GiftCardStatus, OrderStatus
from app.models.gift_card import GiftCard
from app.models.order import Order
from app.services import payment_reconciliation
from app.services.payment_reconciliation import reconcile_payments


async def deadline(factory, order_id):
    async with factory() as session:
        order = await session.get(Order, order_id)
        assert order.external_payment_id == f"payment-{order_id}"
        assert order.reserved_until == order.created_at + timedelta(minutes=15)
        return order.reserved_until


async def test_cancel_releases_only_expired_reservation(
    stock, checkout, session_factory, provider, smtp
):
    first, second = await stock(2)
    order_id = await checkout()
    other = await checkout()
    until = await deadline(session_factory, order_id)
    provider.notification(order_id, "canceled")
    await reconcile_payments(session_factory, until - timedelta(microseconds=1))
    assert all(r.method == "POST" for r in provider.requests)
    await reconcile_payments(session_factory, until)
    await reconcile_payments(session_factory, until)
    assert sum(r.method == "GET" for r in provider.requests) == 1
    async with session_factory() as session:
        assert (await session.get(Order, order_id)).status == OrderStatus.cancelled
        card = await session.get(GiftCard, first)
        assert card.status == GiftCardStatus.available
        assert card.order_id is None and card.sale_price_rub is None
        reserved = await session.get(GiftCard, second)
        assert reserved.status == GiftCardStatus.reserved and reserved.order_id == other
    smtp.assert_not_awaited()


@pytest.mark.parametrize(
    "case",
    ["pending", "waiting_for_capture", "http", "timeout", "amount", "currency", "metadata", "id"],
)
async def test_uncertain_payment_stays_reserved_then_succeeds(
    case, stock, checkout, session_factory, provider, smtp
):
    (card_id,) = await stock(1)
    order_id = await checkout()
    until = await deadline(session_factory, order_id)
    data = provider.notification(order_id, "canceled")["object"]

    def response(request):
        if case == "timeout":
            raise httpx.ReadTimeout("timeout", request=request)
        if case == "http":
            return httpx.Response(503)
        if case in {"pending", "waiting_for_capture"}:
            data["status"] = case
        elif case == "amount":
            data["amount"]["value"] = "10.00"
        elif case == "currency":
            data["amount"]["currency"] = "USD"
        elif case == "metadata":
            data["metadata"]["order_id"] = "999"
        else:
            data["id"] = "different-payment"
        return httpx.Response(200, json=data)

    provider.respond = response
    await reconcile_payments(session_factory, until)
    async with session_factory() as session:
        assert (await session.get(Order, order_id)).status == OrderStatus.pending_payment
        assert (await session.get(GiftCard, card_id)).status == GiftCardStatus.reserved
    smtp.assert_not_awaited()
    provider.respond = None
    provider.notification(order_id)
    await reconcile_payments(session_factory, until + timedelta(minutes=1))
    async with session_factory() as session:
        assert (await session.get(Order, order_id)).status == OrderStatus.delivered
        assert (await session.get(GiftCard, card_id)).status == GiftCardStatus.sold
    smtp.assert_awaited_once()


async def test_parallel_webhook_and_poll_issue_once(
    client, stock, checkout, session_factory, provider, smtp, monkeypatch
):
    first, second = await stock(2)
    order_id = await checkout()
    until = await deadline(session_factory, order_id)
    payload = provider.notification(order_id)
    entered = asyncio.Event()
    release = asyncio.Event()
    fetch = payment_reconciliation.fetch_payment

    async def hold_fetch(payment_id, settings):
        entered.set()
        await release.wait()
        return await fetch(payment_id, settings)

    monkeypatch.setattr(payment_reconciliation, "fetch_payment", hold_fetch)
    async with asyncio.timeout(5):
        poll = asyncio.create_task(reconcile_payments(session_factory, until))
        await entered.wait()
        webhook = asyncio.create_task(client.post("/api/v1/payments/webhook", json=payload))
        await reconcile_payments(session_factory, until)
        release.set()
        await poll
        assert (await webhook).status_code == 200
    smtp.assert_awaited_once()
    async with session_factory() as session:
        assert (await session.get(Order, order_id)).status == OrderStatus.delivered
        assert (await session.get(GiftCard, first)).status == GiftCardStatus.sold
        assert (await session.get(GiftCard, second)).status == GiftCardStatus.available
