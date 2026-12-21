# AWE — agent context

«Окно в Европу» (AWE) — магазин Apple Gift Cards. Отвечай по-русски, кратко и по делу.
В отчёте отделяй сделанное от оставшегося и указывай, что проверено. Если просят
оценить решение или провести ревью, сначала покажи выводы. Не меняй макеты по ходу обсуждения.

## Где искать контекст

- [Контекст после защиты](docs/product/context.md) содержит решения команды и открытые вопросы.
  При изменении решения обнови соответствующий пункт с датой и основанием.
- Действующие требования ищи в `openspec/specs/`, предложения и их прогресс в
  `openspec/changes/`. [Пользовательские пути](docs/ux/README.md) фиксируют сверку
  на конкретном коммите. Сверяй их с актуальными требованиями и реализацией.
- [Архитектура](docs/architecture.md), `app/` и `tests/` описывают сервер.
  [Фронтенд](frontend/README.md) на React, TypeScript и Vite лежит в `frontend/`.
  При расхождении укажи отдельно, что согласовано, что нарисовано и что работает.

## Задачи и передача работы

- Jira [AWE 2.0!](https://luckynucky.atlassian.net/browse/DEV) использует ключ DEV.
  Перед созданием проверь дубли. Заголовок конкретный, описание в одно-два предложения
  без упоминаний ассистентов и процесса общения. Для статуса проверяй саму задачу,
  связанные PR и актуальный main. Коллега мог уже завершить работу.
- Основной репозиторий `hundlervpn/applegiftcards`, ветки `tasks/dev-<номер>-<тема>`,
  PR в `main`. При передаче на ревью приложи ссылку на PR в задачу.
  Слияние и закрытие выполняй по поручению. Проверяй имя ветки, авторство и сообщение
  коммита, исключай упоминания ИИ и атрибуцию в трейлерах.

## Дизайн AWE

Перед работой с макетами прочитай [порядок работы](openspec/specs/design-workflow/spec.md).
Рабочий документ — `design/AWE.fig`. Используй `openpencil_local` и проверяй путь через
`list_documents`. Передавай явный `document_id`. При недоступности MCP не переключайся
на Cloud. После сохранения выполни `npm --prefix design run check` из корня проекта.

У файла один редактор за раз. Береги ручные правки и замечания на холсте.
Оставляй текст редактируемым, включая надписи логотипа. После правок проверь
затронутые экраны визуально. Для запуска из корня используй `npm --prefix design run open`.

## Backend

## Stack

Python 3.12+, FastAPI, Pydantic v2, pydantic-settings, SQLAlchemy 2 (async) + asyncpg, PostgreSQL, uvicorn.

## Architecture (layered)

```
Client → api/ (HTTP, thin routes) → services/ (business logic) → repositories/ (DB) → PostgreSQL
                ↕
           schemas/ (DTO in/out)
```

- `app/main.py` — точка входа, только `FastAPI()` + `include_router`
- `app/dependencies.py` — DI-фабрики (`Depends`, `@lru_cache` для settings)
- `app/config.py` — `Settings` из `.env`
- `app/db/session.py` — `create_async_engine`, `async_sessionmaker`, `get_db`
- Бизнес-API — под `/api/v1/...` (версионирование с первого дня)
- Роуты тонкие: валидация/статусы HTTP; логика — в сервисах; сервисы без импортов FastAPI
- Ошибки сервиса → исключения Python; роут переводит в HTTP-статусы

## Project-specific

- Схема БД: `docs/schema.sql` / `docs/schema.dbml` (users, orders, gift_cards, prices)
- YooKassa-клиент: `app/services/payments.py`
- Секреты только в `.env`, не коммитить

## Conventions

- `api/v1/tasks.py` — роуты (мн. число); `schemas/task.py` — модель (ед. число)
- Абсолютные импорты: `from app.schemas.task import ...`
- DTO раздельно: Create / Update / Response — не одна модель на всё

### Деньги (RUB)

- Везде **рубли с двумя знаками**: `Decimal`, без `float` в API, сервисах и БД (`Numeric(12, 2)`, суффикс поля `*_rub`, напр. `total_amount_rub`, `price_rub`).
- В JSON и Pydantic — число (или строка, парсится в `Decimal`); для валидации DTO можно `from app.money import Rub`.
- Строка `"123.45"` для YooKassa `amount.value`: `app.money.decimal_to_yookassa_rub`.
