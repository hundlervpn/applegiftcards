import { expect, it } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { authenticate } from '@/api/auth'
import type { Ticket } from '@/api/support'
import { mockApi, tokens } from './api'
import { openApp } from './render'
const login = () => authenticate('login', { email: 'first@example.com', password: 'Example1' })
const base = { subject: 'Статус заказа', message: 'Когда придёт письмо с заказом?' }
const created_at = '2026-01-02T03:04:00Z'
function fill() {
  fireEvent.change(screen.getByLabelText('Тема'), { target: { value: '  ' + base.subject + '  ' } })
  fireEvent.change(screen.getByLabelText('Сообщение'), {
    target: { value: ' ' + base.message + ' ' },
  })
}
it.each([null, 42])('submits one ticket with order %s and refreshes the list', async (order_id) => {
  const tickets: Ticket[] = []
  const api = mockApi((c) => {
    if (c.url?.endsWith('/login')) return [200, tokens]
    if (c.url?.endsWith('/me/orders'))
      return [
        200,
        { orders: [{ id: 42, created_at, cards: [{ code: 'DO-NOT-DISPLAY' }] }], total: 1 },
      ]
    if (c.method === 'post') {
      const item = { ...JSON.parse(c.data), status: 'open', id: 7, created_at }
      tickets.push(item)
      return [201, item]
    }
    return [200, { tickets: [...tickets], total: tickets.length }]
  })
  await login()
  const { user } = openApp('/me/support')
  expect(await screen.findByText('Обращений пока нет.')).toBeVisible()
  fill()
  if (order_id) {
    await user.click(screen.getByText('Привязать заказ'))
    await user.selectOptions(await screen.findByRole('combobox'), '42')
    expect(screen.queryByText('DO-NOT-DISPLAY')).toBeNull()
  }
  const send = screen.getByText('Отправить обращение')
  fireEvent.click(send)
  fireEvent.click(send)
  expect(await screen.findByText('№7 · Статус заказа')).toBeVisible()
  expect(tickets).toHaveLength(1)
  expect(tickets[0]).toMatchObject({ ...base, order_id })
  expect(screen.getByLabelText('Тема')).toHaveValue('')
  expect(api.mock.calls.filter(([c]) => c.url?.endsWith('/me/orders'))).toHaveLength(
    order_id ? 1 : 0,
  )
})
it.each([404, 422])('preserves the form on %s', async (status) => {
  mockApi((c) =>
    c.url?.endsWith('/login')
      ? [200, tokens]
      : c.method === 'post'
        ? [status]
        : [200, { tickets: [], total: 0 }],
  )
  await login()
  const { user } = openApp('/me/support')
  await screen.findByText('Обращений пока нет.')
  fill()
  await user.click(screen.getByText('Отправить обращение'))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    status === 404 ? /Заказ не найден/ : /Проверьте тему/,
  )
  expect(screen.getByLabelText('Сообщение')).toHaveValue(' ' + base.message + ' ')
  expect(screen.getByText('Отправить обращение')).toBeEnabled()
})
it('enforces trimmed length limits locally', async () => {
  const api = mockApi((c) =>
    c.url?.endsWith('/login') ? [200, tokens] : [200, { total: 0, tickets: [] }],
  )
  await login()
  const { user } = openApp('/me/support')
  await screen.findByText('Обращений пока нет.')
  for (const [subject, message] of [
    ['  abc  ', base.message],
    ['a'.repeat(121), base.message],
    [base.subject, '  short  '],
    [base.subject, 'a'.repeat(2001)],
  ]) {
    fireEvent.change(screen.getByLabelText('Тема'), { target: { value: subject } })
    fireEvent.change(screen.getByLabelText('Сообщение'), { target: { value: message } })
    await user.click(screen.getByText('Отправить обращение'))
    expect(screen.getByRole('alert')).toHaveTextContent(/символов/)
  }
  expect(api).toHaveBeenCalledTimes(2)
})
it('loads the next page and clears private data on session expiry', async () => {
  let expired = false
  mockApi((c) => {
    if (c.url?.endsWith('/login')) return [200, tokens]
    if (expired) return [401]
    return [
      200,
      {
        total: 11,
        tickets: [{ ...base, id: c.params.offset + 1, created_at, status: 'in_progress' }],
      },
    ]
  })
  await login()
  const { user, router } = openApp('/me/support')
  await user.click(await screen.findByText('Далее'))
  expect(await screen.findByText('№11 · Статус заказа')).toBeVisible()
  expired = true
  await user.click(screen.getByText('Обновить обращения'))
  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  expect(screen.queryByText(base.message)).toBeNull()
  expect(sessionStorage.getItem('awe.session')).toBeNull()
})

it('keeps the draft after an uncertain send and the receipt when the list fails', async () => {
  let sends = 0
  let offline = false
  mockApi((c) => {
    if (c.url?.endsWith('/login')) return [200, tokens]
    if (c.method === 'post') {
      if (++sends === 1) throw new Error('offline')
      offline = true
      return [201, { id: 42 }]
    }
    return offline ? [503] : [200, { tickets: [], total: 0 }]
  })
  await login()
  const { user } = openApp('/me/support')
  await screen.findByText('Обращений пока нет.')
  fill()
  await user.click(screen.getByText('Отправить обращение'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Обновите список')
  await user.click(screen.getByText('Обновить обращения'))
  await screen.findByText('Обращений пока нет.')
  expect(screen.getByLabelText('Сообщение')).toHaveValue(' ' + base.message + ' ')
  await user.click(screen.getByText('Отправить обращение'))
  await screen.findByText('Повторить')
  expect(screen.getByText('Обращение №42 отправлено.')).toBeVisible()
  offline = false
  await user.click(screen.getByText('Повторить'))
  await screen.findByText('Обращений пока нет.')
  expect(sends).toBe(2)
})
