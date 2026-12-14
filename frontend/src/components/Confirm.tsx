import { useId, useRef } from 'react'
type ConfirmProps = {
  action: string
  title: string
  description: string
  confirmLabel: string
  busy: boolean
  onConfirm: () => void
}
export default function Confirm({
  action,
  title,
  description,
  confirmLabel,
  busy,
  onConfirm,
}: ConfirmProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  return (
    <>
      <button
        className="destructive"
        type="button"
        aria-haspopup="dialog"
        disabled={busy}
        onClick={() => ref.current?.showModal()}
      >
        {busy ? 'Сохраняем…' : action}
      </button>
      <dialog ref={ref} aria-labelledby={id} aria-describedby={id + '-detail'}>
        <h2 id={id}>{title}</h2>
        <p id={id + '-detail'}>{description}</p>
        <div className="actions">
          <button className="secondary" type="button" onClick={() => ref.current?.close()}>
            Назад
          </button>
          <button
            className="danger"
            type="button"
            disabled={busy}
            onClick={() => {
              ref.current?.close()
              onConfirm()
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  )
}
