import { useEffect, useState } from 'react'
import { errorMessage } from '@/api/client'

export const pageSize = 10
type Load<T> = (signal: AbortSignal, offset: number, limit: number) => Promise<T>
interface Result<T> {
  data?: T
  error?: string
}
export function useResource<T>(load: Load<T>) {
  const [offset, setOffset] = useState(0)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<Result<T>>({})
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    load(signal, offset, pageSize).then(
      (data) => {
        if (!signal.aborted) setResult({ data })
      },
      (error) => {
        if (!signal.aborted) setResult({ error: errorMessage(error) })
      },
    )
    return () => controller.abort()
  }, [load, offset, revision])
  function refresh(next = offset) {
    setResult({})
    setOffset(next)
    setRevision((n) => n + 1)
  }
  return { ...result, offset, refresh }
}
