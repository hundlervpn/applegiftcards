from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User


async def get_by_email(
    session: AsyncSession, email: str, *, for_update: bool = False
) -> User | None:
    email = email.strip().lower()
    statement = select(User).where(User.email == email)
    if for_update:
        statement = statement.with_for_update(key_share=True).execution_options(
            populate_existing=True
        )
    return await session.scalar(statement)


async def get_by_id(session: AsyncSession, user_id: int) -> User | None:
    return await session.get(User, user_id)


async def get_for_update(session: AsyncSession, user_id: int) -> User | None:
    statement = (
        select(User)
        .where(User.id == user_id)
        .with_for_update(key_share=True)
        .execution_options(populate_existing=True)
    )
    return await session.scalar(statement)


async def get_or_create(session: AsyncSession, email: str) -> User:
    email = email.strip().lower()
    existing = await get_by_email(session, email)
    if existing is not None:
        return existing

    user = User(email=email)
    try:
        async with session.begin_nested():
            session.add(user)
            await session.flush()
    except IntegrityError:
        existing = await get_by_email(session, email)
        if existing is None:
            raise
        return existing
    return user
