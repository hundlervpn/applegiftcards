import { useEffect, useRef } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Globe,
  Mail,
  RefreshCw,
} from 'lucide-react'
import type { Product } from '@/api/catalog'
import { price } from '@/config/format'
import { routes } from '@/config/routes'
import Gift from '@/components/Gift'
import { useAppDispatch, useAppSelector } from '@/store'
import {
  available,
  loadCatalog,
  regions,
  selectCard,
  selectRegion,
  type Region,
} from '@/store/catalog'
import '@/styles/catalog.css'

function NominalField({ card }: { card?: Product }) {
  const dispatch = useAppDispatch()
  const { items, ready, error, selectionReset, region, request } = useAppSelector((s) => s.catalog)
  const supported = region === 'US'
  const inStock = ready && items.some(available)
  const retry = !!error || (ready && !items.length)

  function message() {
    if (!supported) return 'Пока доступны только карты для аккаунтов США.'
    if (error) return error
    if (!ready) return 'Загружаем каталог…'
    if (!items.length) return 'Каталог пока пуст.'
    if (selectionReset === 'soldOut' && inStock)
      return 'Выбранная карта закончилась. Выберите другой номинал.'
    if (selectionReset === 'region' && inStock) return 'Выберите номинал в долларах США.'
  }

  return (
    <div className="nominal-field">
      <div className="select-top">
        <label htmlFor="nominal">Номинал карты</label>
        {supported && (
          <button className="plain" disabled={!!request} onClick={() => dispatch(loadCatalog())}>
            <RefreshCw size={16} aria-hidden="true" />
            {retry ? 'Повторить' : 'Обновить остатки'}
          </button>
        )}
      </div>
      <div className="select-wrap">
        <select
          id="nominal"
          disabled={!inStock}
          aria-describedby="stock-hint"
          value={card ? card.nominal_usd : ''}
          onChange={(e) => dispatch(selectCard(Number(e.target.value)))}
        >
          <option disabled value="">
            {!supported
              ? 'Недоступно в этом регионе'
              : ready && !inStock
                ? 'Нет карт в наличии'
                : 'Выберите номинал'}
          </option>
          {ready &&
            items.map((p) => (
              <option key={p.nominal_usd} value={p.nominal_usd} disabled={!available(p)}>
                ${p.nominal_usd} · {price(p.price_rub)} ·{' '}
                {available(p) ? 'Осталось ' + p.available_count : 'Нет в наличии'}
              </option>
            ))}
        </select>
        {card && (
          <span className="selected-value" aria-hidden="true">
            ${card.nominal_usd} <span>·</span> {price(card.price_rub)}
          </span>
        )}
        <ChevronDown size={21} aria-hidden="true" />
      </div>
      <div id="stock-hint" role={error ? 'alert' : 'status'}>
        {message()}
        {ready && !!items.length && !inStock && <p>Все карты распроданы.</p>}
      </div>
    </div>
  )
}

export default function Catalog() {
  const dispatch = useAppDispatch()
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const recurring = params.get('mode') === 'subscription'
  const { items, ready, selected, region } = useAppSelector((s) => s.catalog)
  const help = useRef<HTMLDialogElement>(null)
  const showHelp = () => help.current?.showModal()
  const restore = useRef(region === 'US' ? Number(state?.nominal) || undefined : undefined)
  useEffect(() => {
    if (region !== 'US') {
      restore.current = undefined
      return
    }
    const task = dispatch(loadCatalog(restore.current))
    task.then((action) => {
      if (loadCatalog.fulfilled.match(action)) restore.current = undefined
    })
    return () => task.abort()
  }, [dispatch, region])
  const card =
    ready && region === 'US'
      ? items.find((p) => p.nominal_usd === selected && available(p))
      : undefined
  const checkout =
    routes.checkout + '?nominal=' + selected + (recurring ? '&mode=subscription' : '')
  const action = recurring ? 'Условия автодоставки' : 'К оформлению'
  return (
    <div className="catalog">
      <div className="catalog-title">
        <h1>Apple Gift Card</h1>
        <div className="region-row">
          <div className="select-wrap">
            <label htmlFor="region">Регион аккаунта</label>
            <select
              id="region"
              value={region}
              onChange={(e) => dispatch(selectRegion(e.target.value as Region))}
            >
              {Object.entries(regions).map(([id, { name, currency }]) => (
                <option key={id} value={id}>
                  {name} · {currency}
                </option>
              ))}
            </select>
            <span className="selected-value" aria-hidden="true">
              {regions[region].name}
            </span>
            <ChevronDown size={21} aria-hidden="true" />
          </div>
          <button
            className="icon"
            aria-label="Как проверить регион аккаунта?"
            aria-haspopup="dialog"
            onClick={showHelp}
          >
            <CircleHelp size={20} />
          </button>
        </div>
      </div>
      <Gift />
      <NominalField card={card} />
      <div className="delivery">
        <button
          className="plain"
          role="switch"
          aria-checked={recurring}
          aria-describedby="delivery-hint"
          onClick={() => setParams(recurring ? {} : { mode: 'subscription' }, { replace: true })}
        >
          Автодоставка каждые 30 дней
          <span aria-hidden="true" />
        </button>
        <p id="delivery-hint">
          {recurring
            ? 'Для автодоставки нужен аккаунт. Цена продления может измениться. Отключить можно в кабинете.'
            : 'Разовая покупка без регистрации'}
        </p>
      </div>
      <div className="catalog-total">
        <dl aria-live="polite">
          <dt>{recurring ? 'Первый платёж' : 'Итого'}</dt>
          <dd>{card ? price(card.price_rub) : '—'}</dd>
        </dl>
        {card ? (
          <Link className="button" to={checkout}>
            {action}
          </Link>
        ) : (
          <button disabled>{action}</button>
        )}
        <p>
          <Mail size={18} aria-hidden="true" />
          Код придёт на почту после оплаты
        </p>
      </div>
      <footer>
        <button className="plain" aria-haspopup="dialog" onClick={showHelp}>
          <Globe size={18} aria-hidden="true" />
          Как проверить регион аккаунта?
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <Link to={routes.help}>
          Помощь с покупкой <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </footer>
      <dialog ref={help} aria-labelledby="region-title">
        <h2 id="region-title">Как проверить регион аккаунта?</h2>
        <p>
          На iPhone откройте «Настройки», нажмите на своё имя и выберите «Медиаматериалы и покупки»
          → «Просмотреть» → «Страна или регион».
        </p>
        <p>Регион карты должен совпадать с регионом аккаунта Apple.</p>
        <button onClick={() => help.current?.close()}>Понятно</button>
      </dialog>
    </div>
  )
}
