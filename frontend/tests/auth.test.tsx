import { it, expect } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { authenticate, authorized, logout } from '@/api/auth'
import { openApp } from './render'
import { tokens, mockApi } from './api'
const input = { email: 'guest@example.com', password: 'Example1' }
async function fill(path: string) {
  const view = openApp(path)
  await view.user.type(await screen.findByLabelText('Электронная почта'), input.email)
  await view.user.type(screen.getByLabelText('Пароль'), input.password)
  return view
}
it('returns from login to a private route', async () => {
  mockApi(() => [200, tokens])
  const { user, router } = await fill('/me')
  await user.click(screen.getByRole('button', { name: 'Войти' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/me'))
  expect(sessionStorage.getItem('awe.session')).not.toContain(input.password)
})
it('verifies a guest, preserving leading zeros after an invalid attempt', async () => {
  mockApi((c) => {
    if (c.url !== '/api/v1/auth/register') return [200, { orders: [], total: 0 }]
    const { verification_code } = JSON.parse(c.data)
    return !verification_code ? [202] : verification_code === '01234567' ? [201, tokens] : [400]
  })
  const { user, router } = await fill('/register')
  await user.click(screen.getByText('Зарегистрироваться'))
  const field = await screen.findByLabelText('Код из письма')
  await user.type(field, '99999999')
  await user.click(screen.getByText('Подтвердить'))
  expect(await screen.findByRole('alert')).toHaveTextContent(/Неверный/)
  await user.clear(field)
  await user.type(field, '01234567')
  await user.click(screen.getByText('Подтвердить'))
  await waitFor(() => expect(router.state.location.pathname).toBe('/me/orders'))
})
it('refreshes two concurrent requests once', async () => {
  let count = 0
  mockApi((c) => {
    if (c.url?.endsWith('login')) return [200, tokens]
    if (c.url?.endsWith('refresh')) {
      count++
      return [200, { ...tokens, access_token: 'new' }]
    }
    return c.headers.Authorization === 'Bearer new' ? [200] : [401]
  })
  await authenticate('login', input)
  const get = () => authorized({ url: '/api/v1/me/orders' })
  await Promise.all([get(), get()])
  expect(count).toBe(1)
})
it('clears expired credentials without retry loops', async () => {
  const api = mockApi((c) => (c.url?.endsWith('login') ? [200, tokens] : [401]))
  await authenticate('login', input)
  await expect(authorized({ url: '/api/v1/me/orders' })).rejects.toMatchObject({ status: 401 })
  expect(api).toHaveBeenCalledTimes(3)
  expect(sessionStorage.length).toBe(0)
})
it('discards late results after logout', async () => {
  mockApi(() => [200, tokens])
  await authenticate('login', input)
  const result = authorized({ url: '/api/v1/me/orders' })
  logout()
  await expect(result).rejects.toMatchObject({ status: 401 })
})

it('hides the password again when leaving the code step and replaces the previous code on resend', async () => {
  mockApi(() => [202])
  const { user } = await fill('/register')
  await user.click(screen.getByLabelText('Показать пароль'))
  expect(screen.getByLabelText('Пароль')).toHaveAttribute('type', 'text')
  await user.click(screen.getByText('Зарегистрироваться'))
  await user.type(await screen.findByLabelText('Код из письма'), '00001111')
  await user.click(screen.getByText('Отправить код ещё раз'))
  await screen.findByText('Отправили новый код.')
  expect(screen.getByLabelText('Код из письма')).toHaveValue('')
  await user.click(screen.getByText('Изменить данные'))
  expect(screen.getByLabelText('Пароль')).toHaveAttribute('type', 'password')
})
