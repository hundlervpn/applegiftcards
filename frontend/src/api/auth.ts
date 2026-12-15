import type { AxiosRequestConfig } from 'axios'
import { useSyncExternalStore } from 'react'
import { client, ApiError } from './client'

type Tokens = { access_token: string; refresh_token: string }
type Session = Tokens & { email: string }
type Credentials = { email: string; password: string; verification_code?: string }
const storageKey = 'awe.session'
function read(): Session | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (s && [s.email, s.access_token, s.refresh_token].every((v) => typeof v === 'string' && v))
      return s
  } catch {
    return null
  }
  return null
}
let current = read()
let generation = 0
let refreshing: Promise<void> | undefined
const listeners = new Set<() => void>()
function listen(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export function useEmail() {
  return useSyncExternalStore(listen, () => current?.email ?? null)
}
function save(data: Session | null) {
  current = data
  try {
    sessionStorage.removeItem(storageKey)
    if (data) sessionStorage.setItem(storageKey, JSON.stringify(data))
  } catch {
    return
  } finally {
    listeners.forEach((fn) => fn())
  }
}
export function logout() {
  generation++
  refreshing = undefined
  save(null)
}
export async function authenticate(
  mode: 'register' | 'login',
  input: Credentials,
  signal?: AbortSignal,
) {
  const epoch = generation
  const email = input.email.trim().toLowerCase()
  const result = await client.post<Tokens>('/api/v1/auth/' + mode, { ...input, email }, { signal })
  if (result.status === 202) return 'pending'
  if (epoch !== generation || signal?.aborted) throw expired()
  if (!result.data.access_token || !result.data.refresh_token)
    throw new ApiError('Не удалось войти.', 'http')
  generation++
  refreshing = undefined
  save({ email, access_token: result.data.access_token, refresh_token: result.data.refresh_token })
  return 'authorized'
}
const expired = () => new ApiError('Сессия истекла. Войдите снова.', 'http', 401)
async function refresh(session: Session, epoch: number) {
  try {
    const { data } = await client.post<Tokens>('/api/v1/auth/refresh', {
      refresh_token: session.refresh_token,
    })
    if (epoch !== generation) throw expired()
    if (!data.access_token || !data.refresh_token) {
      logout()
      throw expired()
    }
    save({
      email: session.email,
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    })
  } catch (error) {
    if (
      epoch === generation &&
      error instanceof ApiError &&
      [401, 403, 422].includes(error.status ?? 0)
    )
      logout()
    throw error
  } finally {
    if (epoch === generation) refreshing = undefined
  }
}
export async function authorized<T>(config: AxiosRequestConfig) {
  const epoch = generation
  for (let attempt = 0; attempt < 2; attempt++) {
    const session = current
    if (!session || epoch !== generation) throw expired()
    try {
      const result = await client.request<T>({
        ...config,
        headers: { ...config.headers, Authorization: 'Bearer ' + session.access_token },
      })
      if (epoch !== generation) throw expired()
      return result
    } catch (error) {
      if (epoch !== generation || !(error instanceof ApiError) || error.status !== 401) throw error
      if (attempt) {
        logout()
        throw expired()
      }
      if (session === current) await (refreshing ??= refresh(session, epoch))
    }
  }
  throw expired()
}

export async function deactivate() {
  const response = await authorized<void>({ method: 'DELETE', url: '/api/v1/me' })
  if (response.status !== 204) throw new ApiError('Сервер не подтвердил деактивацию.', 'http')
  logout()
}
