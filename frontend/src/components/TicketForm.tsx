import { useState, useRef, type FormEvent } from 'react'
import { useResource } from '@/hooks/useResource'
import { orderOptions, sendTicket } from '@/api/support'
import { errorMessage, ApiError } from '@/api/client'
import { dateTime } from '@/config/format'
import { Loading, Pagination } from './Results'

function OrderPicker({
  value,
  choose,
}: {
  value: number | null
  choose: (id: number | null) => void
}) {
  const { data, error, offset, refresh } = useResource(orderOptions)
  if (!data) return <Loading error={error} retry={refresh} />
  return (
    <>
      {data.orders.length ? (
        <label>
          Ваш заказ
          <select value={value ?? ''} onChange={(e) => choose(Number(e.target.value) || null)}>
            <option value="">Выберите заказ</option>
            {data.orders.map((order) => (
              <option key={order.id} value={order.id}>
                №{order.id} · {dateTime(order.created_at)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>Заказов пока нет. Можно отправить обращение без привязки.</p>
      )}
      <Pagination
        label="Выбор заказа"
        total={data.total}
        offset={offset}
        change={(next) => {
          choose(null)
          refresh(next)
        }}
      />
    </>
  )
}
export default function TicketForm({ onSuccess }: { onSuccess: () => void }) {
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [linkOrder, setLinkOrder] = useState(false)
  const [orderId, setOrderId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<number | null>(null)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (sending.current) return
    setCreated(null)
    setError('')
    const input = {
      subject: subject.trim(),
      message: message.trim(),
      order_id: linkOrder ? orderId : null,
    }
    const subjectLength = [...input.subject].length
    const messageLength = [...input.message].length
    if (subjectLength < 5 || subjectLength > 120)
      return setError('Тема должна содержать от 5 до 120 символов.')
    if (messageLength < 10 || messageLength > 2000)
      return setError('Сообщение должно содержать от 10 до 2000 символов.')
    if (linkOrder && !orderId) return setError('Выберите заказ или снимите привязку.')
    sending.current = true
    setBusy(true)
    try {
      const ticket = await sendTicket(input)
      setCreated(ticket.id)
      setSubject('')
      setMessage('')
      setOrderId(null)
      setLinkOrder(false)
      onSuccess()
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined
      setError(
        status === 404
          ? 'Заказ не найден. Выберите другой или снимите привязку.'
          : status === 422
            ? 'Проверьте тему, сообщение и выбранный заказ.'
            : !status || status >= 500
              ? 'Нет подтверждения отправки. Обновите список обращений, прежде чем отправлять ещё раз.'
              : errorMessage(err),
      )
    } finally {
      setBusy(false)
      sending.current = false
    }
  }
  return (
    <form
      onSubmit={submit}
      onChange={() => {
        setCreated(null)
        setError('')
      }}
    >
      <label>
        Тема
        <input
          placeholder="Например, не пришёл код"
          disabled={busy}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </label>
      <label>
        Сообщение
        <textarea
          disabled={busy}
          placeholder="Что произошло и что вы уже пробовали?"
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <fieldset disabled={busy}>
        <label className="choice">
          <input
            type="checkbox"
            checked={linkOrder}
            onChange={(e) => {
              setOrderId(null)
              setLinkOrder(e.target.checked)
            }}
          />
          Привязать заказ
        </label>
        {linkOrder && <OrderPicker value={orderId} choose={setOrderId} />}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {created && <p role="status">Обращение №{created} отправлено.</p>}
      <button disabled={busy || (linkOrder && !orderId)}>
        {busy ? 'Отправляем…' : 'Отправить обращение'}
      </button>
    </form>
  )
}
