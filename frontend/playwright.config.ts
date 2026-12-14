import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4179'
const backend = process.env.E2E_API
if (!backend || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(backend)) {
  throw new Error('Укажите E2E_API с портом отдельного локального тестового API')
}
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: { baseURL, locale: 'ru-RU' },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4179 --strictPort',
    url: baseURL,
    env: { API_PROXY_TARGET: backend, VITE_API_URL: '/' },
    reuseExistingServer: false,
    timeout: 120000,
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'mobile',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
})
