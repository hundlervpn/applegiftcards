import json
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select

from app.models.enums import GiftCardStatus, SubscriptionStatus
from app.models.gift_card import GiftCard
from app.models.order import Order
from app.models.subscription import Subscription
from app.models.user import User
from app.repositories.subscriptions import SubscriptionRepository
from app.services import tokens

ORDERS = "/api/v1/orders/one-time"
SUBSCRIPTION = {"email": "Buyer@Example.COM", "nominal_usd": 10, "is_subscription": True}


async def test_rejected_subscription_does_not_create_payment_or_reserve_stock(
    client, db_session, stock, provider, smtp, integration_settings, monkeypatch
):
    await stock(1)
    owner = User(email="buyer@example.com")
    db_session.add(owner)
    await db_session.commit()
    valid = tokens.create_access_token(owner.id)
    with monkeypatch.context() as patch:
        patch.setattr(integration_settings, "access_token_expire_minutes", -1)
        expired = tokens.create_access_token(owner.id)
    for authorization in [
        None,
        "Basic abc",
        "Bearer invalid",
        f"Bearer {expired}",
        f"Bearer {tokens.create_refresh_token(owner.id)}",
    ]:
        headers = {"Authorization": authorization} if authorization else {}
        denied = await client.post(ORDERS, json=SUBSCRIPTION, headers=headers)
        assert denied.status_code == 401
        assert denied.headers["WWW-Authenticate"] == "Bearer"

    headers = {"Authorization": f"Bearer {valid}"}
    mismatch = await client.post(
        ORDERS, json={**SUBSCRIPTION, "email": "another@example.com"}, headers=headers
    )
    assert mismatch.status_code == 403
    owner.is_active = False
    await db_session.commit()
    assert (await client.post(ORDERS, json=SUBSCRIPTION, headers=headers)).status_code == 401
    assert provider.requests == []
    smtp.assert_not_awaited()
    assert (await db_session.scalars(select(User.id))).all() == [owner.id]
    assert await db_session.scalar(select(Order.id)) is None
    assert await db_session.scalar(select(Subscription.id)) is None
    card = await db_session.scalar(select(GiftCard))
    assert card.status == GiftCardStatus.available and card.order_id is None


async def test_subscription_belongs_to_buyer_and_only_buyer_can_cancel(
    client, db_session, stock, provider, smtp
):
    await stock()
    registered = await client.post(
        "/api/v1/auth/register", json={"email": "buyer@example.com", "password": "GuestPass123"}
    )
    access = registered.json()["access_token"]
    headers = {"Authorization": f"Bearer {access}"}
    owner_id = tokens.decode_access_token(access)
    created = await client.post(ORDERS, headers=headers, json=SUBSCRIPTION)
    assert created.status_code == 201
    order_id = created.json()["order_id"]
    assert (await db_session.get(Order, order_id)).user_id == owner_id
    payload = json.loads(provider.requests[0].content)
    assert payload["save_payment_method"] is True
    assert payload["metadata"]["is_subscription"] == "true"
    provider.payments[f"payment-{order_id}"]["payment_method"] = {
        "id": "saved-method",
        "saved": True,
        "type": "bank_card",
    }
    notification = provider.notification(order_id)
    for _ in range(2):
        response = await client.post("/api/v1/payments/webhook", json=notification)
        assert response.status_code == 200
    smtp.assert_awaited_once()
    subscription = (await db_session.scalars(select(Subscription))).one()
    assert subscription.user_id == owner_id and subscription.status == SubscriptionStatus.active
    provider.respond = lambda request: httpx.Response(
        200, json={"id": "saved-method", "type": "bank_card", "card": {"last4": "1234"}}
    )
    listing = await client.get("/api/v1/me/subscriptions", headers=headers)
    assert [row["id"] for row in listing.json()["subscriptions"]] == [subscription.id]
    cancel = f"/api/v1/subscriptions/{subscription.id}/cancel"
    other = User(email="other@example.com")
    db_session.add(other)
    await db_session.commit()
    foreign = {"Authorization": f"Bearer {tokens.create_access_token(other.id)}"}
    assert (await client.post(cancel, headers=foreign)).status_code == 403
    await db_session.refresh(subscription)
    assert subscription.status == SubscriptionStatus.active
    assert (await client.post(cancel, headers=headers)).status_code == 200
    await db_session.refresh(subscription)
    assert subscription.status == SubscriptionStatus.cancelled
    future = datetime.now(timezone.utc) + timedelta(days=60)
    repo = SubscriptionRepository(db_session)
    assert await repo.lock_next_due_for_billing(as_of=future) is None


@pytest.mark.parametrize("flags", [{}, {"is_subscription": False}])
async def test_guest_order_still_delivers_without_saving_payment_method(
    client, stock, provider, smtp, flags
):
    await stock()
    order = await client.post(
        ORDERS, json={"email": "guest@example.com", "nominal_usd": 10, **flags}
    )
    assert order.status_code == 201 and order.json()["payment_url"]
    assert "save_payment_method" not in json.loads(provider.requests[0].content)
    notification = provider.notification(order.json()["order_id"])
    assert (await client.post("/api/v1/payments/webhook", json=notification)).status_code == 200
    smtp.assert_awaited_once()
    assert smtp.await_args.args[0]["To"] == "guest@example.com"


async def test_openapi_documents_conditional_bearer_auth(client):
    operation = (await client.get("/openapi.json")).json()["paths"][ORDERS]["post"]
    assert {"BearerAuth": []} in operation["security"] and {} in operation["security"]
    assert "is_subscription=true" in operation["description"]
    assert {"201", "401", "403", "429"} <= set(operation["responses"])
