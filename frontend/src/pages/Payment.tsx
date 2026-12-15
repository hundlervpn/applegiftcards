import { Link } from 'react-router-dom'
import { routes } from '@/config/routes'
import { useEmail } from '@/api/auth'
export default function Payment() {
  const email = useEmail()
  return (
    <section className="guide">
      <h1>Статус платежа</h1>
      <p>
        На этой странице нет подтверждения оплаты. Если вы уже заплатили, дождитесь письма с кодом.
        Проверьте папку «Спам», прежде чем повторять покупку.
      </p>
      <div className="actions">
        {email ? (
          <Link className="button" to={routes.orders}>
            Мои заказы
          </Link>
        ) : (
          <Link className="button" to={routes.register} state={{ from: routes.orders }}>
            Создать аккаунт
          </Link>
        )}
        <Link to={routes.help}>Помощь с покупкой</Link>
      </div>
    </section>
  )
}
