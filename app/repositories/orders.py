from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import OrderStatus
from app.models.order import Order


async def lock_next_expired(session: AsyncSession, as_of: datetime, after_id: int) -> Order | None:
    return await session.scalar(
        select(Order)
        .where(
            Order.id > after_id,
            Order.status == OrderStatus.pending_payment,
            Order.external_payment_id.is_not(None),
            Order.reserved_until <= as_of,
        )
        .order_by(Order.id)
        .limit(1)
        .with_for_update(skip_locked=True)
    )


async def get_for_update(session: AsyncSession, order_id: int) -> Order | None:
    return await session.scalar(select(Order).where(Order.id == order_id).with_for_update())


async def add(session: AsyncSession, order: Order) -> Order:
    session.add(order)
    await session.flush()
    return order


async def list_for_user(
    session: AsyncSession,
    user_id: int,
    limit: int,
    offset: int,
) -> list[Order]:
    statement = (
        select(Order)
        .where(Order.user_id == user_id)
        .order_by(Order.created_at.desc(), Order.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list((await session.scalars(statement)).all())


async def count_for_user(session: AsyncSession, user_id: int) -> int:
    statement = select(func.count()).select_from(Order).where(Order.user_id == user_id)
    return int(await session.scalar(statement) or 0)
