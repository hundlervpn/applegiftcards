import Empty from '@/components/Empty'
import { useState } from 'react'
import { listOrders, type Order } from '@/api/orders'
import { useResource } from '@/hooks/useResource'
import { Loading, Pagination } from '@/components/Results'
import { price, dateTime } from '@/config/format'

const statusNames: Record<Order['status'], string> = {
  pending_payment: 'Ожидает оплаты',
  paid: 'Оплачен',
  delivered: 'Доставлен',
  completed: 'Завершён',
  cancelled: 'Отменён',
}

function Activation({ card }: { card: Order['cards'][number] }) {
  const [notice, setNotice] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(card.code)
      setNotice('Код скопирован.')
    } catch {
      setNotice('Выделите и скопируйте код вручную.')
    }
  }
  return (
    <div className="actions activation">
      <strong>${card.nominal_usd}</strong>
      <code>{card.code}</code>
      <button type="button" className="secondary" onClick={copy}>
        Скопировать код
      </button>
      {notice && <span role="status">{notice}</span>}
    </div>
  )
}
function OrderItem({ order }: { order: Order }) {
  const canShow = order.status === 'paid' || order.status === 'delivered'
  return (
    <article className="record" data-state={order.status}>
      <h2>
        Заказ №{order.id} · {statusNames[order.status]}
      </h2>
      <p>
        {price(order.total_amount_rub)} · Создан {dateTime(order.created_at)}
      </p>
      {order.paid_at && <p>Оплата {dateTime(order.paid_at)}</p>}
      {canShow &&
        (order.cards.length ? (
          order.cards.map((card, index) => <Activation key={index} card={card} />)
        ) : (
          <p>Код пока недоступен. Проверьте почту или обновите список позже.</p>
        ))}
    </article>
  )
}
export default function Orders() {
  const { data, error, offset, refresh } = useResource(listOrders)
  return (
    <>
      <h1>Мои заказы</h1>
      {!data ? (
        <Loading error={error} retry={refresh} />
      ) : (
        <>
          {!data.orders.length && <Empty />}
          {data.orders.map((order) => (
            <OrderItem key={order.id} order={order} />
          ))}
          <Pagination
            label="Страницы заказов"
            total={data.total}
            offset={offset}
            change={refresh}
          />
          <div className="actions">
            <button type="button" className="secondary" onClick={() => refresh()}>
              Обновить заказы
            </button>
          </div>
        </>
      )}
    </>
  )
}
