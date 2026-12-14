import { authorized } from './auth'
import { ApiError } from './client'
import { listOrders } from './orders'

export interface TicketInput {
  order_id: number | null
  subject: string
  message: string
}
export interface Ticket extends TicketInput {
  id: number
  status: 'open' | 'in_progress' | 'resolved' | 'closed'
  created_at: string
}
const url = '/api/v1/support/tickets'
export async function listTickets(signal: AbortSignal, offset: number, limit: number) {
  return (
    await authorized<{ tickets: Ticket[]; total: number }>({
      url,
      params: { offset, limit },
      signal,
    })
  ).data
}
export async function sendTicket(input: TicketInput) {
  const result = await authorized<Ticket>({ url, method: 'POST', data: input })
  if (result.status !== 201 || !result.data?.id)
    throw new ApiError('Сервер не подтвердил создание обращения. Проверьте список.', 'http')
  return result.data
}
export async function orderOptions(signal: AbortSignal, offset: number, limit: number) {
  const { orders, total } = await listOrders(signal, offset, limit)
  return { orders: orders.map(({ id, created_at }) => ({ id, created_at })), total }
}
