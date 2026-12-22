import { useState, useRef } from 'react'
import { CircleAlert, CircleCheck, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { routes } from '@/config/routes'
import CardSummary from '@/components/CardSummary'
import Confirm from '@/components/Confirm'
import Empty from '@/components/Empty'
import { listSubscriptions, cancelSubscription, type Subscription } from '@/api/subscriptions'
import { ApiError, errorMessage } from '@/api/client'
import { useResource } from '@/hooks/useResource'
import { Loading } from '@/components/Results'
import { price, dateTime } from '@/config/format'

function Renewal({ item }: { item: Subscription }) {
  const overdue = item.status === 'past_due'
  return (
    <>
      <p className={overdue ? 'record-status overdue' : 'record-status'}>
        {overdue ? (
          <CircleAlert size={18} aria-hidden="true" />
        ) : (
          <CircleCheck size={18} aria-hidden="true" />
        )}
        {overdue ? 'Платёж просрочен' : 'Активна'}
      </p>
      <p className="field-note">
        {item.card_mask && /^\*{4} \d{4}$/.test(item.card_mask)
          ? 'Карта ' + item.card_mask
          : 'Данные карты недоступны'}
      </p>
      <dl className="renewal-details">
        <div>
          <dt>{overdue ? 'Повторная попытка' : 'Следующее списание'}</dt>
          <dd>
            <time dateTime={item.next_billing_at}>{dateTime(item.next_billing_at)}</time>
          </dd>
        </div>
        <div>
          <dt>Цена продления</dt>
          <dd>{price(item.price_rub)}</dd>
        </div>
      </dl>
    </>
  )
}

export default function Subscriptions() {
  const { data, error, refresh } = useResource(listSubscriptions)
  const sending = useRef(false)
  const [saving, setSaving] = useState<number | null>(null)
  const [problem, setProblem] = useState('')
  const [checking, setChecking] = useState<number | null>(null)
  function reload() {
    setProblem('')
    setChecking(null)
    refresh()
  }
  async function cancel(id: number) {
    if (sending.current) return
    sending.current = true
    setSaving(id)
    setProblem('')
    try {
      await cancelSubscription(id)
    } catch (e) {
      const status = e instanceof ApiError ? e.status : undefined
      if (status && status >= 400 && status < 500 && status !== 408) {
        setProblem(
          status === 403
            ? 'Нет доступа к этой подписке.'
            : status === 404
              ? 'Подписка не найдена. Обновите список.'
              : errorMessage(e),
        )
        return
      }
    } finally {
      sending.current = false
      setSaving(null)
    }
    setChecking(id)
    refresh()
  }

  const uncertain =
    checking !== null && !data?.some((item) => item.id === checking && item.status === 'cancelled')
  return (
    <>
      <h1>Мои подписки</h1>
      {problem && <p role="alert">{problem}</p>}
      {uncertain && (data || error) && (
        <div className="payment-note" role="status">
          <CircleAlert size={22} aria-hidden="true" />
          <div>
            <strong>Нет подтверждения отмены подписки №{checking}</strong>
            <p>
              Обновите список, чтобы проверить статус. Повторно отправлять запрос на отмену пока не
              нужно.
            </p>
          </div>
        </div>
      )}
      {uncertain && data && (
        <button className="check-renewal" type="button" onClick={reload}>
          Обновить подписки
        </button>
      )}
      {!data ? (
        <Loading error={error} retry={reload} />
      ) : (
        <>
          {!data.length && !uncertain && <Empty subscription />}
          {data.map((item) => (
            <article className="record subscription" key={item.id}>
              <div className="record-head">
                <h2>Подписка №{item.id}</h2>
                <time dateTime={item.created_at}>Оформлена {dateTime(item.created_at)}</time>
              </div>
              <CardSummary nominal={item.nominal_usd} />
              {item.status === 'cancelled' ? (
                <>
                  <p className="record-status">
                    <CircleCheck size={18} aria-hidden="true" />
                    Автопродление отключено
                  </p>
                  <p>
                    Новых списаний не будет. Если платёж уже начался, он может завершиться.
                    Купленные коды останутся в заказах.
                  </p>
                  <Link className="button secondary" to={routes.orders}>
                    Мои заказы
                  </Link>
                </>
              ) : (
                item.id !== checking && (
                  <>
                    <Renewal item={item} />
                    <Confirm
                      action="Отключить автопродление"
                      title={'Отключить подписку №' + item.id + '?'}
                      description="Новых списаний не будет. Начатый платёж может завершиться. Купленные коды останутся в заказах."
                      confirmLabel="Отключить"
                      busy={saving === item.id}
                      disabled={saving !== null || uncertain}
                      onConfirm={() => cancel(item.id)}
                    />
                  </>
                )
              )}
              {(item.status === 'past_due' || (item.id === checking && uncertain)) && (
                <Link className="help-link" to={routes.help}>
                  Помощь со списанием
                </Link>
              )}
            </article>
          ))}
          {!uncertain && (
            <button
              type="button"
              className="plain reload"
              disabled={saving !== null}
              onClick={reload}
            >
              <RefreshCw size={17} aria-hidden="true" />
              Обновить подписки
            </button>
          )}
        </>
      )}
    </>
  )
}
