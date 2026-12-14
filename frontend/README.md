# AWE · Фронтенд

React, TypeScript и Vite. В каталоге `frontend/` используйте Node.js из `.nvmrc` и npm.

```sh
npm ci
npm run dev
```

Откройте адрес из терминала. Для проверки выполните `npm run lint`, `npm run type-check` и `npm run build`. Команда `npm run preview` запускает собранную версию. Форматирование — `npm run format`.

В `src/` находятся точка входа `main.tsx`, страницы в `pages/`, общие компоненты в `components/`, стили в `styles/` и настройки в `config/`. Алиас `@/` указывает на `src/`. Локальные настройки храните в `.env.local`. Для запуска обязательных переменных нет.

## Подключение API

По умолчанию браузер отправляет запросы на тот же домен. В dev и preview Vite проксирует `/api` и `/health` на `http://127.0.0.1:8000`. Для другого локального порта используйте `API_PROXY_TARGET=http://127.0.0.1:8100 npm run dev`.

В production настройте прокси на веб-сервере и возврат `index.html` для маршрутов приложения. Для отдельного домена API задайте `VITE_API_URL` до сборки, например `https://api.example.org`, без `/api/v1`. Разрешите домен приложения в CORS на сервере. Переменные `VITE_*` публичны. Все секреты остаются на сервере.

## Проверки

`npm test` запускает Vitest и React Testing Library в jsdom. Для повторного запуска при сохранении используйте `npx vitest`. В GitHub Actions при изменениях в этом каталоге или в самом workflow выполняются `npm ci`, `npm run lint`, `npm run type-check`, `npm test`, `npm run build`.
