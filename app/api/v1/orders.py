from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.openapi import TOO_MANY_REQUESTS_RESPONSE, UNAUTHORIZED_RESPONSE, error_response
from app.config import Settings, get_settings
from app.db.session import get_db
from app.dependencies import BearerCredentials, get_current_user
from app.rate_limit import TOO_MANY_REQUESTS_DETAIL, limiter, order_create_limit
from app.schemas.order import OneTimeOrderCreate, OneTimeOrderResponse
from app.services.inventory import GiftCardUnavailableError
from app.services.order_checkout import create_one_time_order_checkout
from app.services.orders import NominalNotForSaleError
from app.services.payments import (
    AcquirerBadResponseError,
    AcquirerConfigurationError,
    AcquirerUnavailableError,
)

router = APIRouter(prefix="/orders", tags=["orders"])


@router.post(
    "/one-time",
    status_code=201,
    response_model=OneTimeOrderResponse,
    summary="Создать разовый заказ или оформить подписку",
    description=(
        "Разовый заказ доступен без входа. Для подписки передайте is_subscription=true "
        "и access_token через Authorize (BearerAuth). Email должен совпадать с адресом "
        "владельца токена. После успешной оплаты подписка появится в /me/subscriptions."
    ),
    openapi_extra={"security": [{}]},
    responses={
        401: UNAUTHORIZED_RESPONSE,
        403: error_response(
            "Email подписки не совпадает с адресом владельца токена.",
            mismatch="Subscription email must match your account",
        ),
        429: TOO_MANY_REQUESTS_RESPONSE,
    },
)
@limiter.limit(order_create_limit, error_message=TOO_MANY_REQUESTS_DETAIL)
async def create_one_time_order(
    request: Request,
    body: OneTimeOrderCreate,
    credentials: BearerCredentials,
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OneTimeOrderResponse:
    owner = await get_current_user(credentials, db) if body.is_subscription else None
    if owner is not None and str(body.email).strip().lower() != owner.email.strip().lower():
        raise HTTPException(status_code=403, detail="Subscription email must match your account")
    try:
        checkout = await create_one_time_order_checkout(
            db,
            email=owner.email if owner else str(body.email),
            nominal_usd=body.nominal_usd,
            settings=settings,
            subscription_owner_id=owner.id if owner else None,
        )
    except NominalNotForSaleError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except GiftCardUnavailableError as exc:
        raise HTTPException(
            status_code=409,
            detail="No gift cards are available for this nominal",
        ) from exc
    except AcquirerConfigurationError as exc:
        raise HTTPException(
            status_code=503,
            detail="Payment provider is not configured",
        ) from exc
    except AcquirerUnavailableError as exc:
        raise HTTPException(
            status_code=503,
            detail="Payment provider is unavailable",
        ) from exc
    except AcquirerBadResponseError as exc:
        raise HTTPException(
            status_code=502,
            detail="Payment provider returned an invalid response",
        ) from exc
    return OneTimeOrderResponse(
        order_id=checkout.order_id,
        payment_url=checkout.payment_url,
    )
