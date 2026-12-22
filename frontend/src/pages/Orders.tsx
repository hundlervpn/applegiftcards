import { Link } from 'react-router-dom'
import { CircleCheck, Copy, RefreshCw } from 'lucide-react'
import CardSummary from '@/components/CardSummary'
import { routes } from '@/config/routes'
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
    <div className="activation">
      <span>Код активации</span>
      <div>
        <code>{card.code}</code>
        <button
          type="button"
          className="icon"
          aria-label="Скопировать код"
          title="Скопировать код"
          onClick={copy}
        >
          <Copy size={20} aria-hidden="true" />
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
    </div>
  )
}
function OrderItem({ order }: { order: Order }) {
  const [open, setOpen] = useState(false)
  const paid = order.status === 'paid' || order.status === 'delivered'
  const cards = paid ? order.cards : []
  return (
    <article className="record">
      <div className="record-head">
        <h2>Заказ №{order.id}</h2>
        <time dateTime={order.created_at}>{dateTime(order.created_at)}</time>
      </div>
      {(cards.length ? cards : [null]).map((card, index) => (
        <div key={index}>
          <div className="record-product">
            <CardSummary nominal={card?.nominal_usd} />
            {index === 0 && <strong>{price(order.total_amount_rub)}</strong>}
          </div>
          {open && card && <Activation card={card} />}
        </div>
      ))}
      <p className={paid ? 'record-status' : undefined}>
        {paid && <CircleCheck size={18} aria-hidden="true" />}
        {statusNames[order.status]}
        {paid && cards.length > 0 && (cards.length > 1 ? ' · Коды доступны' : ' · Код доступен')}
      </p>
      {open && order.paid_at && <p className="field-note">Оплата {dateTime(order.paid_at)}</p>}
      {order.status === 'pending_payment' && (
        <p>
          Если вы уже заплатили, обновите список через несколько минут. Повторно платить не нужно.
        </p>
      )}
      {paid &&
        (cards.length ? (
          <div className="order-actions">
            <button
              type="button"
              className={open ? 'secondary' : undefined}
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {open ? 'Скрыть' : 'Получить'} {cards.length > 1 ? 'коды' : 'код'}
            </button>
            {open && (
              <Link className="button" to={routes.activate}>
                Как активировать карту?
              </Link>
            )}
          </div>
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
          <button type="button" className="plain reload" onClick={() => refresh()}>
            <RefreshCw size={17} aria-hidden="true" />
            Обновить заказы
          </button>
          <section className="order-help">
            <h2>Как найти старую покупку?</h2>
            <p>
              Проверьте, что вошли с той почтой, на которую пришёл код. Если покупали без аккаунта,
              зарегистрируйтесь с этим адресом и подтвердите почту.
            </p>
          </section>
        </>
      )}
      <Link to={routes.help} className="help-link">
        Помощь с заказом
      </Link>
    </>
  )
}
