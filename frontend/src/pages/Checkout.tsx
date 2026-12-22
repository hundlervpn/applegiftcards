import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, CircleAlert, CreditCard, Mail } from 'lucide-react'
import { useEmail } from '@/api/auth'
import { getCatalog } from '@/api/catalog'
import CardSummary from '@/components/CardSummary'
import { Loading } from '@/components/Results'
import { routes } from '@/config/routes'
import { price } from '@/config/format'
import { validEmail } from '@/config/validation'
import { useResource } from '@/hooks/useResource'
import { available } from '@/store/catalog'

function DeliveryEmail({ account }: { account: string | null }) {
  const [address, setAddress] = useState('')
  const [touched, setTouched] = useState(false)
  const invalid = touched && !validEmail(address.trim())
  if (account)
    return (
      <div>
        <h2>Почта для доставки</h2>
        <p>{account}</p>
      </div>
    )
  return (
    <div>
      <label htmlFor="delivery-email">Куда отправить код?</label>
      <div className="input-icon">
        <input
          id="delivery-email"
          type="email"
          placeholder="name@example.com"
          autoComplete="email"
          required
          maxLength={254}
          aria-invalid={invalid}
          aria-describedby="email-hint"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onBlur={() => setTouched(true)}
        />
        {invalid ? <CircleAlert aria-hidden="true" /> : <Mail aria-hidden="true" />}
      </div>
      <p className="field-note" id="email-hint" role={invalid ? 'alert' : undefined}>
        {invalid
          ? 'Укажите адрес целиком, например name@example.com.'
          : 'После оплаты пришлём код на эту почту. Регистрироваться не нужно.'}
      </p>
    </div>
  )
}

export default function Checkout() {
  const [params] = useSearchParams()
  const email = useEmail()
  const recurring = params.get('mode') === 'subscription'
  const nominal = params.get('nominal')
  const supported = (params.get('region') ?? 'US') === 'US'
  const { data, error, refresh } = useResource(getCatalog)
  const item = supported && data?.find((p) => String(p.nominal_usd) === nominal && available(p))
  const back = routes.catalog + (recurring ? '?mode=subscription' : '')
  const from = routes.checkout + '?nominal=' + nominal + '&mode=subscription'
  return (
    <section className="flow checkout">
      <Link className="back" to={back} state={supported ? { nominal } : undefined}>
        <ChevronLeft size={18} aria-hidden="true" /> Изменить выбор
      </Link>
      <h1>{recurring ? 'Автодоставка' : 'Проверка заказа'}</h1>
      {!data ? (
        <Loading error={error} retry={refresh} />
      ) : !item ? (
        <div className="stack">
          <p role="alert">
            {supported
              ? 'Этот номинал недоступен. Выберите другую карту.'
              : 'Пока доступны только карты для аккаунтов США.'}
          </p>
          <Link className="button" to={back}>
            Выбрать карту
          </Link>
        </div>
      ) : (
        <>
          <div className="line-item">
            <CardSummary nominal={item.nominal_usd} />
          </div>
          {recurring ? (
            <div className="purchase-info">
              <h2>Новая карта каждые 30 дней</h2>
              <p>Цена продления может измениться. Отключить автопродление можно в кабинете.</p>
              {email && <p>Код придёт на {email}</p>}
            </div>
          ) : (
            <DeliveryEmail account={email} />
          )}
          <dl className="total">
            <dt>{recurring ? 'Первый платёж' : 'Итого'}</dt>
            <dd>{price(item.price_rub)}</dd>
          </dl>
          {recurring && !email ? (
            <div className="stack">
              <Link to={routes.login} state={{ from }} className="button">
                Войти в аккаунт
              </Link>
              <Link to={routes.register} state={{ from }} className="under">
                Создать аккаунт
              </Link>
            </div>
          ) : (
            <>
              <div role="status" className="payment-note">
                <CreditCard size={22} aria-hidden="true" />
                <div>
                  <strong>Оплата временно недоступна</strong>
                  <p>Заказ не создан. Деньги не списаны.</p>
                </div>
              </div>
              <Link className="under" to={routes.help}>
                Помощь с покупкой
              </Link>
            </>
          )}
        </>
      )}
    </section>
  )
}
