import { it, expect } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import { openApp } from './render'
import { mockApi, tokens } from './api'
import { authenticate } from '@/api/auth'
const login = () => authenticate('login', { email: 'first@example.com', password: 'Example1' })
const sub = {
  id: 1,
  nominal_usd: 10,
  status: 'active',
  card_mask: '**** 4242',
  price_rub: '999.00',
  created_at: '2026-01-01T10:00:00Z',
  next_billing_at: '2026-02-01T10:00:00Z',
}
it('confirms and reloads one cancellation without changing other renewals', async () => {
  let cancels = 0
  mockApi((c) => {
    if (c.url?.endsWith('/login')) return [200, tokens]
    if (c.url === '/api/v1/subscriptions/1/cancel' && c.method === 'post') {
      cancels++
      return [200, { id: 1, status: 'cancelled' }]
    }
    return [
      200,
      {
        subscriptions: [
          { ...sub, status: cancels ? 'cancelled' : 'active' },
          { ...sub, id: 2, status: 'past_due', card_mask: null },
        ],
      },
    ]
  })
  await login()
  const { user } = openApp('/me/subscriptions')
  const first = (await screen.findAllByRole('article'))[0]!
  expect(within(first).getByText(/4242/)).toBeVisible()
  const button = within(first).getByText('Отключить автопродление')
  await user.click(button)
  const modal = screen.getByRole('dialog', { name: /Отключить подписку №1/ })
  await user.click(within(modal).getByText('Назад'))
  expect(cancels).toBe(0)
  await user.click(button)
  await user.click(within(screen.getByRole('dialog')).getByText('Отключить'))
  expect(await screen.findByText(/Автопродление отключено/)).toBeVisible()
  expect(screen.queryByText(/Следующее списание/)).toBeNull()
  expect(screen.getByText(/Платёж просрочен/)).toBeVisible()
  expect(screen.getByText('Данные карты недоступны')).toBeVisible()
  expect(screen.getAllByText('Отключить автопродление')).toHaveLength(1)
  expect(cancels).toBe(1)
})
it.each([403, 404])('keeps state after failed cancellation %s', async (status) => {
  mockApi((c) =>
    c.url?.endsWith('/login')
      ? [200, tokens]
      : c.method === 'post'
        ? [status]
        : [200, { subscriptions: [sub] }],
  )
  await login()
  const { user } = openApp('/me/subscriptions')
  await user.click(await screen.findByText('Отключить автопродление'))
  await user.click(within(screen.getByRole('dialog')).getByText('Отключить'))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    status === 403 ? /Нет доступа/ : /не найдена/,
  )
  expect(screen.getByText(/Следующее списание/)).toBeVisible()
})
it('deactivates only on confirmation and 204', async () => {
  let attempts = 0
  mockApi((c) => {
    if (c.url?.endsWith('/login')) return [200, tokens]
    if (c.url === '/api/v1/me' && c.method === 'delete') return [++attempts === 1 ? 503 : 204]
    return [200, []]
  })
  await login()
  const { user, router } = openApp('/me')
  const button = await screen.findByText('Деактивировать аккаунт')
  await user.click(button)
  await user.click(within(screen.getByRole('dialog')).getByText('Назад'))
  expect(attempts).toBe(0)
  await user.click(button)
  await user.click(within(screen.getByRole('dialog')).getByText('Деактивировать'))
  expect(await screen.findByRole('alert')).toBeVisible()
  expect(sessionStorage.getItem('awe.session')).not.toBeNull()
  await user.click(button)
  await user.click(within(screen.getByRole('dialog')).getByText('Деактивировать'))
  await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  expect(screen.getByText(/Аккаунт деактивирован/)).toBeVisible()
  expect(sessionStorage.length).toBe(0)
})

it.each(['timeout', '503', 'unexpected'])(
  'rechecks the status after %s without repeating the cancellation',
  async (failure) => {
    let sends = 0
    mockApi((c) => {
      if (c.url?.endsWith('/login')) return [200, tokens]
      if (c.method === 'post') {
        sends++
        if (failure === 'timeout') throw new Error('offline')
        return failure === '503' ? [503] : [200, { id: 42, status: 'cancelled' }]
      }
      return [200, { subscriptions: [{ ...sub, status: sends ? 'cancelled' : 'active' }] }]
    })
    await login()
    const { user } = openApp('/me/subscriptions')
    await user.click(await screen.findByText('Отключить автопродление'))
    await user.click(within(screen.getByRole('dialog')).getByText('Отключить'))
    expect(await screen.findByText('Автопродление отключено')).toBeVisible()
    expect(screen.queryByText('Отключить автопродление')).toBeNull()
    expect(screen.queryByText('Следующее списание')).toBeNull()
    expect(sends).toBe(1)
  },
)
it('avoids a second cancellation while the list still shows an old status', async () => {
  let sends = 0
  let reads = 0
  mockApi((c) => {
    if (c.url?.endsWith('/login')) return [200, tokens]
    if (c.method === 'post') {
      sends++
      return [503]
    }
    reads++
    if (reads === 3) return [503]
    return [
      200,
      {
        subscriptions: [
          { ...sub, status: reads >= 4 ? 'cancelled' : 'active', card_mask: '1234567890123456' },
        ],
      },
    ]
  })
  await login()
  const { user } = openApp('/me/subscriptions')
  await screen.findByText('Данные карты недоступны')
  expect(screen.queryByText(/1234567890123456/)).toBeNull()
  await user.click(screen.getByText('Отключить автопродление'))
  await user.click(within(screen.getByRole('dialog')).getByText('Отключить'))
  expect(await screen.findByText(/Нет подтверждения отмены/)).toBeVisible()
  expect(screen.queryByText('Отключить автопродление')).toBeNull()
  expect(screen.queryByText('Автопродление отключено')).toBeNull()
  await user.click(screen.getByText('Обновить подписки'))
  await user.click(await screen.findByText('Повторить'))
  expect(await screen.findByText('Автопродление отключено')).toBeVisible()
  expect(sends).toBe(1)
})
