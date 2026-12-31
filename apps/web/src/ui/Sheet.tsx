import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

/** A panel from the bottom, closed by the backdrop or Escape. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    panel.current?.querySelector('input')?.focus()
    return () => before?.focus()
  }, [])

  useEffect(() => {
    const close = (event: KeyboardEvent) => event.code === 'Escape' && onClose()
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-20 grid items-end justify-items-center bg-black/50 lg:items-center" onClick={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-surface p-5 pb-7 lg:rounded-3xl lg:p-7"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-4">
          <h2 className="min-w-0 self-center text-title font-bold break-words">{title}</h2>
          <button type="button" className="iconbtn" aria-label="Close" onClick={onClose}>
            <X aria-hidden size={22} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
