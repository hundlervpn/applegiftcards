import Confirm from '@/components/Confirm'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { deactivate, useEmail } from '@/api/auth'
import { errorMessage } from '@/api/client'
import { routes } from '@/config/routes'
import { useAppDispatch, setNotice } from '@/store'

export default function Profile() {
  const email = useEmail()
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
      <p>{email}</p>
      <section>
        <h2>Деактивация аккаунта</h2>
        <p>
          Все подписки будут отменены. Вход и доступ к кодам закроются. Заказы и купленные карты
          сохранятся в базе. Заранее сохраните нужные коды.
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
