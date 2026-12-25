import { Eye, EyeOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMoney } from '../lib/mask'

export function EyeButton() {
  const { hidden, toggle } = useMoney()
  const Icon = hidden ? EyeOff : Eye
  return (
    <button type="button" className="iconbtn" aria-label={hidden ? 'Show amounts' : 'Hide amounts'} onClick={toggle}>
      <Icon aria-hidden size={18} strokeWidth={1.5} />
    </button>
  )
}

export function Header({ title, before, children }: { title: ReactNode; before?: ReactNode; children?: ReactNode }) {
  return (
    <header className="hd">
      {before}
      <h1>{title}</h1>
      {children}
    </header>
  )
}
