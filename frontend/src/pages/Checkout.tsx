import { useSearchParams, Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useEmail } from '@/api/auth'
import { getCatalog } from '@/api/catalog'
import { routes } from '@/config/routes'
import { price } from '@/config/format'
import { useResource } from '@/hooks/useResource'
import { available } from '@/store/catalog'
import { Loading } from '@/components/Results'
import Gift from '@/components/Gift'

export default function Checkout() {
  const [params] = useSearchParams()
  const email = useEmail()
  const recurring = params.get('mode') === 'subscription'
  const { data, error, refresh } = useResource(getCatalog)
  const item = data?.find((p) => String(p.nominal_usd) === params.get('nominal') && available(p))
  const back = routes.catalog + (recurring ? '?mode=subscription' : '')
  const from = routes.checkout + '?nominal=' + item?.nominal_usd + '&mode=subscription'
  return (
    <div className="storefront review">
      <div className="product">
        <Link className="back" to={back}>
          <ArrowLeft size={18} />
          Изменить выбор
        </Link>
        <h1>{recurring ? 'Автодоставка' : 'Разовая покупка'}</h1>
        <Gift nominal={item?.nominal_usd} />
      </div>
      <section className="purchase">
        <h2>Проверка заказа</h2>
        {!data ? (
          <Loading error={error} retry={refresh} />
        ) : !item ? (
          <>
            <p role="alert">Этот номинал недоступен. Выберите другую карту.</p>
            <Link className="button" to={back}>
              Выбрать карту
            </Link>
          </>
        ) : (
          <>
            <dl className="details">
              <div>
                <dt>Apple Gift Card для США</dt>
                <dd>${item.nominal_usd}</dd>
              </div>
              <div>
                <dt>{recurring ? 'Первый платёж' : 'Итого'}</dt>
                <dd>{price(item.price_rub)}</dd>
              </div>
              {email && (
                <div>
                  <dt>Почта аккаунта</dt>
                  <dd>{email}</dd>
                </div>
              )}
            </dl>
            {recurring && (
              <p>
                Новая карта каждые 30 дней. Цена может меняться при продлении. Автопродление можно
                отключить в кабинете.
              </p>
            )}
            {recurring && !email ? (
              <>
                <p>Чтобы управлять подпиской, войдите в аккаунт или зарегистрируйтесь.</p>
                <Link to={routes.login} state={{ from }} className="button primary-action">
                  Войти в аккаунт
                </Link>
                <Link to={routes.register} state={{ from }} className="under">
                  Создать аккаунт
                </Link>
              </>
            ) : (
              <>
                {!email && (
                  <p>
                    Для разовой покупки достаточно почты. Зарегистрироваться можно и после покупки.
                  </p>
                )}
                <p role="status" className="hint">
                  Приём платежей пока недоступен. Заказ не создан, деньги не списаны.
                </p>
                <Link to={routes.help}>Связаться с поддержкой по заказу</Link>
              </>
            )}
          </>
        )}
      </section>
    </div>
  )
}
