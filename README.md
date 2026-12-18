# Окно в Европу · API Apple Gift Cards

Покупатель выбирает номинал в долларах, платит в рублях через ЮKassa и получает код карты на почту. Для разовой покупки достаточно email. Подписку можно оформить после входа и отменить в личном кабинете. Период автодоставки — 30 суток.

## Дизайн

Макеты и компоненты находятся в [design/AWE.fig](design/AWE.fig). [Инструкция для дизайнера и агента](openspec/specs/design-workflow/spec.md) описывает запуск локального OpenPencil, MCP и передачу правок через Git.

## Локальный запуск

Из корня репозитория запустите Docker Compose. Если у вас уже есть `.env`, команда сохранит его.

```bash
test -f .env || cp .env.example .env
docker compose up -d --build
curl --retry 10 --retry-connrefused --retry-delay 2 -fsS http://localhost:8000/health
```

При первом старте API ждёт PostgreSQL, применяет миграции и загружает тестовые карты. Когда база доступна, [проверка состояния](http://localhost:8000/health) возвращает `{"status":"ok","database":"ok"}`. Если API ещё запускается, проверьте `docker compose logs api`. Для остановки выполните `docker compose down`.

- [Swagger UI](http://localhost:8000/docs) и [ReDoc](http://localhost:8000/redoc) описывают запросы и ответы. В Swagger для доступа к личному кабинету вставьте `access_token` в **Authorize**.
- [Postman и Bruno](docs/api-collections.md) позволяют проверить покупку, повторный вебхук, отмену подписки и обращение в поддержку.

Для оплаты и отправки писем укажите в локальном `.env` тестовые ключи ЮKassa и параметры SMTP по [образцу](.env.example). В Compose заданы демонстрационные ключи JWT и Fernet. Для рабочего сервера используйте [инструкцию по развёртыванию](docs/deploy.md).

## Разработка и тесты

Нужны Python 3.12+ и отдельный экземпляр PostgreSQL с правом создавать тестовые базы. Для локальной разработки подойдёт PostgreSQL из Compose. Проверьте `DATABASE_URL` в `.env` перед запуском. Тесты пересоздают таблицы и базы для проверки миграций.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
ruff check .
ruff format --check .
pytest tests/
```

Для полного прогона установите раннеры командой `npm install -g newman@6.2.3 @usebruno/cli@4.3.0` или [запустите тесты коллекций отдельно](docs/api-collections.md#автоматическая-проверка-коллекций-без-внешних-сервисов). Без раннеров pytest пропускает часть проверок коллекций. [CI](.github/workflows/ci.yml) также проверяет миграции и сборку Docker-образа.

## Спецификации

В [OpenSpec](openspec/specs/) собраны требования и сценарии приёмки. Для обычных изменений в проекте действует [схема lite](openspec/schemas/lite/schema.yaml) с двумя шагами. Сначала опишите, что изменится для пользователя, затем составьте список задач и проверок.

| Область | Что проверить |
| --- | --- |
| [Аккаунт](openspec/specs/accounts/spec.md) | Регистрация после гостевой покупки, вход, история заказов и деактивация |
| [Каталог и склад](openspec/specs/gift-card-inventory/spec.md) | Остатки, загрузка партий и защита кодов |
| [Покупка](openspec/specs/checkout/spec.md) | Резерв, подтверждение платежа и выдача карты |
| [Подписки](openspec/specs/subscriptions/spec.md) | Первая оплата, просмотр и отмена |
| [Автосписания](openspec/specs/recurring-billing/spec.md) | Расписание, продление и отказ банка |
| [Поддержка](openspec/specs/support/spec.md) | Создание и просмотр обращений |
| [Дизайн](openspec/specs/design-workflow/spec.md) | Локальный OpenPencil, MCP и передача макетов через Git |

Для работы со спецификациями нужны Node.js 22.20+ и [OpenSpec CLI](https://github.com/Fission-AI/OpenSpec).

```bash
npm install -g @fission-ai/openspec@2.4.1
openspec list --specs
openspec validate --all --strict
```

1. Выполните `openspec new change <имя>`. Используйте короткое имя на латинице, например `order-filter`. В `openspec/changes/<имя>/` опишите изменяемые требования в `specs/<область>/spec.md` и шаги проверки в `tasks.md`. [Шаблоны](openspec/schemas/lite/templates/) показывают формат.
2. Проверьте сценарии тестами и выполните `openspec validate --all --strict`. После выполнения задач запустите `openspec archive <имя>`, проверьте изменения основных спецификаций и повторите валидацию.

Для изменений с миграцией данных или сложными рисками можно выбрать полную схему командой `openspec new change <имя> --schema spec-driven`.

## Изменения в репозитории

Создавайте отдельную ветку `tasks/dev-<номер>-<описание>` от актуального `origin/main`. Перед отправкой выполните `git fetch origin main` и `git rebase origin/main`. Изменения попадают в `main` через Pull Request после успешного CI и одобрения ревьюера.

При ревью по `code-review-skill` оцените объём и риски изменений, проверьте архитектуру, затем изучите код и тесты построчно. Отдельно проверьте права доступа, транзакции и параллельные запросы. Зафиксируйте замечания и решение по PR.

[Пользовательские пути](docs/ux/README.md) · [Архитектура](docs/architecture.md) · [Миграции БД](migrations/versions/) · [Модель угроз](docs/threat-modeling-abuse-cases.md)
