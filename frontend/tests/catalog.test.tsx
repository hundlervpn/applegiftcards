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
  const choice = await screen.findByRole('radio', { name: /999.*В наличии 3/ })
  expect(screen.getByRole('radio', { name: /Нет в наличии/ })).toBeDisabled()
  await user.click(choice)
  expect(screen.getByText('Оформить заказ')).toHaveAttribute('href', '/checkout?nominal=10')
  stock = 0
  await user.click(screen.getByText('Обновить остатки'))
  expect(await screen.findByText(/Выбранная карта закончилась/)).toBeVisible()
  expect(screen.queryByText('Оформить заказ')).toBeNull()
  expect(screen.getByText('Все карты распроданы.')).toBeVisible()
})
it('refuses unavailable IDs and keeps a valid choice on reload', async () => {
  mockApi(() => [200, [card]])
  const store = createStore()
  await store.dispatch(loadCatalog())
  store.dispatch(selectCard(20))
  expect(store.getState().catalog.selected).toBeNull()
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
