// Quiet, hand-built SVG charts: thin marks, recessive axes, hover tooltips, table fallback.
// Series colors (--series-1/2) are validated for colour-vision deficiencies in light and dark.

import { useMemo, useRef, useState, type ReactNode } from 'react'
import { cx } from './kit'

export interface BarDatum {
  label: string
  /** short axis label, '' hides it */
  tick: string
  values: number[]
}

function niceMax(v: number): number {
  if (v <= 5) return 5
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10
  return step * p
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(600)
  const ro = useMemo(
    () =>
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((e) => {
            const cw = e[0]?.contentRect.width
            if (cw) setW(cw)
          })
        : null,
    [],
  )
  const set = (el: HTMLDivElement | null) => {
    ;(ref as React.MutableRefObject<HTMLDivElement | null>).current = el
    if (el && ro) ro.observe(el)
  }
  return { set, w }
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

function Tooltip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 70), w - 70)
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-[10px] border border-line bg-surface px-3 py-2 text-[12.5px] shadow-md"
      style={{ left, top: y - 8 }}
    >
      {children}
    </div>
  )
}

export function BarChart({
  data,
  series,
  height = 180,
  unit = '',
}: {
  data: BarDatum[]
  series: { label: string; color: string }[]
  height?: number
  unit?: string
}) {
  const { set, w } = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const padL = 30
  const padB = 24
  const padT = 8
  const innerW = Math.max(10, w - padL)
  const innerH = height - padB - padT
  const totals = data.map((d) => d.values.reduce((a, b) => a + b, 0))
  const max = niceMax(Math.max(1, ...totals))
  const slot = innerW / Math.max(1, data.length)
  const bw = Math.max(3, Math.min(28, slot * 0.62))
  const y = (v: number) => padT + innerH - (v / max) * innerH
  const ticks = [0, max / 2, max]
  return (
    <div className="relative" ref={set}>
      <svg width={w} height={height} role="img" aria-label={`Balkendiagramm: ${series.map((s) => s.label).join(', ')}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={w} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : '2 4'} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" className="fill-[var(--faint)] text-[11px] tabular">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx0 = padL + slot * i + slot / 2
          let acc = 0
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onTouchStart={() => setHover(i)}>
              <rect x={padL + slot * i} y={padT} width={slot} height={innerH} fill="transparent" />
              {d.values.map((v, si) => {
                if (v <= 0) return null
                const y0 = y(acc)
                acc += v
                const y1 = y(acc)
                const top = si === d.values.length - 1 || d.values.slice(si + 1).every((x) => x <= 0)
                const h = Math.max(1, y0 - y1 - (si > 0 ? 2 : 0))
                return (
                  <path
                    key={si}
                    d={roundedTop(cx0 - bw / 2, y1, bw, h, top ? Math.min(4, bw / 2, h) : 0)}
                    fill={series[si].color}
                    opacity={hover === null || hover === i ? 1 : 0.45}
                    style={{ transition: 'opacity .2s' }}
                  />
                )
              })}
              {d.tick && (
                <text x={cx0} y={height - 6} textAnchor={i === data.length - 1 ? 'end' : 'middle'} dx={i === data.length - 1 ? bw / 2 : 0} className="fill-[var(--faint)] text-[11px]">
                  {d.tick}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {hover !== null && (
        <Tooltip x={padL + slot * hover + slot / 2} y={y(totals[hover])} w={w}>
          <div className="mb-1 font-medium text-ink">{data[hover].label}</div>
          {series.map((s, si) => (
            <div key={s.label} className="flex items-center gap-2 text-ink-2">
              <span className="h-2 w-2 rounded-[2px]" style={{ background: s.color }} />
              {s.label}: <span className="tabular font-medium text-ink">{data[hover].values[si]}{unit}</span>
            </div>
          ))}
        </Tooltip>
      )}
    </div>
  )
}

function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  if (r <= 0) return `M${x},${y}h${w}v${h}h${-w}z`
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}z`
}

export function LineChart({
  points,
  series,
  height = 200,
}: {
  points: { label: string; tick: string; values: number[] }[]
  series: { label: string; color: string }[]
  height?: number
}) {
  const { set, w } = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const padL = 34
  const padR = 92
  const padB = 24
  const padT = 10
  const innerW = Math.max(10, w - padL - padR)
  const innerH = height - padB - padT
  const max = niceMax(Math.max(1, ...points.flatMap((p) => p.values)))
  const x = (i: number) => padL + (points.length <= 1 ? innerW / 2 : (innerW * i) / (points.length - 1))
  const y = (v: number) => padT + innerH - (v / max) * innerH
  const last = points[points.length - 1]
  // keep end labels apart
  const ends = series.map((s, si) => ({ s, v: last?.values[si] ?? 0, y: y(last?.values[si] ?? 0) }))
  if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 16) {
    const mid = (ends[0].y + ends[1].y) / 2
    const up = ends[0].y <= ends[1].y ? 0 : 1
    ends[up].y = mid - 8
    ends[1 - up].y = mid + 8
  }
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - r.left
    const i = Math.round(((px - padL) / innerW) * (points.length - 1))
    setHover(Math.max(0, Math.min(points.length - 1, i)))
  }
  return (
    <div className="relative" ref={set}>
      <svg width={w} height={height} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={`Verlauf: ${series.map((s) => s.label).join(', ')}`}>
        {[0, max / 2, max].map((t) => (
          <g key={t}>
            <line x1={padL} x2={padL + innerW} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : '2 4'} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" className="fill-[var(--faint)] text-[11px] tabular">
              {Math.round(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          p.tick ? (
            <text key={i} x={x(i)} y={height - 6} textAnchor={i === points.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'} className="fill-[var(--faint)] text-[11px]">
              {p.tick}
            </text>
          ) : null,
        )}
        {series.map((s, si) => (
          <path
            key={s.label}
            d={points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.values[si])}`).join('')}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {ends.map((e) => (
          <text key={e.s.label} x={padL + innerW + 8} y={e.y + 4} className="fill-[var(--ink-2)] text-[12px]">
            <tspan className="tabular font-medium">{e.v}</tspan> {e.s.label}
          </text>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + innerH} stroke="var(--line-strong)" />
            {series.map((s, si) => (
              <circle key={s.label} cx={x(hover)} cy={y(points[hover].values[si])} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      {hover !== null && (
        <Tooltip x={x(hover)} y={padT + 6} w={w}>
          <div className="mb-1 font-medium text-ink">{points[hover].label}</div>
          {series.map((s, si) => (
            <div key={s.label} className="flex items-center gap-2 text-ink-2">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}: <span className="tabular font-medium text-ink">{points[hover].values[si]}</span>
            </div>
          ))}
        </Tooltip>
      )}
    </div>
  )
}

/** horizontal part-to-whole bar for ordered states (sequential single hue) */
export function StackBar({ parts, className }: { parts: { label: string; value: number; color: string }[]; className?: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  const [hover, setHover] = useState<number | null>(null)
  return (
    <div className={className}>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-surface-3">
        {total > 0 &&
          parts.map((p, i) =>
            p.value > 0 ? (
              <div
                key={p.label}
                title={`${p.label}: ${p.value}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                className={cx('h-full transition-opacity', hover !== null && hover !== i && 'opacity-50')}
                style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
              />
            ) : null,
          )}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5 text-muted">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.color }} />
            {p.label} <span className="tabular font-medium text-ink">{p.value}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-3 text-[13px]">
      <summary className="cursor-pointer select-none text-muted hover:text-ink">Als Tabelle anzeigen</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-md border border-line scroll-slim">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-surface-2 text-muted">
            <tr>
              {head.map((h) => (
                <th key={h} className="px-3 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular">
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                {r.map((c, j) => (
                  <td key={j} className="px-3 py-1.5 text-ink-2">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
