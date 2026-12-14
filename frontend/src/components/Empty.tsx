import { Link } from 'react-router-dom'
import { routes } from '@/config/routes'
import { PackageOpen, CalendarDays } from 'lucide-react'
export default function Empty({ subscription = false }: { subscription?: boolean }) {
  return (
    <section className="empty">
      {subscription ? <CalendarDays size={32} /> : <PackageOpen size={32} />}
      <h2>{subscription ? 'Подписок пока нет.' : 'Заказов пока нет.'}</h2>
      <p>
        {subscription
          ? 'Здесь можно проверить дату следующего списания и отключить автопродление.'
          : 'Здесь появятся ваши покупки и коды оплаченных карт.'}
      </p>
      <Link className="button" to={routes.catalog + (subscription ? '?mode=subscription' : '')}>
        {subscription ? 'Посмотреть автодоставку' : 'Выбрать карту'}
      </Link>
    </section>
  )
}
