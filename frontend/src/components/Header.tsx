import { useRef, useState } from 'react'
import { Menu, X, LogOut, UserRound } from 'lucide-react'
import { logout, useEmail } from '@/api/auth'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { brand } from '@/config/site'
import { routes } from '@/config/routes'

export default function Header() {
  const email = useEmail()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const returnTo = !email && pathname === routes.checkout ? { from: pathname + search } : undefined
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <header
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          setOpen(false)
          toggle.current?.focus()
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <div className="container topbar">
        <Link className="wordmark" to={routes.catalog}>
          <img src="/gift.svg" width="32" height="32" alt="" />
          {brand}
        </Link>
        <button
          type="button"
          ref={toggle}
          className="icon mobile-toggle"
          aria-label={open ? 'Закрыть меню' : 'Открыть меню'}
          aria-expanded={open}
          aria-controls="primary"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          id="primary"
          className={open ? 'expanded' : ''}
          aria-label="Основное меню"
          onClick={() => setOpen(false)}
        >
          <NavLink to={routes.catalog}>Карты</NavLink>
          <NavLink to={routes.activate}>Как активировать</NavLink>
          <NavLink to={routes.help}>Помощь</NavLink>
          {email && (
            <button
              className="plain"
              onClick={() => {
                navigate(routes.catalog, { replace: true, flushSync: true })
                logout()
              }}
            >
              <LogOut size={18} />
              Выйти
            </button>
          )}
        </nav>
        <Link className="enter" to={email ? routes.orders : routes.login} state={returnTo}>
          <UserRound size={20} aria-hidden="true" />
          <span>{email ? 'Кабинет' : 'Войти'}</span>
        </Link>
      </div>
    </header>
  )
}
