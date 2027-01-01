// Shared chart styling (Recharts): validated series colours, axis helpers, tooltip.
import type { ReactNode } from 'react'
import { fmtEUR, fmtEURShort, fmtDate } from '../lib/format'
import { useHidden } from './kit'

export const C = {
  deposit: '#b8913f',
  interest: '#4d8fe0',
  gain: '#2fae78',
  third: '#9887ef',
  loss: '#e06363',
  other: '#6f7789',
  line: '#d8c193',
  liquid: '#4d8fe0',
  invested: '#2fae78',
  grid: '#1c2433',
  axis: '#5d6476',
  surface: '#10151f',
}

export const axisProps = {
  tickLine: false,
  axisLine: false,
  tick: { fill: C.axis, fontSize: 11 },
} as const

/** axis label without spaces so Recharts never wraps it onto two lines */
export const eurTick = (v: number) => fmtEURShort(v).replace(/\s/g, '')

export interface TipRow {
  name: string
  value: number
  color?: string
  pct?: boolean
}

/** Tooltip body used by all charts. */
export function TipBox({ title, rows, footer }: { title: ReactNode; rows: TipRow[]; footer?: ReactNode }) {
  const hidden = useHidden()
  return (
    <div className="min-w-[180px] rounded-xl border border-line-strong bg-surface-2/95 px-3 py-2.5 text-xs shadow-xl backdrop-blur">
      <div className="mb-1.5 font-medium text-ink">{title}</div>
      {rows.map((r) => (
        <div key={r.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted">
            {r.color && <span className="inline-block h-2 w-2 rounded-[3px]" style={{ background: r.color }} />}
            {r.name}
          </span>
          <span className="num text-ink">{hidden ? '•••' : r.pct ? `${(r.value * 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })} %` : fmtEUR(r.value)}</span>
        </div>
      ))}
      {footer && <div className="mt-1.5 border-t border-line pt-1.5 text-faint">{footer}</div>}
    </div>
  )
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          {i.dashed ? <span className="inline-block w-3.5 border-t-2 border-dashed" style={{ borderColor: i.color }} /> : <span className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} />}
          {i.label}
        </span>
      ))}
    </div>
  )
}

export const dateLabel = (d: string) => fmtDate(d)
