import { client } from './client'
export interface Product {
  nominal_usd: number
  price_rub: string
  available_count: number
  is_available: boolean
}
export async function getCatalog(signal?: AbortSignal) {
  return (await client.get<Product[]>('/api/v1/catalog', { signal })).data
}
