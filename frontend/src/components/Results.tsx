import { pageSize } from '@/hooks/useResource'

export function Loading({ error, retry }: { error?: string; retry: () => void }) {
  if (!error) return <p role="status">Загрузка…</p>
  return (
    <>
      <p role="alert">{error}</p>
      <button type="button" onClick={() => retry()}>
        Повторить
      </button>
    </>
  )
}
export function Pagination({
  total,
  offset,
  change,
  label,
}: {
  total: number
  offset: number
  change: (offset: number) => void
  label: string
}) {
  if (total <= pageSize && !offset) return null
  return (
    <nav className="actions" aria-label={label}>
      <button
        type="button"
        className="secondary"
        disabled={!offset}
        onClick={() => change(Math.max(0, offset - pageSize))}
      >
        Назад
      </button>
      <span>
        Страница {1 + offset / pageSize} из {Math.max(1, Math.ceil(total / pageSize))}
      </span>
      <button
        type="button"
        className="secondary"
        disabled={offset + pageSize >= total}
        onClick={() => change(offset + pageSize)}
      >
        Далее
      </button>
    </nav>
  )
}
