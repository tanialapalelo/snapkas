import { useState } from 'react'
import { useMoney } from '../../lib/mask'
import { useChartSize } from '../../ui/useChartSize'

type Line = { name: string; totals: number[] }

type Props = {
  now: Line
  before: Line
  /** What there is to spend this month; 0 draws no line. */
  room: number
  /** Days of this month, the width of the chart. */
  days: number
}

const LEFT = 34
const BOTTOM = 18

/** The month added up, against the month before and the room. */
export function CumulativeChart({ now, before, room, days }: Props) {
  const { money, short } = useMoney()
  const { box, width: W, height: H } = useChartSize()
  const [chosen, setChosen] = useState(0)
  const max = Math.max(1, room, ...now.totals, ...before.totals) * 1.08
  const x = (day: number) => LEFT + ((day - 1) / (days - 1)) * (W - LEFT)
  const y = (amount: number) => (1 - amount / max) * (H - BOTTOM)
  const path = (totals: number[]) =>
    totals
      .slice(0, days)
      .map((t, i) => `${i ? 'L' : 'M'}${x(i + 1)},${y(t)}`)
      .join('')
  const day = chosen || now.totals.length

  const line = (name: string, total: number | undefined) => (total === undefined ? '' : ` · ${name} ${money(total)}`)

  return (
    <div ref={box}>
      <p className="pb-2 text-xs text-muted" aria-live="polite">
        Day {day}
        {line(now.name, now.totals[day - 1])}
        {line(before.name, before.totals[day - 1])}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} height={H} className="block w-full overflow-visible" role="img" aria-label="Spending added up, day by day">
        {[0, 0.5, 1].map((share) => (
          <g key={share}>
            <line x1={LEFT} x2={W} y1={y(max * share)} y2={y(max * share)} stroke="var(--border-hairline)" />
            <text x="0" y={y(max * share) + 4} fontSize="11" fill="var(--text-muted)">
              {share ? short(max * share) : '0'}
            </text>
          </g>
        ))}
        {[1, 8, 15, 22, 29]
          .filter((d) => d <= days)
          .map((d) => (
            <text key={d} x={x(d)} y={H - 2} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
              {d}
            </text>
          ))}
        {room > 0 && <path d={`M${x(1)},${y(room / days)}L${x(days)},${y(room)}`} stroke="var(--accent-text)" strokeWidth="1.5" strokeDasharray="4 4" />}
        <path d={path(before.totals)} fill="none" stroke="var(--chart-neutral)" strokeWidth="2" strokeLinejoin="round" />
        <path d={path(now.totals)} fill="none" stroke="var(--text-primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {now.totals.length > 0 && <circle cx={x(day)} cy={y(now.totals[Math.min(day, now.totals.length) - 1])} r="3.5" fill="var(--text-primary)" />}
        {Array.from({ length: days }, (_, i) => (
          <rect key={i} x={x(i + 1) - (W - LEFT) / days / 2} y="0" width={(W - LEFT) / days} height={H} fill="transparent" onPointerEnter={() => setChosen(i + 1)} onClick={() => setChosen(i + 1)} />
        ))}
      </svg>
    </div>
  )
}
