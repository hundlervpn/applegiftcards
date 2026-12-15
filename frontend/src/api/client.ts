import axios from 'axios'
import { apiUrl } from '@/config/env'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly kind: 'http' | 'validation' | 'timeout' | 'network' | 'cancelled',
    readonly status?: number,
    readonly field?: string,
  ) {
    super(message)
  }
}
function normalize(error: unknown): ApiError {
  if (axios.isCancel(error)) return new ApiError('Запрос отменён', 'cancelled')
  if (axios.isAxiosError(error)) {
    const status = error.response?.status
    if (status === 422) {
      const detail = error.response?.data?.detail
      const field = Array.isArray(detail) ? detail[0]?.loc?.at(-1) : undefined
      return new ApiError(
        'Проверьте введённые данные.',
        'validation',
        422,
        typeof field === 'string' ? field : undefined,
      )
    }
    if (status)
      return new ApiError(
        (
          {
            400: 'Проверьте параметры запроса.',
            401: 'Войдите в аккаунт.',
            403: 'Нет доступа к этой операции.',
            404: 'Запись не найдена.',
            409: 'Данные изменились. Обновите страницу.',
            429: 'Слишком много попыток. Попробуйте позже.',
          } as Record<number, string>
        )[status] ?? 'Сервис временно недоступен. Повторите позже.',
        'http',
        status,
      )
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
      return new ApiError('Сервер не ответил вовремя. Повторите запрос.', 'timeout')
  }
  return new ApiError('Нет связи с сервером. Проверьте подключение.', 'network')
}
export const client = axios.create({ baseURL: apiUrl, timeout: 10000 })
client.interceptors.response.use(undefined, (error: unknown) => Promise.reject(normalize(error)))
export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Не удалось выполнить запрос.'
