import Gift from './Gift'

export default function CardSummary({ nominal }: { nominal?: number }) {
  return (
    <div className="card-summary">
      <Gift />
      <div>
        <strong>Apple Gift Card</strong>
        <p>{nominal && <>${nominal} · </>}США</p>
      </div>
    </div>
  )
}
