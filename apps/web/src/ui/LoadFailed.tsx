export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="p-4">
      <p className="text-error">Could not reach Snapkas.</p>
      <button type="button" className="underline" onClick={onRetry}>
        Try again
      </button>
    </div>
  )
}
