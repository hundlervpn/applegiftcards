import { Suspense, useEffect } from 'react'
import { useEmail } from '@/api/auth'
import {
  Navigate,
  useLocation,
  Link,
  NavLink,
  Outlet,
  useRouteError,
  isRouteErrorResponse,
} from 'react-router-dom'
import { routes } from '@/config/routes'
import { selectNotice, setNotice, useAppDispatch, useAppSelector } from '@/store'
import { brand } from '@/config/site'
import Header from './Header'

export function Layout() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [pathname])
  const message = useAppSelector(selectNotice)
  const dispatch = useAppDispatch()
  return (
    <>
      <a className="skip" href="#content">
        К содержанию
      </a>
      <Header key={pathname} />
      <main id="content" className="container" tabIndex={-1}>
        {message && (
          <div className="notice" role="status">
            {message}
            <button onClick={() => dispatch(setNotice(''))}>Закрыть</button>
          </div>
        )}
        <Suspense key={pathname} fallback={<p role="status">Загрузка…</p>}>
          <Outlet />
        </Suspense>
      </main>
      {pathname !== routes.catalog && pathname !== routes.help && (
        <footer className="container">
          <span>{brand}</span>
          <Link to={routes.help}>Связаться с поддержкой</Link>
        </footer>
      )}
    </>
  )
}
export function AccountLayout() {
  const location = useLocation()
  const email = useEmail()
  if (!email)
    return (
      <Navigate replace to={routes.login} state={{ from: location.pathname + location.search }} />
    )
  return (
    <div className="account">
      <div className="account-nav">
        <h2>Личный кабинет</h2>
        <p>{email}</p>
        <nav className="tabs" aria-label="Личный кабинет">
          <NavLink to={routes.orders}>Заказы</NavLink>
          <NavLink to={routes.subscriptions}>Подписки</NavLink>
          <NavLink to={routes.support}>Поддержка</NavLink>
          <NavLink to={routes.profile} end>
            Профиль
          </NavLink>
        </nav>
      </div>
      <div className="account-data">
        <Outlet key={email} />
      </div>
    </div>
  )
}
export function ErrorPage({ missing = false }: { missing?: boolean }) {
  const err = useRouteError()
  const code = missing ? 404 : isRouteErrorResponse(err) ? err.status : 500
  return (
    <section>
      <h1>
        {code} ·{' '}
        {code === 404
          ? 'Страница не найдена'
          : code === 403
            ? 'Нет доступа'
            : 'Не удалось открыть страницу'}
      </h1>
      <Link to={routes.catalog}>Вернуться в каталог</Link>
    </section>
  )
}
