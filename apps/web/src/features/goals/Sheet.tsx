import { useEffect, useRef, type ReactNode } from 'react'

/** A panel from the bottom, closed by the backdrop or Escape. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    panel.current?.querySelector('input')?.focus()
    return () => before?.focus()
  }, [])

  return (
    <div className="fixed inset-0 z-20 grid items-end justify-items-center bg-black/30" onClick={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-surface px-5 pt-3 pb-7"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.code === 'Escape' && onClose()}
      >
        <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--bg-raised)]" />
        <h2 className="pb-3 text-lg font-medium">{title}</h2>
        {children}
      </div>
    </div>
  )
}
