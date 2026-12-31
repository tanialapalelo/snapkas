export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="ask justify-items-start">
      <p>Could not reach Snapkas. Nothing is lost.</p>
      <button type="button" className="btn btn-small" onClick={onRetry}>
        Try again
      </button>
    </div>
  )
}
