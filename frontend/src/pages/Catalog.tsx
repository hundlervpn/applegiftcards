import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { price } from '@/config/format'
import { routes } from '@/config/routes'
import { useAppDispatch, useAppSelector } from '@/store'
import { available, selectCard, loadCatalog } from '@/store/catalog'

export default function Catalog() {
  const dispatch = useAppDispatch()
  const { items, ready, error, selected, changed, request } = useAppSelector((s) => s.catalog)
  useEffect(() => {
    const task = dispatch(loadCatalog())
    return () => task.abort()
  }, [dispatch])
  return (
    <>
      <h1>Подарочные карты Apple</h1>
      <p>Карты для американского App Store. Код придёт на почту после оплаты.</p>
      {error ? (
        <p role="alert">{error}</p>
      ) : !ready ? (
        <p role="status">Загружаем каталог…</p>
      ) : (
        <>
          {changed && <p role="status">Выбранная карта закончилась. Выберите другой номинал.</p>}
          {!items.length ? (
            <p>Каталог пока пуст.</p>
          ) : (
            <>
              {!items.some(available) && <p>Все карты распроданы.</p>}
              <fieldset>
                <legend>Номинал карты</legend>
                {items.map((p) => (
                  <label key={p.nominal_usd} className="choice">
                    <input
                      type="radio"
                      name="nominal"
                      disabled={!available(p)}
                      checked={selected === p.nominal_usd}
                      onChange={() => dispatch(selectCard(p.nominal_usd))}
                    />
                    <span>
                      ${p.nominal_usd} · {price(p.price_rub)} ·{' '}
                      {available(p) ? 'В наличии ' + p.available_count : 'Нет в наличии'}
                    </span>
                  </label>
                ))}
              </fieldset>
            </>
          )}
        </>
      )}
      <div className="actions">
        {ready && selected !== null && (
          <Link className="button" to={routes.checkout + '?nominal=' + selected}>
            Оформить заказ
          </Link>
        )}
        <button
          type="button"
          className="secondary"
          disabled={!!request}
          onClick={() => dispatch(loadCatalog())}
        >
          {error ? 'Повторить' : 'Обновить остатки'}
        </button>
      </div>
    </>
  )
}
