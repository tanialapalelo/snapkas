import { monthShort } from '../../lib/dates'
import { useMoney } from '../../lib/mask'
import { useChartSize } from '../../ui/useChartSize'

const TOP = 18
const BOTTOM = 20

/** The last six months put in, against what each month needs. */
export function SavedChart({ bars, needed }: { bars: { month: string; amount: number }[]; needed: number | null }) {
  const { short, money } = useMoney()
  const { box, width: W, height: H } = useChartSize()
  const max = Math.max(1, needed ?? 0, ...bars.map((b) => b.amount))
  const slot = W / bars.length
  const base = H - BOTTOM
  const y = (amount: number) => base - (amount / max) * (base - TOP)

  return (
    <div ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} height={H} className="block w-full" role="img" aria-label="Saved each month">
        {bars.map((bar, i) => (
          <g key={bar.month}>
            <rect
              x={i * slot + slot * 0.2}
              y={y(bar.amount)}
              width={slot * 0.6}
              height={base - y(bar.amount) || 1}
              rx="3"
              fill={needed && bar.amount < needed ? 'var(--chart-neutral)' : 'var(--text-primary)'}
            >
              <title>
                {monthShort(bar.month)} {money(bar.amount)}
              </title>
            </rect>
            <text x={i * slot + slot / 2} y={y(bar.amount) - 4} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
              {bar.amount > 0 ? short(bar.amount) : ''}
            </text>
            <text x={i * slot + slot / 2} y={H - 4} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
              {monthShort(bar.month)}
            </text>
          </g>
        ))}
        {needed !== null && <line x1="0" x2={W} y1={y(needed)} y2={y(needed)} stroke="var(--accent-text)" strokeDasharray="4 4" />}
      </svg>
    </div>
  )
}
