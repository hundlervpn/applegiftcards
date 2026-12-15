import { authorized } from './auth'
import { ApiError } from './client'
export interface Subscription {
  id: number
  nominal_usd: number
  status: 'active' | 'past_due' | 'cancelled'
  card_mask: string | null
  next_billing_at: string
  price_rub: string
  created_at: string
}
export async function listSubscriptions(signal: AbortSignal) {
  return (
    await authorized<{ subscriptions: Subscription[] }>({ url: '/api/v1/me/subscriptions', signal })
  ).data.subscriptions
}
export async function cancelSubscription(id: number) {
  const result = await authorized<{
    id: number
    status: Subscription['status']
    updated_at: string
  }>({ url: '/api/v1/subscriptions/' + id + '/cancel', method: 'POST' })
  if (result.data?.id !== id || result.data.status !== 'cancelled')
    throw new ApiError('Сервер не подтвердил отмену. Обновите список.', 'http')
}
