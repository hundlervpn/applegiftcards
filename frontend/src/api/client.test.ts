import { afterEach, expect, it, vi } from 'vitest'
import { AxiosError } from 'axios'
import { client } from './client'
import { getCatalog } from './catalog'
import { health } from './health'
import { apiOrigin } from '@/config/env'
const original = client.defaults.adapter
afterEach(() => {
  client.defaults.adapter = original
})
it('uses an origin and a single prefix', async () => {
  expect(() => apiOrigin('https://example.org/api/v1')).toThrow()
  const adapter = vi.fn(async (config) => ({
    data: config.url === '/health' ? { status: 'ok', database: 'ok' } : [],
    config,
    headers: {},
    status: 200,
    statusText: 'OK',
  }))
  client.defaults.adapter = adapter
  expect((await health()).database).toBe('ok')
  expect(await getCatalog()).toEqual([])
  expect(
    adapter.mock.calls.map(
      ([config]) => new URL(client.getUri(config), 'https://example.org').pathname,
    ),
  ).toEqual(['/health', '/api/v1/catalog'])
})
it.each([
  ['ETIMEDOUT', 'timeout'],
  ['ERR_NETWORK', 'network'],
])('reports %s', async (code, kind) => {
  client.defaults.adapter = async () => {
    throw new AxiosError('', code)
  }
  await expect(health()).rejects.toMatchObject({ kind })
})
it('identifies validation fields without exposing request data', async () => {
  client.defaults.adapter = async (config) => {
    throw new AxiosError('', '', config, null, {
      config,
      headers: {},
      status: 422,
      statusText: '',
      data: { detail: [{ loc: ['body', 'email'] }] },
    })
  }
  await expect(getCatalog()).rejects.toMatchObject({
    kind: 'validation',
    field: 'email',
    status: 422,
  })
})
it('cancels before transmission', async () => {
  const adapter = vi.fn()
  client.defaults.adapter = adapter
  await expect(getCatalog(AbortSignal.abort())).rejects.toMatchObject({ kind: 'cancelled' })
  expect(adapter).not.toHaveBeenCalled()
})
