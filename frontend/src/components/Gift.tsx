export default function Gift({ nominal }: { nominal?: number | null }) {
  return (
    <div className="art" aria-hidden="true">
      <div className="pacific">
        <div>
          <strong>Apple Gift Card</strong>
          <span>US</span>
        </div>
        <div>
          <strong>{nominal ? '$' + nominal : '—'}</strong>
          <span>A W E</span>
        </div>
      </div>
    </div>
  )
}
