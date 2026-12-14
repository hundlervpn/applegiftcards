import { client } from './client'
export async function health(signal?: AbortSignal) {
  return (await client.get<{ status: 'ok'; database: 'ok' | 'error' }>('/health', { signal })).data
}
