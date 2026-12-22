import { RefreshCw } from 'lucide-react'
import { listTickets, type Ticket } from '@/api/support'
import TicketForm from '@/components/TicketForm'
import { Loading, Pagination } from '@/components/Results'
import { dateTime } from '@/config/format'
import { useResource } from '@/hooks/useResource'
const statusNames: Record<Ticket['status'], string> = {
  open: 'Открыто',
  in_progress: 'В работе',
  resolved: 'Решено',
  closed: 'Закрыто',
}
export default function Support() {
  const { data, error, offset, refresh } = useResource(listTickets)
  return (
    <>
      <h1>Поддержка</h1>
      <div className="support-columns">
        <section>
          <h2>Новое обращение</h2>
          <p>Не указывайте пароли и коды активации. Если вопрос о покупке, выберите заказ.</p>
          <TicketForm onSuccess={() => refresh(0)} />
        </section>
        <section>
          <h2>Мои обращения</h2>
          {!data ? (
            <Loading error={error} retry={refresh} />
          ) : (
            <>
              {!data.tickets.length && <p>Обращений пока нет.</p>}
              {data.tickets.map((ticket) => (
                <article className="ticket" key={ticket.id}>
                  <h3>
                    №{ticket.id} · {ticket.subject}
                  </h3>
                  <p>
                    {statusNames[ticket.status]} · {dateTime(ticket.created_at)}
                    {ticket.order_id ? ' · Заказ №' + ticket.order_id : ''}
                  </p>
                  <p className="ticket-body">{ticket.message}</p>
                </article>
              ))}
              <Pagination
                label="Страницы обращений"
                offset={offset}
                total={data.total}
                change={refresh}
              />
              <div className="actions">
                <button type="button" className="plain reload" onClick={() => refresh()}>
                  <RefreshCw size={17} aria-hidden="true" />
                  Обновить обращения
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  )
}
