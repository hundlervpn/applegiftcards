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
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resent, setResent] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const from = typeof state?.from === 'string' ? state.from : ''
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
    if (Object.keys(fields).length) return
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
      else
        setErrors({ [(error instanceof ApiError && error.field) || 'form']: errorMessage(error) })
    } finally {
      request.current = null
      setBusy(false)
    }
  }
  return (
    <section className="auth">
      <h1>{pending ? 'Подтвердите почту' : register ? 'Регистрация' : 'Вход'}</h1>
      <p>
        {pending
          ? 'Введите восемь цифр из письма на ' + email + '. Код действует 10 минут.'
          : register
            ? 'Укажите почту, на которую получали карты. Так вы увидите прошлые покупки.'
            : 'Войдите, чтобы посмотреть коды, заказы и подписки.'}
      </p>
      <form onSubmit={submit} noValidate>
        {!pending && (
          <>
            <label>
              Электронная почта
              <input
                type="email"
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? 'error-email' : undefined}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={pending || busy}
              />
            </label>
            {errors.email && (
              <p role="alert" id="error-email">
                {errors.email}
              </p>
            )}
            <label>
              Пароль
              <input
                type="password"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? 'error-password' : undefined}
                autoComplete={register ? 'new-password' : 'current-password'}
                maxLength={128}
                value={password}
                readOnly={busy || pending}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {errors.password && (
              <p role="alert" id="error-password">
                {errors.password}
              </p>
            )}
            {register && !errors.password && <small>От 8 символов, включая букву и цифру.</small>}
          </>
        )}
        {pending && (
          <>
            <label>
              Код из письма
              <input
                inputMode="numeric"
                aria-invalid={!!errors.verification_code}
                aria-describedby={errors.verification_code ? 'error-verification_code' : undefined}
                autoComplete="one-time-code"
                value={code}
                maxLength={8}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            {errors.verification_code && (
              <p role="alert" id="error-verification_code">
                {errors.verification_code}
              </p>
            )}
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
              className="secondary"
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
        )}
        {pending && (errors.email || errors.password) && (
          <p role="alert">{errors.email || errors.password}</p>
        )}
        {errors.form && <p role="alert">{errors.form}</p>}
        {pending && resent && <p role="status">Отправили новый код.</p>}
        <button disabled={busy}>
          {busy
            ? 'Отправляем…'
            : pending
              ? 'Подтвердить'
              : register
                ? 'Зарегистрироваться'
                : 'Войти'}
        </button>
        <Link className="under" to={register ? routes.login : routes.register} state={state}>
          {register ? 'Уже есть аккаунт' : 'Создать аккаунт'}
        </Link>
      </form>
    </section>
  )
}
