import { authorized } from './auth'

export interface Order {
  id: number
  status: 'pending_payment' | 'paid' | 'delivered' | 'completed' | 'cancelled'
  total_amount_rub: string
  created_at: string
  paid_at: string | null
  cards: { nominal_usd: number; code: string }[]
}

export async function listOrders(signal: AbortSignal, offset: number, limit: number) {
  return (
    await authorized<{ orders: Order[]; total: number }>({
      url: '/api/v1/me/orders',
      params: { limit, offset },
      signal,
    })
  ).data
}
