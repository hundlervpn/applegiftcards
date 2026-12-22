import { ChevronLeft, Mail, Eye, EyeOff } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { authenticate, useEmail } from '@/api/auth'
import { ApiError, errorMessage } from '@/api/client'
import { routes } from '@/config/routes'
import { validEmail, validPassword } from '@/config/validation'

export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const register = mode === 'register'
  const { state } = useLocation()
  const signedIn = useEmail()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resent, setResent] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const from = typeof state?.from === 'string' ? state.from : ''
  const checkout =
    from.startsWith(routes.checkout + '?') &&
    new URLSearchParams(from.split('?')[1]).get('mode') === 'subscription'
  if (signedIn)
    return (
      <Navigate replace to={/^\/(me(\/|$)|checkout(\?|$))/.test(from) ? from : routes.orders} />
    )
  async function submit(event: FormEvent, resend = false) {
    event.preventDefault()
    if (request.current) return
    setResent(false)
    const fields: Record<string, string> = {}
    if (!validEmail(email.trim())) fields.email = 'Укажите почту в формате name@example.com.'
    if (!password || (register && !validPassword(password)))
      fields.password = register
        ? 'Нужно от 8 символов, буква и цифра. Максимум 72 байта.'
        : 'Введите пароль.'
    if (pending && !resend && !/^\d{8}$/.test(code))
      fields.verification_code = 'Введите восемь цифр из письма.'
    setErrors(fields)
    const invalid = Object.keys(fields)[0]
    if (invalid) {
      document.getElementById(invalid)?.focus()
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    try {
      const result = await authenticate(
        mode,
        { email, password, ...(pending && !resend ? { verification_code: code } : {}) },
        controller.signal,
      )
      if (result === 'pending') {
        setCode('')
        setShowPassword(false)
        setPending(true)
        if (resend) setResent(true)
      }
    } catch (error) {
      if (controller.signal.aborted) return
      const status = error instanceof ApiError ? error.status : undefined
      if (status === 400 && pending)
        setErrors({ verification_code: 'Неверный или просроченный код.' })
      else if (status === 409)
        setErrors({ email: 'Эта почта уже зарегистрирована. Войдите в аккаунт.' })
      else if (status === 401) setErrors({ form: 'Неверная почта или пароль.' })
      else if (status === 429) setErrors({ form: 'Слишком много попыток. Попробуйте позже.' })
      else {
        const field = error instanceof ApiError && error.field
        setErrors({
          [field && ['email', 'password', 'verification_code'].includes(field) ? field : 'form']:
            errorMessage(error),
        })
      }
    } finally {
      request.current = null
      setBusy(false)
    }
  }
  return (
    <section className="flow auth">
      <Link to={checkout ? from : routes.catalog} className="back">
        <ChevronLeft size={18} aria-hidden="true" />
        {checkout ? 'К условиям автодоставки' : 'К выбору карты'}
      </Link>
      <h1>{pending ? 'Подтвердите почту' : register ? 'Регистрация' : 'Вход'}</h1>
      <p>
        {pending
          ? 'Введите восемь цифр из письма на ' + email.trim() + '. Код действует 10 минут.'
          : register
            ? 'Укажите почту, на которую получали карты. Так вы увидите прошлые покупки.'
            : checkout
              ? 'После входа вернём вас к оформлению автодоставки.'
              : 'Войдите, чтобы посмотреть свои заказы, коды и подписки.'}
      </p>
      <form onSubmit={submit} noValidate>
        {pending ? (
          <div>
            <label htmlFor="verification_code">Код из письма</label>
            <input
              id="verification_code"
              inputMode="numeric"
              autoFocus
              aria-invalid={!!errors.verification_code}
              aria-describedby={errors.verification_code ? 'error-code' : undefined}
              autoComplete="one-time-code"
              value={code}
              readOnly={busy}
              maxLength={8}
              onChange={(e) => setCode(e.target.value)}
            />
            {errors.verification_code && (
              <p className="field-note" role="alert" id="error-code">
                {errors.verification_code}
              </p>
            )}
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="email">Электронная почта</label>
              <div className="input-icon">
                <input
                  id="email"
                  type="email"
                  placeholder="name@example.com"
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? 'error-email' : undefined}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={busy}
                />
                <Mail aria-hidden="true" />
              </div>
              {errors.email && (
                <p className="field-note" role="alert" id="error-email">
                  {errors.email}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="password">Пароль</label>
              <div className="input-icon">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password || register ? 'password-hint' : undefined}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  maxLength={128}
                  value={password}
                  readOnly={busy}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="icon"
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              {(errors.password || register) && (
                <p
                  id="password-hint"
                  className="field-note"
                  role={errors.password ? 'alert' : undefined}
                >
                  {errors.password || 'От 8 символов, включая букву и цифру.'}
                </p>
              )}
            </div>
          </>
        )}
        {pending && (errors.email || errors.password) && (
          <p role="alert">{errors.email || errors.password}</p>
        )}
        {errors.form && <p role="alert">{errors.form}</p>}
        {pending && resent && <p role="status">Отправили новый код.</p>}
        <div className="stack">
          <button disabled={busy}>
            {busy
              ? 'Отправляем…'
              : pending
                ? 'Подтвердить'
                : register
                  ? 'Зарегистрироваться'
                  : 'Войти'}
          </button>
          {pending ? (
            <>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={(e) => submit(e, true)}
              >
                Отправить код ещё раз
              </button>
              <button
                type="button"
                className="plain"
                disabled={busy}
                onClick={() => {
                  setResent(false)
                  setPending(false)
                  setErrors({})
                  setCode('')
                }}
              >
                Изменить данные
              </button>
            </>
          ) : (
            <Link className="under" to={register ? routes.login : routes.register} state={state}>
              {register ? 'Уже есть аккаунт' : 'Создать аккаунт'}
            </Link>
          )}
        </div>
      </form>
    </section>
  )
}
