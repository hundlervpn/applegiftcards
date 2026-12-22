import { expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { mockApi } from './api'
import { openApp } from './render'
import { createStore } from '@/store'
import { loadCatalog, selectCard, selectRegion } from '@/store/catalog'
const card = { nominal_usd: 10, price_rub: '999.00', available_count: 3, is_available: true }
it('guards selection and refreshes the available stock', async () => {
  let stock = 3
  mockApi(() => [
    200,
    [
      { ...card, available_count: stock },
      { ...card, nominal_usd: 20, is_available: false },
      { ...card, nominal_usd: 50 },
    ],
  ])
  const { user } = openApp()
  const choice = await screen.findByRole('combobox', { name: 'Номинал карты' })
  expect(await screen.findByRole('option', { name: /10.*999.*Осталось 3/ })).toBeEnabled()
  expect(screen.getByRole('option', { name: /Нет в наличии/ })).toBeDisabled()
  await user.selectOptions(choice, '10')
  expect(screen.getByRole('link', { name: 'К оформлению' })).toHaveAttribute(
    'href',
    '/checkout?nominal=10',
  )
  stock = 0
  await user.click(screen.getByText('Обновить остатки'))
  expect(await screen.findByText(/Выбранная карта закончилась/)).toBeVisible()
  expect(screen.queryByRole('link', { name: 'К оформлению' })).toBeNull()
  expect(screen.getByRole('button', { name: 'К оформлению' })).toBeDisabled()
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
  await screen.findByRole('option', { name: /15.*999.*Осталось 3/ })
  await user.selectOptions(screen.getByRole('combobox', { name: 'Номинал карты' }), '15')
  await user.click(screen.getByRole('switch', { name: /Автодоставка/ }))
  await user.click(screen.getByRole('link', { name: 'Условия автодоставки' }))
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

it('clears the price on a region change and requires a fresh selection on return', async () => {
  const api = mockApi(() => [200, [card]])
  const { user, store } = openApp()
  await screen.findByRole('link', { name: 'К оформлению' })
  const region = screen.getByRole('combobox', { name: 'Регион аккаунта' })
  const nominal = screen.getByRole('combobox', { name: 'Номинал карты' })
  const calls = api.mock.calls.length
  for (const id of ['TR', 'DE', 'PL']) {
    await user.selectOptions(region, id)
    expect(nominal).toBeDisabled()
    expect(screen.getByText(/Пока доступны только карты/)).toBeVisible()
    expect(screen.queryByText(/999/)).toBeNull()
    expect(screen.getByRole('button', { name: 'К оформлению' })).toBeDisabled()
    expect(store.getState().catalog.selected).toBeNull()
  }
  expect(api).toHaveBeenCalledTimes(calls)
  await user.selectOptions(region, 'US')
  await screen.findByRole('option', { name: /Осталось 3/ })
  expect(nominal).toHaveValue('')
  expect(screen.getByRole('button', { name: 'К оформлению' })).toBeDisabled()
  await user.selectOptions(nominal, '10')
  await user.click(screen.getByRole('switch'))
  expect(screen.getByText('Первый платёж')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Условия автодоставки' })).toHaveAttribute(
    'href',
    '/checkout?nominal=10&mode=subscription',
  )
})

it('ignores a late response from a previous region', async () => {
  mockApi(() => [200, [card]])
  const store = createStore()
  const pending = store.dispatch(loadCatalog())
  store.dispatch(selectRegion('DE'))
  await pending
  expect(store.getState().catalog).toMatchObject({
    region: 'DE',
    items: [],
    selected: null,
    ready: false,
  })
})

it('disables checkout when a refresh sells out the whole catalog', async () => {
  let stock = 1
  mockApi(() => [200, [{ ...card, available_count: stock }]])
  const { user } = openApp()
  await screen.findByRole('link', { name: 'К оформлению' })
  stock = 0
  await user.click(screen.getByText('Обновить остатки'))
  expect(await screen.findByText('Все карты распроданы.')).toBeVisible()
  expect(screen.getByRole('combobox', { name: 'Номинал карты' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'К оформлению' })).toBeDisabled()
})

it('shows the reviewed amount, checks guest email and restores the chosen nominal after a reload', async () => {
  const api = mockApi(() => [200, [card, { ...card, nominal_usd: 20, price_rub: '1999.55' }]])
  const { user } = openApp('/checkout?nominal=20')
  const field = await screen.findByLabelText('Куда отправить код?')
  expect(screen.getByText(/1\s999,55/)).toBeVisible()
  expect(screen.getByText('Оплата временно недоступна')).toBeVisible()
  await user.type(field, 'client@')
  await user.tab()
  expect(await screen.findByRole('alert')).toHaveTextContent('Укажите адрес целиком')
  await user.type(field, 'example.org')
  expect(screen.queryByRole('alert')).toBeNull()
  await user.click(screen.getByText('Изменить выбор'))
  await screen.findByRole('link', { name: 'К оформлению' })
  expect(screen.getByRole('combobox', { name: 'Номинал карты' })).toHaveValue('20')
  expect(api.mock.calls.every(([c]) => c.method === 'get')).toBe(true)
})

it('rejects a checkout link for a region that is not for sale', async () => {
  mockApi(() => [200, [card]])
  openApp('/checkout?region=PL&nominal=10')
  expect(await screen.findByRole('alert')).toHaveTextContent('только карты для аккаунтов США')
  expect(screen.queryByText(/999/)).toBeNull()
  expect(screen.queryByLabelText('Куда отправить код?')).toBeNull()
})

it('retains the checkout when signing in from the header', async () => {
  mockApi(() => [200, [card]])
  const path = '/checkout?nominal=10&mode=subscription'
  const { user, router } = openApp(path)
  await screen.findByText('Войти в аккаунт')
  await user.click(screen.getByRole('link', { name: 'Войти' }))
  expect(router.state.location.state.from).toBe(path)
  await user.click(await screen.findByText('К условиям автодоставки'))
  expect(router.state.location.pathname + router.state.location.search).toBe(path)
})
