import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { routes } from '@/config/routes'
import { useEmail } from '@/api/auth'

export default function Payment() {
  const email = useEmail()
  return (
    <section className="flow">
      <div className="flow-caption">
        <Mail size={20} aria-hidden="true" /> Доставка по почте
      </div>
      <h1>Статус платежа</h1>
      <p>
        На этой странице нет подтверждения оплаты. Когда платёж пройдёт, код придёт на почту из
        заказа.
      </p>
      <div className="purchase-info">
        <h2>Письма пока нет?</h2>
        <p>Проверьте папку «Спам». Если вы уже заплатили, не оформляйте заказ повторно.</p>
        <p>
          {email
            ? 'Статус покупки можно проверить в истории заказов.'
            : 'Для доступа к истории зарегистрируйтесь с почтой из заказа.'}
        </p>
      </div>
      <div className="stack">
        {email ? (
          <Link className="button" to={routes.orders}>
            Мои заказы
          </Link>
        ) : (
          <Link className="button secondary" to={routes.register} state={{ from: routes.orders }}>
            Создать аккаунт
          </Link>
        )}
        <Link className="under" to={routes.help}>
          Помощь с покупкой
        </Link>
      </div>
    </section>
  )
}
