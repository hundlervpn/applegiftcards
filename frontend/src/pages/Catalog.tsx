import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, ChevronDown, RefreshCw, Mail, Globe, CalendarDays } from 'lucide-react'
import { price } from '@/config/format'
import { routes } from '@/config/routes'
import Gift from '@/components/Gift'
import { useAppDispatch, useAppSelector } from '@/store'
import { available, selectCard, loadCatalog } from '@/store/catalog'

export default function Catalog() {
  const dispatch = useAppDispatch()
  const [params, setParams] = useSearchParams()
  const recurring = params.get('mode') === 'subscription'
  const { items, ready, error, selected, changed, request } = useAppSelector((s) => s.catalog)
  useEffect(() => {
    const task = dispatch(loadCatalog())
    return () => task.abort()
  }, [dispatch])
  const card = ready ? items.find((p) => p.nominal_usd === selected && available(p)) : undefined
  const checkout =
    routes.checkout + '?nominal=' + selected + (recurring ? '&mode=subscription' : '')
  return (
    <div className="storefront">
      <div className="product">
        <p className="eyebrow">App Store US</p>
        <h1>
          Apple Gift Card <span>для США</span>
        </h1>
        <p className="lead">Пополняйте баланс Apple и оплачивайте приложения, игры и подписки.</p>
        <Gift nominal={card?.nominal_usd} />
      </div>
      <section className="purchase" aria-label="Выбор карты">
        <h2>Выберите карту</h2>
        <p className="region-note">
          Карта подходит только для аккаунтов Apple с регионом США. Код придёт на почту после
          оплаты.
        </p>
        <div className="switch" role="group" aria-label="Способ покупки">
          <button aria-pressed={!recurring} onClick={() => setParams({}, { replace: true })}>
            Разово
          </button>
          <button
            aria-pressed={recurring}
            onClick={() => setParams({ mode: 'subscription' }, { replace: true })}
          >
            Автодоставка
          </button>
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : !ready ? (
          <p role="status">Загружаем каталог…</p>
        ) : (
          <>
            {changed && <p role="status">Выбранная карта закончилась. Выберите другой номинал.</p>}
            {!items.length ? (
              <p role="status">Каталог пока пуст.</p>
            ) : (
              <>
                <div className="select-top">
                  <label htmlFor="nominal">Номинал карты</label>
                  <button
                    className="plain"
                    disabled={!!request}
                    onClick={() => dispatch(loadCatalog())}
                  >
                    <RefreshCw size={15} />
                    Обновить остатки
                  </button>
                </div>
                <div className="select-wrap">
                  <select
                    id="nominal"
                    value={selected ?? ''}
                    onChange={(e) => dispatch(selectCard(Number(e.target.value)))}
                  >
                    <option disabled value="">
                      Выберите номинал
                    </option>
                    {items.map((p) => (
                      <option key={p.nominal_usd} value={p.nominal_usd} disabled={!available(p)}>
                        ${p.nominal_usd} · {price(p.price_rub)} ·{' '}
                        {available(p) ? 'Осталось ' + p.available_count : 'Нет в наличии'}
                      </option>
                    ))}
                  </select>
                  {card && (
                    <div className="selected-value" aria-hidden="true">
                      <strong>${card.nominal_usd}</strong>
                      <span>{price(card.price_rub)}</span>
                    </div>
                  )}
                  <ChevronDown size={20} />
                </div>
                {!items.some(available) && <p role="status">Все карты распроданы.</p>}
              </>
            )}
          </>
        )}
        {(error || (ready && !items.length)) && (
          <button className="secondary" onClick={() => dispatch(loadCatalog())}>
            Повторить
          </button>
        )}
        <dl className="details">
          <div>
            <dt>
              <Globe size={18} />
              Регион карты
            </dt>
            <dd>США</dd>
          </div>
          <div>
            <dt>
              <Mail size={18} />
              Доставка
            </dt>
            <dd>На почту после оплаты</dd>
          </div>
          {recurring && (
            <div>
              <dt>
                <CalendarDays size={18} />
                Период
              </dt>
              <dd>Каждые 30 дней</dd>
            </div>
          )}
        </dl>
        {recurring && (
          <p className="hint">
            Для автодоставки нужен аккаунт. Цена продления может измениться. Отключить списания
            можно в кабинете.
          </p>
        )}
        {card && (
          <Link className="button primary-action" to={checkout}>
            {recurring ? 'Автодоставка' : 'Проверить заказ'} · {price(card.price_rub)}
            <ArrowRight size={19} />
          </Link>
        )}
        <Link className="under" to={routes.activate}>
          Как активировать карту?
        </Link>
      </section>
    </div>
  )
}
