import { NavLink } from 'react-router-dom'
import { brand } from '@/config/site'
import { routes } from '@/config/routes'

export default function Header() {
  return (
    <header>
      <NavLink to={routes.catalog}>
        <strong>{brand}</strong>
      </NavLink>
      <nav aria-label="Основное меню">
        <NavLink to={routes.catalog}>Каталог</NavLink>
        <NavLink to={routes.login}>Войти</NavLink>
        <NavLink to={routes.register}>Регистрация</NavLink>
      </nav>
    </header>
  )
}
