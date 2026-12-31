import type { KeyboardEvent } from 'react'
import { useMoney } from '../../lib/mask'
import { useChartSize } from '../../ui/useChartSize'
import type { Bar } from './periods'

export type Series = { spent: boolean; income: boolean }

type Props = {
  bars: Bar[]
  series: Series
  /** The even daily amount; 0 when there is none to draw. */
  room: number
  selected: string
  label: string
  onPick: (key: string) => void
}

const TOP = 18
const BOTTOM = 20

/** A bar with its free end rounded. */
function barPath(x: number, base: number, width: number, height: number, up: boolean) {
  const r = Math.min(4, width / 2, height)
  const end = up ? base - height : base + height
  const inner = up ? end + r : end - r
  return `M${x},${base}V${inner}Q${x},${end} ${x + r},${end}H${x + width - r}Q${x + width},${end} ${x + width},${inner}V${base}Z`
}

export function BarChart({ bars, series, room, selected, label, onPick }: Props) {
  const { money, short } = useMoney()
  const { box, width: W, height: H } = useChartSize()
  const gap = bars.length > 20 ? 3 : 10
  const width = (W - gap * (bars.length - 1)) / bars.length
  const both = series.spent && series.income
  const roomShown = series.spent && !series.income ? room : 0
  const raw = Math.max(1, roomShown, ...bars.map((b) => Math.max(series.income ? b.income : 0, series.spent ? b.spent : 0)))
  // One large day, such as rent, would flatten the rest: cap the scale and label the cut bar.
  const max = roomShown ? Math.min(raw, roomShown * 2.4) : raw
  const span = both ? (H - TOP - BOTTOM) / 2 : H - TOP - BOTTOM
  const base = both ? TOP + span : H - BOTTOM
  const roomY = base - (roomShown / max) * span

  const last = bars.filter((bar) => !bar.future).at(-1)?.key

  function move(event: KeyboardEvent<SVGRectElement>, at: number) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (by === undefined) {
      if (event.key === 'Enter') onPick(bars[at].key)
      return
    }
    const next = bars[at + by]
    if (!next || next.future) return
    onPick(next.key)
    box.current?.querySelector<SVGRectElement>(`[data-bar="${next.key}"]`)?.focus()
  }

  return (
    <div ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} height={H} className="block w-full overflow-visible" role="group" aria-label={label}>
        <line x1="0" x2={W} y1={base} y2={base} stroke="var(--border-hairline)" />
        {bars.map((bar, i) => {
          const x = i * (width + gap)
          const name = `${bar.name}${series.spent ? `, spent ${money(bar.spent)}` : ''}${series.income ? `, income ${money(bar.income)}` : ''}`
          return (
            <g key={bar.key}>
              {bar.key === selected && <rect x={x - gap / 2} y="0" width={width + gap} height={H} rx="6" fill="var(--accent-fill)" />}
              {bar.future && <circle cx={x + width / 2} cy={base} r="1.5" fill="var(--border-input)" />}
              {series.income && bar.income > 0 && <path d={barPath(x, base, width, (bar.income / max) * span, true)} fill="var(--money-in)" />}
              {series.spent && bar.spent > 0 && (
                <path d={barPath(x, base, width, (Math.min(bar.spent, max) / max) * span, !both)} fill="var(--text-primary)" />
              )}
              {!both && series.spent && bar.spent > max && (
                <text x={x} y={base - span - 5} fontSize="12" fill="var(--text-secondary)">
                  {short(bar.spent)} ↑
                </text>
              )}
              {bar.label && (
                <text x={x + width / 2} y={H - 3} textAnchor="middle" fontSize="12" fill="var(--text-muted)">
                  {bar.label}
                </text>
              )}
              <rect
                data-bar={bar.key}
                x={x - gap / 2}
                y="0"
                width={width + gap}
                height={H}
                fill="transparent"
                className={`outline-offset-0 ${bar.future ? '' : 'cursor-pointer'} ${bar.key === selected ? 'outline-none' : ''}`}
                onClick={() => !bar.future && onPick(bar.key)}
                {...(!bar.future && {
                  role: 'button',
                  // One stop for the Tab key; the arrows go from bar to bar.
                  tabIndex: bar.key === (selected || last) ? 0 : -1,
                  'aria-label': name,
                  onKeyDown: (event: KeyboardEvent<SVGRectElement>) => move(event, i),
                })}
              >
                <title>{name}</title>
              </rect>
            </g>
          )
        })}
        {roomShown > 0 && <line x1="0" x2={W} y1={roomY} y2={roomY} stroke="var(--accent-text)" strokeWidth="1.5" strokeDasharray="4 4" />}
      </svg>
    </div>
  )
}
