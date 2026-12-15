import { logout, useEmail } from '@/api/auth'
import { NavLink, useNavigate } from 'react-router-dom'
import { brand } from '@/config/site'
import { routes } from '@/config/routes'

export default function Header() {
  const email = useEmail()
  const navigate = useNavigate()
  return (
    <header>
      <NavLink to={routes.catalog}>
        <strong>{brand}</strong>
      </NavLink>
      <nav aria-label="Основное меню">
        <NavLink to={routes.catalog}>Каталог</NavLink>
        {email ? (
          <>
            <NavLink to={routes.orders}>Личный кабинет</NavLink>
            <button
              onClick={() => {
                logout()
                navigate(routes.catalog, { replace: true })
              }}
            >
              Выйти
            </button>
          </>
        ) : (
          <>
            <NavLink to={routes.login}>Войти</NavLink>
            <NavLink to={routes.register}>Регистрация</NavLink>
          </>
        )}
      </nav>
    </header>
  )
}
