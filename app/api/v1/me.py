from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.openapi import (
    FORBIDDEN_RESPONSE,
    ORDER_HISTORY_RESPONSE,
    UNAUTHORIZED_RESPONSE,
    error_response,
)
from app.db.session import get_db
from app.dependencies import CurrentUser
from app.schemas.me import OrderHistoryResponse, ProfileResponse
from app.services.order_history import OrderHistoryUnavailable, list_user_orders
from app.services.user_profile import deactivate_user

router = APIRouter(prefix="/me", tags=["me"])


@router.get(
    "",
    response_model=ProfileResponse,
    summary="Получить адрес электронной почты владельца аккаунта",
    description="Возвращает только email текущего пользователя для заполнения заказа после входа или обновления токена.",
    responses={
        200: {
            "description": "Адрес из профиля владельца токена.",
            "content": {"application/json": {"example": {"email": "buyer@example.com"}}},
        },
        401: UNAUTHORIZED_RESPONSE,
    },
)
async def get_my_profile(user: CurrentUser) -> ProfileResponse:
    return ProfileResponse(email=user.email)


@router.delete(
    "",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Деактивация текущего пользователя",
    description=(
        "Деактивирует владельца JWT access-токена и отменяет все его подписки "
        "со статусом active или past_due в одной транзакции. "
        "Финансовая история, заказы и купленные карты сохраняются. "
        "После деактивации вход, обновление токенов и доступ к защищённым ручкам запрещены."
    ),
    responses={
        204: {
            "description": "Аккаунт деактивирован, автопродление подписок отменено. Тело ответа отсутствует."
        },
        401: UNAUTHORIZED_RESPONSE,
        403: FORBIDDEN_RESPONSE,
    },
)
async def delete_my_account(
    user: CurrentUser,
    session: AsyncSession = Depends(get_db),
) -> Response:
    await deactivate_user(session, user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/orders",
    response_model=OrderHistoryResponse,
    summary="История заказов текущего пользователя",
    description=(
        "Возвращает только заказы владельца JWT access-токена, от новых к старым. "
        "Поддерживает limit/offset; total содержит число всех его заказов до пагинации. "
        "Для paid и delivered возвращаются купленные карты с расшифрованными кодами; "
        "для остальных статусов cards пуст. Идентификатор пользователя из параметров запроса не используется."
    ),
    responses={
        200: ORDER_HISTORY_RESPONSE,
        401: UNAUTHORIZED_RESPONSE,
        403: FORBIDDEN_RESPONSE,
        503: error_response(
            "Не удалось прочитать историю заказов или расшифровать код карты.",
            unavailable="Order history is unavailable",
        ),
    },
)
async def get_my_orders(
    user: CurrentUser,
    limit: int = Query(
        default=20, ge=1, le=100, description="Размер страницы: от 1 до 100 заказов"
    ),
    offset: int = Query(
        default=0, ge=0, description="Количество заказов, пропускаемых с начала истории"
    ),
    session: AsyncSession = Depends(get_db),
) -> OrderHistoryResponse:
    try:
        orders, total = await list_user_orders(
            session,
            user.id,
            limit=limit,
            offset=offset,
        )
    except OrderHistoryUnavailable as exc:
        raise HTTPException(status_code=503, detail="Order history is unavailable") from exc
    return OrderHistoryResponse(orders=orders, total=total)
