import { screen } from '@testing-library/react'
import { it, expect } from 'vitest'
import { client } from '@/api/client'
import { openApp } from './render'
it('navigates from an unknown URL to the catalog and login', async () => {
  client.defaults.adapter = async (config) => ({
    data: [],
    config,
    headers: {},
    status: 200,
    statusText: 'OK',
  })
  const { user, router } = openApp('/missing')
  expect(await screen.findByRole('heading', { name: /404/ })).toBeVisible()
  await user.click(screen.getByText('Вернуться в каталог'))
  expect(await screen.findByRole('heading', { name: /Подарочные карты Apple/ })).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Войти' }))
  expect(await screen.findByRole('heading', { name: 'Вход' })).toBeVisible()
  expect(router.state.location.pathname).toBe('/login')
})
