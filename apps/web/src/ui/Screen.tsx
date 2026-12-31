import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMoney } from '../lib/mask'

export function EyeButton() {
  const { hidden, toggle } = useMoney()
  const Icon = hidden ? EyeOff : Eye
  return (
    <button type="button" className="iconbtn iconbtn-dark eye" aria-label={hidden ? 'Show amounts' : 'Hide amounts'} onClick={toggle}>
      <Icon aria-hidden size={20} />
    </button>
  )
}

type Props = {
  title: ReactNode
  before?: ReactNode
  children?: ReactNode
  /** A second line in the same field, such as the month shown. */
  below?: ReactNode
}

export function Header({ title, before, children, below }: Props) {
  return (
    <header className="hd">
      {before}
      <h1>{title}</h1>
      {below && <div className="hd-below">{below}</div>}
      {children}
    </header>
  )
}

type StepperProps = {
  title: string
  /** What one step is, "month". */
  unit: string
  /** Whether there is a later one to go to. */
  later: boolean
  onStep: (by: -1 | 1) => void
}

/** The time a screen is about, and the way to the one before and after. */
export function Stepper({ title, unit, later, onStep }: StepperProps) {
  return (
    <div className="flex items-center justify-between gap-1">
      <button type="button" className="iconbtn" aria-label={`Previous ${unit}`} onClick={() => onStep(-1)}>
        <ChevronLeft aria-hidden size={22} />
      </button>
      <p aria-live="polite" className="min-w-40 text-center text-row font-semibold">
        {title}
      </p>
      <button type="button" className="iconbtn" aria-label={`Next ${unit}`} disabled={!later} onClick={() => onStep(1)}>
        <ChevronRight aria-hidden size={22} />
      </button>
    </div>
  )
}
