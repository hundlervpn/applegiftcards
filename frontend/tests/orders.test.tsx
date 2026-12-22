import { screen } from '@testing-library/react'
import { it, expect, vi } from 'vitest'
import { mockApi, tokens } from './api'
import { openApp } from './render'
import { authenticate } from '@/api/auth'

const order = {
  id: 1,
  total_amount_rub: '100.25',
  created_at: '2026-01-02T03:04:00Z',
  paid_at: null,
  status: 'pending_payment',
  cards: [{ nominal_usd: 10, code: 'DEMO-ONE' }],
}
const login = (email = 'first@example.com') =>
  authenticate('login', { email, password: 'Example1' })
it('paginates own orders, limits code access and clears history on logout', async () => {
  const api = mockApi((c) => {
    if (c.url?.endsWith('/login')) return [200, tokens]
    if (c.headers.Authorization !== 'Bearer access') return [403]
    if (c.params.offset === 10)
      return [
        200,
        {
          orders: [{ ...order, id: 11, status: 'delivered', paid_at: order.created_at }],
          total: 11,
        },
      ]
    return [200, { orders: [order], total: 11 }]
  })
  await login()
  const { user, unmount } = openApp('/me/orders')
  expect(await screen.findByText(/Ожидает оплаты/)).toBeVisible()
  expect(screen.queryByText('DEMO-ONE')).toBeNull()
  await user.click(screen.getByText('Далее'))
  const reveal = await screen.findByText('Получить код')
  expect(screen.queryByText('DEMO-ONE')).toBeNull()
  await user.click(reveal)
  expect(await screen.findByText('DEMO-ONE')).toBeVisible()
  expect(api.mock.calls.at(-1)?.[0].params).toEqual({ offset: 10, limit: 10 })
  const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  await user.click(screen.getByRole('button', { name: 'Скопировать код' }))
  expect(copy).toHaveBeenCalledWith('DEMO-ONE')
  expect(JSON.stringify(sessionStorage)).not.toContain('DEMO-ONE')
  await user.click(screen.getByText('Выйти'))
  expect(screen.queryByText('DEMO-ONE')).toBeNull()
  unmount()
  mockApi((c) => (c.url?.endsWith('/login') ? [200, tokens] : [200, { orders: [], total: 0 }]))
  await login('second@example.com')
  openApp('/me/orders')
  expect(await screen.findByText('Заказов пока нет.')).toBeVisible()
  expect(screen.queryByText('DEMO-ONE')).toBeNull()
})
it('recovers after a history error and handles paid orders without cards', async () => {
  let fail = true
  mockApi((c) =>
    c.url?.endsWith('/login')
      ? [200, tokens]
      : fail
        ? [503]
        : [200, { orders: [{ ...order, status: 'paid', cards: [] }], total: 1 }],
  )
  await login()
  const { user } = openApp('/me/orders')
  expect(await screen.findByRole('alert')).toBeVisible()
  fail = false
  await user.click(screen.getByText('Повторить'))
  expect(await screen.findByText(/Код пока недоступен/)).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Скопировать код' })).toBeNull()
})
