import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

function customer() {
  return { email: 'ui-' + randomUUID() + '@example.com', password: 'Test1-' + randomUUID() }
}
async function auth(page: Page, person: ReturnType<typeof customer>, register = true) {
  await page.goto(register ? '/register' : '/login')
  await page.getByLabel('Электронная почта').fill(person.email)
  await page.getByLabel('Пароль', { exact: true }).fill(person.password)
  await page
    .getByRole('button', { name: register ? 'Зарегистрироваться' : 'Войти', exact: true })
    .click()
  await expect(page.getByRole('link', { name: 'Кабинет', exact: true })).toBeVisible()
  await expect(page.getByText(person.email, { exact: true }).first()).toBeVisible()
}
async function logout(page: Page) {
  const menu = page.getByRole('button', { name: 'Открыть меню' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('button', { name: 'Выйти' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: 'Войти', exact: true })).toBeVisible()
}
test.beforeEach(async ({ request }) => {
  const result = await request.get('/health')
  expect(result.ok()).toBe(true)
  expect(await result.json()).toMatchObject({ database: 'ok' })
})
test('real catalog, review, subscription login and unconfirmed return', async ({ page }) => {
  const posts: string[] = []
  page.on('request', (req) => {
    if (req.method() === 'POST') posts.push(req.url())
  })
  await page.goto('/')
  const nominal = page.getByRole('combobox', { name: 'Номинал карты' })
  await expect(nominal).toBeVisible()
  const items = nominal.locator('option:enabled')
  await expect(items.first()).toBeAttached()
  const id = await items.last().getAttribute('value')
  expect(id).toBeTruthy()
  await nominal.selectOption(id!)
  await expect(page.locator('.nominal-field .selected-value')).toContainText('$' + id)
  await page.getByRole('link', { name: 'К оформлению' }).click()
  await expect(page.locator('.card-summary')).toContainText('$' + id)
  await page.reload()
  await expect(page.locator('.card-summary')).toContainText('$' + id)
  await page.getByRole('link', { name: 'Изменить выбор' }).click()
  await expect(nominal).toHaveValue(id!)
  await page.getByRole('switch', { name: /Автодоставка/ }).click()
  await page.getByRole('link', { name: 'Условия автодоставки' }).click()
  await page.getByRole('link', { name: 'Войти в аккаунт' }).click()
  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()
  await page.goto('/payment?status=succeeded')
  await expect(page.getByText(/нет подтверждения оплаты/)).toBeVisible()
  expect(posts).toEqual([])
})
test('real users, support, logout, session restoration and isolated accounts', async ({ page }) => {
  const first = customer(),
    second = customer()
  await page.goto('/me/orders')
  await expect(page).toHaveURL(/\/login$/)
  await auth(page, first)
  await expect(page.getByText('Заказов пока нет.')).toBeVisible()
  await page.getByRole('link', { name: 'Подписки' }).click()
  await expect(page.getByText('Подписок пока нет.')).toBeVisible()
  await page.getByRole('link', { name: 'Поддержка', exact: true }).click()
  const subject = 'Вопрос ' + randomUUID()
  await page.getByLabel('Тема').fill('Код')
  await page.getByRole('button', { name: 'Отправить обращение' }).click()
  await expect(page.getByRole('alert')).toContainText('Тема')
  await page.getByLabel('Тема').fill(subject)
  await page.getByLabel('Сообщение').fill('Как найти письмо с картой?')
  await page.getByRole('button', { name: 'Отправить обращение' }).click()
  await expect(page.getByRole('article').filter({ hasText: subject })).toHaveCount(1)
  await page.reload()
  await expect(page.getByRole('article').filter({ hasText: subject })).toHaveCount(1)
  await logout(page)
  await auth(page, second)
  await page.goto('/me/support')
  await expect(page.getByText('Обращений пока нет.')).toBeVisible()
  await expect(page.getByText(subject, { exact: false })).toHaveCount(0)
  await logout(page)
  await auth(page, first, false)
  await page.goto('/me/support')
  await expect(page.getByRole('article').filter({ hasText: subject })).toHaveCount(1)
  await page.goto('/me')
  await page.getByText('Деактивировать аккаунт').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByText(first.email).first()).toBeVisible()
  await page.getByText('Деактивировать аккаунт').click()
  await dialog.getByRole('button', { name: 'Деактивировать', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByText(/Аккаунт деактивирован/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Войти', exact: true })).toBeVisible()
})
test('intercepted network error, sold-out catalog and unavailable deep link', async ({ page }) => {
  await page.route('**/api/v1/catalog', (route) => route.abort(), { times: 1 })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Нет связи')
  await page.route('**/api/v1/catalog', (route) =>
    route.fulfill({
      json: [{ nominal_usd: 10, price_rub: '999.00', available_count: 0, is_available: false }],
    }),
  )
  await page.getByText('Повторить').click()
  await expect(page.getByText('Все карты распроданы.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'К оформлению' })).toHaveCount(0)
  await page.goto('/checkout?nominal=10')
  await expect(page.getByRole('alert')).toContainText('недоступен')
})
test('intercepted expired session returns to login without private data', async ({ page }) => {
  await auth(page, customer())
  await expect(page.getByText('Заказов пока нет.')).toBeVisible()
  await page.route('**/api/v1/me/orders**', (route) => route.fulfill({ status: 401 }))
  await page.route('**/api/v1/auth/refresh', (route) => route.fulfill({ status: 401 }))
  await page.reload()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Мои заказы' })).toHaveCount(0)
})
test('intercepted guest registration keeps the verification code and opens past purchases', async ({
  page,
}) => {
  const account = customer()
  let attempts = 0
  await page.route('**/api/v1/auth/register', (route) => {
    const input = route.request().postDataJSON()
    attempts++
    if (!input.verification_code) return route.fulfill({ status: 202, json: {} })
    return input.verification_code === '01234567'
      ? route.fulfill({
          status: 201,
          json: { access_token: 'local-test', refresh_token: 'local-test' },
        })
      : route.fulfill({ status: 400 })
  })
  await page.route('**/api/v1/me/orders**', (route) =>
    route.fulfill({
      json: {
        total: 1,
        orders: [
          {
            id: 72,
            status: 'delivered',
            total_amount_rub: '999.00',
            created_at: '2026-01-02T03:04:00Z',
            paid_at: null,
            cards: [{ nominal_usd: 10, code: 'DEMO-ORDER-72' }],
          },
        ],
      },
    }),
  )
  await page.goto('/register')
  await page.getByLabel('Электронная почта').fill(account.email)
  await page.getByLabel('Пароль', { exact: true }).fill(account.password)
  await page.getByText('Зарегистрироваться').click()
  const field = page.getByLabel('Код из письма')
  await field.fill('99999999')
  await page.getByText('Подтвердить').click()
  await expect(page.getByRole('alert')).toContainText('Неверный')
  await field.fill('01234567')
  await page.getByText('Подтвердить').click()
  const reveal = page.getByText('Получить код')
  await expect(reveal).toBeVisible()
  await expect(page.getByText('DEMO-ORDER-72')).toHaveCount(0)
  await reveal.click()
  await expect(page.getByText('DEMO-ORDER-72')).toBeVisible()
  await page.getByText('Скрыть код').click()
  await expect(page.getByText('DEMO-ORDER-72')).toHaveCount(0)
  expect(attempts).toBe(3)
})
test('intercepted active subscription requires confirmation and updates once', async ({ page }) => {
  await auth(page, customer())
  let calls = 0
  await page.route('**/api/v1/me/subscriptions*', (route) =>
    route.fulfill({
      json: {
        subscriptions: [
          {
            id: 42,
            status: calls ? 'cancelled' : 'active',
            nominal_usd: 10,
            price_rub: '999.00',
            card_mask: '**** 4242',
            created_at: '2026-01-01T00:00:00Z',
            next_billing_at: '2026-02-01T00:00:00Z',
          },
        ],
      },
    }),
  )
  await page.route('**/api/v1/subscriptions/42/cancel', (route) => {
    calls++
    return route.fulfill({ json: { id: 42, status: 'cancelled' } })
  })
  await page.goto('/me/subscriptions')
  const cancel = page.getByText('Отключить автопродление')
  await cancel.click()
  await page.getByRole('dialog').getByText('Назад').click()
  expect(calls).toBe(0)
  await cancel.click()
  await page.getByRole('dialog').getByText('Отключить', { exact: true }).click()
  await expect(page.getByText(/Автопродление отключено/)).toBeVisible()
  expect(calls).toBe(1)
})

test('region guidance, keyboard navigation and a new choice after returning to US', async ({
  page,
}) => {
  await page.goto('/')
  const help = page.getByRole('button', { name: 'Как проверить регион аккаунта?' })
  await help.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(help).toBeFocused()
  const region = page.getByRole('combobox', { name: 'Регион аккаунта' })
  await region.focus()
  await region.press('Alt+ArrowDown')
  await page.keyboard.press('Escape')
  await expect(region).toBeFocused()
  await region.selectOption('TR')
  await expect(page.getByRole('button', { name: 'К оформлению' })).toBeDisabled()
  await expect(page.locator('.catalog-total dd')).toHaveText('—')
  await region.selectOption('US')
  const nominal = page.getByRole('combobox', { name: 'Номинал карты' })
  await expect(nominal).toBeEnabled()
  await expect(nominal).toHaveValue('')
  await nominal.press('ArrowDown')
  await expect(page.getByRole('link', { name: 'К оформлению' })).toBeVisible()
  await expect(page.getByRole('switch')).not.toBeChecked()
  await page.getByRole('switch').click()
  await expect(page.getByRole('switch')).toBeChecked()
  await page.getByRole('link', { name: 'Условия автодоставки' }).click()
  await page.getByRole('link', { name: 'Изменить выбор' }).click()
  await expect(page.getByRole('switch')).toBeChecked()
  await expect(page.getByRole('link', { name: 'Условия автодоставки' })).toBeVisible()
})

test('real registration and login return to the same renewal without starting a payment', async ({
  page,
}) => {
  const account = customer()
  const posts: string[] = []
  page.on('request', (req) => {
    if (req.method() === 'POST') posts.push(new URL(req.url()).pathname)
  })
  await auth(page, account)
  await logout(page)
  const select = page.getByRole('combobox', { name: 'Номинал карты' })
  const selected = select.locator('option:enabled').last()
  await expect(selected).toBeAttached()
  const nominal = await selected.getAttribute('value')
  expect(nominal).toBeTruthy()
  await select.selectOption(nominal!)
  await page.getByRole('switch', { name: /Автодоставка/ }).click()
  await page.getByText('Условия автодоставки').click()
  await page.getByText('Войти в аккаунт').click()
  await page.getByLabel('Электронная почта').fill(account.email)
  await page.getByLabel('Пароль', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Войти', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Первый платёж' })).toBeVisible()
  await expect(page.locator('.card-summary')).toContainText('$' + nominal)
  await expect(page.getByText(account.email, { exact: true })).toBeVisible()
  await expect(page.getByText(/Подписка не оформлена/)).toBeVisible()
  expect(posts).toEqual(['/api/v1/auth/register', '/api/v1/auth/login'])
})
