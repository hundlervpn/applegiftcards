export function apiOrigin(value = '/') {
  if (value === '/') return value
  const url = new URL(value)
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('VITE_API_URL должен содержать только адрес сервера')
  return url.origin
}
export const apiUrl = apiOrigin(import.meta.env.VITE_API_URL?.trim() || '/')
