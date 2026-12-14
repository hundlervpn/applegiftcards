import { expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { mockApi } from './api'
import { openApp } from './render'
import { createStore } from '@/store'
import { loadCatalog, selectCard } from '@/store/catalog'
const card = { nominal_usd: 10, price_rub: '999.00', available_count: 3, is_available: true }
it('guards selection and refreshes the available stock', async () => {
  let stock = 3
  mockApi(() => [
    200,
    [
      { ...card, available_count: stock },
      { ...card, nominal_usd: 20, is_available: false },
    ],
  ])
  const { user } = openApp()
  const choice = await screen.findByRole('combobox', { name: 'Номинал карты' })
  expect(screen.getByRole('option', { name: /999.*Осталось 3/ })).toBeEnabled()
  expect(screen.getByRole('option', { name: /Нет в наличии/ })).toBeDisabled()
  await user.selectOptions(choice, '10')
  expect(screen.getByRole('link', { name: /Проверить заказ/ })).toHaveAttribute(
    'href',
    '/checkout?nominal=10',
  )
  stock = 0
  await user.click(screen.getByText('Обновить остатки'))
  expect(await screen.findByText(/Выбранная карта закончилась/)).toBeVisible()
  expect(screen.queryByRole('link', { name: /Проверить заказ/ })).toBeNull()
  expect(screen.getByText('Все карты распроданы.')).toBeVisible()
})
it('refuses unavailable IDs and keeps a valid choice on reload', async () => {
  mockApi(() => [200, [card]])
  const store = createStore()
  await store.dispatch(loadCatalog())
  store.dispatch(selectCard(20))
  expect(store.getState().catalog.selected).toBe(10)
  store.dispatch(selectCard(10))
  await store.dispatch(loadCatalog())
  expect(store.getState().catalog.selected).toBe(10)
})
it('retries an error and shows an empty catalog', async () => {
  let tries = 0
  mockApi(() => (++tries === 1 ? [503] : [200, []]))
  const { user } = openApp()
  await user.click(await screen.findByText('Повторить'))
  expect(await screen.findByText('Каталог пока пуст.')).toBeVisible()
})

it('preserves the nominal and delivery mode through the login link', async () => {
  mockApi(() => [200, [card, { ...card, nominal_usd: 15 }]])
  const { user, router } = openApp()
  await user.selectOptions(await screen.findByRole('combobox'), '15')
  await user.click(screen.getByRole('button', { name: 'Автодоставка' }))
  await user.click(screen.getByRole('link', { name: /Автодоставка/ }))
  await user.click(await screen.findByText('Войти в аккаунт'))
  expect(router.state.location.state.from).toBe('/checkout?nominal=15&mode=subscription')
})
it('rechecks the nominal on arrival and rejects a sold out item', async () => {
  mockApi(() => [200, [{ ...card, available_count: 0 }]])
  openApp('/checkout?nominal=10')
  expect(await screen.findByRole('alert')).toHaveTextContent('недоступен')
})
it('does not trust payment flags from a link', async () => {
  openApp('/payment?status=succeeded')
  expect(await screen.findByText(/нет подтверждения оплаты/)).toBeVisible()
  expect(screen.queryByText(/заказ оплачен/i)).toBeNull()
})
