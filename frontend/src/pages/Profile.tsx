import Confirm from '@/components/Confirm'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { deactivate } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { routes } from '@/config/routes'
import { useAppDispatch, setNotice } from '@/store'

export default function Profile() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await deactivate()
      dispatch(setNotice('Аккаунт деактивирован. Автопродление всех подписок отключено.'))
      navigate(routes.catalog, { replace: true })
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <>
      <h1>Профиль</h1>
      <section className="record">
        <h2>Почта для доставки</h2>
        <p>
          Коды приходят на почту, с которой вы вошли в кабинет. Купленные карты можно открыть в
          истории заказов.
        </p>
        <Link className="help-link" to={routes.orders}>
          Мои заказы
        </Link>
      </section>
      <section className="record">
        <h2>Деактивация аккаунта</h2>
        <p>
          Сохраните нужные коды до деактивации. Мы отключим все подписки и закроем доступ к
          кабинету. История покупок сохранится у сервиса.
        </p>
        {error && <p role="alert">{error}</p>}
        <Confirm
          action="Деактивировать аккаунт"
          title="Отключить аккаунт?"
          description="Все подписки будут отменены. Вы потеряете доступ к заказам и кодам. Это действие нельзя отменить."
          confirmLabel="Деактивировать"
          busy={busy}
          onConfirm={remove}
        />
      </section>
    </>
  )
}
