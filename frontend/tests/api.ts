import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, vi } from 'vitest'
import { logout } from '@/api/auth'
import { client } from '@/api/client'
afterEach(() => logout())
type Response = [number, unknown?]
export const tokens = { access_token: 'access', refresh_token: 'refresh' }
export function mockApi(
  handle: (request: InternalAxiosRequestConfig) => Response | Promise<Response>,
) {
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    const [status, data] = await handle(config)
    const response = { data, config, status, headers: {}, statusText: '' }
    if (status >= 400) throw new AxiosError('', '', config, null, response)
    return response
  })
  client.defaults.adapter = adapter
  return adapter
}
