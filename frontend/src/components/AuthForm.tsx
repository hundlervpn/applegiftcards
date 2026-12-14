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
        if (resend) setErrors({ form: 'Отправили новый код.' })
      }
    } catch (error) {
      if (controller.signal.aborted) return
      const status = error instanceof ApiError ? error.status : undefined
      if (status === 400) setErrors({ verification_code: 'Неверный или просроченный код.' })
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
    <>
      <h1>{register ? 'Регистрация' : 'Вход'}</h1>
      <form onSubmit={submit} noValidate>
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
                setPending(false)
                setErrors({})
                setCode('')
              }}
            >
              Изменить данные
            </button>
          </>
        )}
        {errors.form && <p role="alert">{errors.form}</p>}
        <button disabled={busy}>
          {pending ? 'Подтвердить' : register ? 'Зарегистрироваться' : 'Войти'}
        </button>
        <Link to={register ? routes.login : routes.register} state={state}>
          {register ? 'Уже есть аккаунт' : 'Создать аккаунт'}
        </Link>
      </form>
    </>
  )
}
