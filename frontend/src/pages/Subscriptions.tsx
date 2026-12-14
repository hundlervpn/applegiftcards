import Confirm from '@/components/Confirm'
import { useState } from 'react'
import { listSubscriptions, cancelSubscription, type Subscription } from '@/api/subscriptions'
import { ApiError, errorMessage } from '@/api/client'
import { useResource } from '@/hooks/useResource'
import { Loading } from '@/components/Results'
import { price, dateTime } from '@/config/format'

const names: Record<Subscription['status'], string> = {
  active: 'Активна',
  past_due: 'Платёж просрочен',
  cancelled: 'Автопродление отключено',
}
export default function Subscriptions() {
  const { data, error, refresh } = useResource(listSubscriptions)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  async function cancel(id: number) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await cancelSubscription(id)
      refresh()
    } catch (e) {
      const status = e instanceof ApiError ? e.status : undefined
      setProblem(
        status === 403
          ? 'Нет доступа к этой подписке.'
          : status === 404
            ? 'Подписка не найдена. Обновите список.'
            : errorMessage(e),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <h1>Мои подписки</h1>
      {problem && <p role="alert">{problem}</p>}
      {!data ? (
        <Loading error={error} retry={refresh} />
      ) : (
        <>
          {!data.length && <p>Подписок пока нет.</p>}
          {data.map((item) => (
            <article key={item.id}>
              <h2>
                Подписка №{item.id} · {names[item.status]}
              </h2>
              <p>
                Apple Gift Card ${item.nominal_usd} · {price(item.price_rub)}
              </p>
              <p>Оформлена {dateTime(item.created_at)}</p>
              <p>
                {item.card_mask && /^\*{4} \d{4}$/.test(item.card_mask)
                  ? 'Карта ' + item.card_mask
                  : 'Данные карты недоступны'}
              </p>
              {item.status !== 'cancelled' && (
                <>
                  <p>
                    {item.status === 'past_due' ? 'Повторная попытка' : 'Следующее списание'}{' '}
                    {dateTime(item.next_billing_at)}
                  </p>
                  <Confirm
                    action="Отключить автопродление"
                    title={'Отключить подписку №' + item.id + '?'}
                    description="Новых списаний по этой подписке не будет. Купленные коды останутся в заказах."
                    confirmLabel="Отключить"
                    busy={busy}
                    onConfirm={() => cancel(item.id)}
                  />
                </>
              )}
            </article>
          ))}
          <div className="actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                setProblem('')
                refresh()
              }}
            >
              Обновить подписки
            </button>
          </div>
        </>
      )}
    </>
  )
}
