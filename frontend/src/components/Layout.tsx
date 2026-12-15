import { Suspense } from 'react'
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
import Header from './Header'

export function Layout() {
  const message = useAppSelector(selectNotice)
  const dispatch = useAppDispatch()
  return (
    <>
      <Header />
      <main>
        {message && (
          <div className="notice" role="status">
            {message}
            <button onClick={() => dispatch(setNotice(''))}>Закрыть</button>
          </div>
        )}
        <Suspense fallback={<p role="status">Загрузка…</p>}>
          <Outlet />
        </Suspense>
      </main>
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
    <>
      <nav aria-label="Личный кабинет">
        <NavLink to={routes.orders}>Заказы</NavLink>
        <NavLink to={routes.subscriptions}>Подписки</NavLink>
        <NavLink to={routes.support}>Поддержка</NavLink>
        <NavLink to={routes.profile} end>
          Профиль
        </NavLink>
      </nav>
      <Outlet key={email} />
    </>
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
