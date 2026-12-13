from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.openapi import (
    EMAIL_CONFLICT_RESPONSE,
    INVALID_CREDENTIALS_RESPONSE,
    INVALID_REFRESH_RESPONSE,
    TOKEN_PAIR_RESPONSE,
    TOO_MANY_REQUESTS_RESPONSE,
    error_response,
)
from app.db.session import get_db
from app.rate_limit import TOO_MANY_REQUESTS_DETAIL, limiter, login_limit, register_limit
from app.schemas.auth import (
    RefreshRequest,
    RegistrationPending,
    TokenResponse,
    UserLogin,
    UserRegister,
)
from app.services import auth as auth_service
from app.services.auth import (
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    InvalidRefreshTokenError,
)
from app.services.registration_codes import (
    CodeDeliveryFailed,
    CodeThrottled,
    InvalidRegistrationCode,
)
from app.services.tokens import TokenDecodeError, TokenExpiredError

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    status_code=201,
    response_model=TokenResponse,
    summary="Регистрация пользователя",
    description=(
        "Создаёт пользователя и выдаёт пару JWT access/refresh. Email нормализуется: "
        "пробелы по краям удаляются, символы приводятся к нижнему регистру. "
        "Пароль содержит минимум 8 символов, хотя бы одну букву и цифру, не более 72 байт UTF-8. "
        "Если на этот email уже оформляли заказ без регистрации, отправляет код на почту "
        "и возвращает 202 без токенов. Код действует 10 минут, повторная отправка через минуту. "
        "После 202 повторите запрос с тем же email, выбранным паролем и verification_code. "
        "После пяти ошибок дождитесь истечения срока кода и запросите новый. "
        "При успехе вернётся 201 с токенами, прежние заказы и подписки сохранятся."
    ),
    responses={
        201: TOKEN_PAIR_RESPONSE,
        202: {
            "model": RegistrationPending,
            "description": "Подтвердите email гостя кодом из письма.",
        },
        400: error_response(
            "Код подтверждения неверен, просрочен или исчерпаны попытки.",
            invalid="Invalid or expired verification code",
        ),
        409: EMAIL_CONFLICT_RESPONSE,
        429: {
            **TOO_MANY_REQUESTS_RESPONSE,
            "description": "Превышен лимит запросов или повторных отправок кода. Повторите через Retry-After секунд.",
        },
        503: error_response("Не удалось отправить код.", unavailable="Email delivery unavailable"),
    },
)
@limiter.limit(register_limit, error_message=TOO_MANY_REQUESTS_DETAIL)
async def register(
    request: Request,
    body: UserRegister,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse | JSONResponse:
    try:
        result = await auth_service.register_user(
            db,
            email=str(body.email),
            password=body.password,
            verification_code=body.verification_code,
        )
    except InvalidRegistrationCode as exc:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code") from exc
    except CodeThrottled as exc:
        raise HTTPException(
            status_code=429,
            detail=TOO_MANY_REQUESTS_DETAIL,
            headers={"Retry-After": str(exc.retry_after)},
        ) from exc
    except CodeDeliveryFailed as exc:
        raise HTTPException(status_code=503, detail="Email delivery unavailable") from exc
    except EmailAlreadyRegisteredError as exc:
        raise HTTPException(
            status_code=409,
            detail="User with this email already exists",
        ) from exc
    if result is None:
        return JSONResponse(status_code=202, content=RegistrationPending().model_dump())
    _, access_token, refresh_token = result
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Вход по email и паролю",
    description=(
        "Проверяет email и пароль и выдаёт пару JWT access/refresh. Email нормализуется. "
        "Неверный пароль, неизвестный email и неактивный пользователь дают одинаковый ответ 401. "
        "Access-токен используется для запросов к личному кабинету через BearerAuth."
    ),
    responses={
        200: TOKEN_PAIR_RESPONSE,
        401: INVALID_CREDENTIALS_RESPONSE,
        429: TOO_MANY_REQUESTS_RESPONSE,
    },
)
@limiter.limit(login_limit, error_message=TOO_MANY_REQUESTS_DETAIL)
async def login(
    request: Request,
    body: UserLogin,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    try:
        _, access_token, refresh_token = await auth_service.login_user(
            db,
            email=str(body.email),
            password=body.password,
        )
    except InvalidCredentialsError as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Обновление пары JWT",
    description=(
        "Принимает refresh_token в JSON и выпускает пару access/refresh для активного пользователя. "
        "Заголовок Authorization не требуется. Access-токен нельзя использовать вместо refresh-токена. "
        "Ранее выданные токены не отзываются этим запросом и действуют до своего срока истечения."
    ),
    responses={200: TOKEN_PAIR_RESPONSE, 401: INVALID_REFRESH_RESPONSE},
)
async def refresh(
    body: RefreshRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    try:
        _, access_token, refresh_token = await auth_service.refresh_token_pair(
            db,
            refresh_token=body.refresh_token,
        )
    except TokenExpiredError as exc:
        raise HTTPException(status_code=401, detail="Token has expired") from exc
    except (TokenDecodeError, InvalidRefreshTokenError) as exc:
        raise HTTPException(status_code=401, detail="Invalid refresh token") from exc
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)
