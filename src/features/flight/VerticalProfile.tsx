// Vertical situation display: altitude over distance from the engine's profile, with automatic
// close-ups for departure and the final approach (glide path, runway, touchdown zone).
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FlightSimulationEngine, FlightSnapshot } from '../../sim/FlightSimulationEngine'
import { FT } from '../../lib/geo'
import { Segmented } from '../../components/ui'
import { fmtAlt, nf0 } from './format'

type View = 'auto' | 'full' | 'departure' | 'approach'

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(320)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export function autoView(snap: FlightSnapshot): Exclude<View, 'auto'> {
  const p = snap.phase
  if (p === 'PUSHBACK' || p === 'TAXI_OUT' || p === 'TAKEOFF_ROLL' || p === 'LIFTOFF' || (p === 'CLIMB' && snap.aglFt < 4500)) return 'departure'
  if (p === 'APPROACH' || p === 'LANDING' || p === 'TAXI_IN' || p === 'ARRIVED' || (p === 'DESCENT' && snap.aglFt < 3600)) return 'approach'
  return 'full'
}

export function VerticalProfile({
  engine,
  snap,
  height = 150,
  forceView,
  showTabs = true,
  readout = true,
}: {
  engine: FlightSimulationEngine
  snap: FlightSnapshot
  height?: number
  forceView?: Exclude<View, 'auto'>
  showTabs?: boolean
  readout?: boolean
}) {
  const [view, setView] = useState<View>('auto')
  const [ref, width] = useWidth<HTMLDivElement>()
  const m = engine.route.markers
  const prof = engine.profile
  const depElev = engine.plan.origin.elevationFt
  const arrElev = engine.plan.destination.elevationFt
  const v = forceView ?? (view === 'auto' ? autoView(snap) : view)

  const domain = useMemo(() => {
    if (v === 'departure') return { x0: Math.max(0, m.depThreshold - 1500), x1: m.depThreshold + 26_000, y0: depElev - 150, y1: depElev + 5200 }
    if (v === 'approach') return { x0: prof.touchdownS - 21_000, x1: Math.min(m.total, m.arrRunwayEnd + 2500), y0: arrElev - 150, y1: arrElev + 3600 }
    const maxAlt = Math.max(...prof.frames.map((f) => f.alt))
    return { x0: 0, x1: m.total, y0: Math.min(depElev, arrElev, 0), y1: maxAlt * 1.14 + 500 }
  }, [v, m, prof, depElev, arrElev])

  const padL = 44
  const padR = 10
  const padT = 10
  const padB = 20
  const W = width
  const H = height
  const sx = (s: number) => padL + ((s - domain.x0) / (domain.x1 - domain.x0)) * (W - padL - padR)
  const sy = (a: number) => H - padB - ((a - domain.y0) / (domain.y1 - domain.y0)) * (H - padT - padB)

  const path = useMemo(() => {
    const pts: string[] = []
    const frames = prof.frames
    const step = Math.max(1, Math.floor(frames.length / 500))
    for (let i = 0; i < frames.length; i += step) {
      const f = frames[i]
      if (f.s < domain.x0 - 5000 || f.s > domain.x1 + 5000) continue
      pts.push(`${sx(f.s).toFixed(1)},${sy(f.alt).toFixed(1)}`)
    }
    const last = frames[frames.length - 1]
    pts.push(`${sx(last.s).toFixed(1)},${sy(last.alt).toFixed(1)}`)
    return pts.join(' ')
  }, [prof, domain, W, H])

  const x = sx(snap.s)
  const y = sy(snap.altFt)
  // visual flight-path angle in screen space
  const ang = (() => {
    const dsPx = ((snap.gsKts * 0.5144) / (domain.x1 - domain.x0)) * (W - padL - padR)
    const dyPx = ((snap.vsFpm / 196.85) / FT / (domain.y1 - domain.y0)) * (H - padT - padB)
    return snap.gsKts > 1 ? (-Math.atan2(dyPx, dsPx) * 180) / Math.PI : 0
  })()

  const yTicks = (() => {
    const span = domain.y1 - domain.y0
    const step = span > 30000 ? 10000 : span > 12000 ? 5000 : span > 4000 ? 1000 : 500
    const out: number[] = []
    for (let a = Math.max(0, Math.ceil(domain.y0 / step) * step); a <= domain.y1; a += step) out.push(a)
    return out
  })()

  const clipId = `vsd-${v}`
  return (
    <div>
      {showTabs && !forceView && (
        <div className="mb-2 flex flex-col gap-2">
          <div className="eyebrow">Vertikalprofil</div>
          <Segmented<View>
            value={view}
            onChange={setView}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'full', label: 'Gesamt' },
              { value: 'departure', label: 'Start' },
              { value: 'approach', label: 'Anflug' },
            ]}
            className="w-full !p-0.5 [&_button]:!px-2 [&_button]:!py-1 [&_button]:!text-[11px]"
          />
        </div>
      )}
      <div ref={ref} className="w-full">
        <svg width={W} height={H} className="block overflow-visible">
          <defs>
            <linearGradient id="vsd-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#5ea8ff" stopOpacity="0.35" />
              <stop offset="1" stopColor="#5ea8ff" stopOpacity="0" />
            </linearGradient>
            <clipPath id={clipId}>
              <rect x={padL} y={0} width={W - padL - padR} height={H - padB + 1} />
            </clipPath>
            <clipPath id={`${clipId}-flown`}>
              <rect x={padL} y={0} width={Math.max(0, x - padL)} height={H} />
            </clipPath>
          </defs>
          {yTicks.map((a) => (
            <g key={a}>
              <line x1={padL} x2={W - padR} y1={sy(a)} y2={sy(a)} stroke="rgba(148,178,255,0.08)" />
              <text x={padL - 6} y={sy(a)} textAnchor="end" dominantBaseline="middle" fontSize="9.5" fill="#66738e" fontFamily="JetBrains Mono Variable, monospace">
                {a >= 18000 ? `FL${a / 100}` : a === 0 ? '0' : a % 1000 === 0 ? `${a / 1000}k` : `${(a / 1000).toFixed(1).replace('.', ',')}k`}
              </text>
            </g>
          ))}
          {/* ground */}
          <rect x={padL} y={H - padB} width={W - padL - padR} height={1} fill="rgba(148,178,255,0.25)" />
          <g clipPath={`url(#${clipId})`}>
            {v === 'approach' && (
              <>
                {/* runway */}
                <rect x={sx(m.arrThreshold)} y={sy(arrElev) - 2} width={Math.max(3, sx(m.arrRunwayEnd + 600) - sx(m.arrThreshold))} height={4} fill="#d8e0ec" rx={1} />
                {/* 3° glide slope to the aiming point */}
                <line x1={sx(m.arrThreshold + 300 - (3000 * FT) / Math.tan((3 * Math.PI) / 180))} y1={sy(arrElev + 3000)} x2={sx(m.arrThreshold + 300)} y2={sy(arrElev)} stroke="#ff9bf0" strokeDasharray="4 4" strokeOpacity="0.75" />
                <text x={sx(m.arrThreshold)} y={sy(arrElev) + 13} fontSize="9.5" fill="#9aa8c2" textAnchor="middle">
                  RWY {engine.route.arrRunway.ident}
                </text>
                <line x1={sx(prof.touchdownS)} x2={sx(prof.touchdownS)} y1={sy(arrElev) - 9} y2={sy(arrElev) + 3} stroke="#3fd08f" strokeWidth="1.5" />
              </>
            )}
            {v === 'departure' && (
              <>
                <rect x={sx(m.depThreshold)} y={sy(depElev) - 2} width={Math.max(3, sx(m.depRunwayEnd) - sx(m.depThreshold))} height={4} fill="#d8e0ec" rx={1} />
                <text x={sx(m.depThreshold)} y={sy(depElev) + 13} fontSize="9.5" fill="#9aa8c2">
                  RWY {engine.route.depRunway.ident}
                </text>
              </>
            )}
            <polyline points={`${path} ${sx(domain.x1 + 1e7)},${H - padB} ${sx(domain.x0 - 1e7)},${H - padB}`} fill="url(#vsd-fill)" opacity="0.5" />
            <polyline points={path} fill="none" stroke="rgba(200,220,255,0.35)" strokeWidth="1.5" strokeDasharray="3 3" />
            <polyline points={path} fill="none" stroke="#5ea8ff" strokeWidth="2.2" clipPath={`url(#${clipId}-flown)`} />
            {v === 'full' && (
              <>
                <Marker x={sx(prof.topOfClimbS)} y={sy(prof.cruiseAltFt)} label="T/C" />
                <Marker x={sx(prof.topOfDescentS)} y={sy(prof.finalCruiseAltFt)} label="T/D" />
              </>
            )}
          </g>
          {/* aircraft symbol */}
          <g transform={`translate(${Math.min(W - padR, Math.max(padL, x))},${y}) rotate(${Math.max(-35, Math.min(35, ang))})`}>
            <circle r="9" fill="rgba(94,168,255,0.18)" />
            <path d="M8 0 L-6 -5 L-3 0 L-6 5 Z" fill="#fff" stroke="#5ea8ff" strokeWidth="1" />
          </g>
          {readout && <text x={W - padR} y={padT + 2} textAnchor="end" fontSize="10" fill="#c9d6ee" fontFamily="JetBrains Mono Variable, monospace">
            {fmtAlt(snap.altFt)} · {nf0.format(snap.gsKts)} kt
          </text>}
          {v !== 'full' && (
            <text x={padL + 4} y={padT + 2} fontSize="10" fill="#9aa8c2" fontFamily="JetBrains Mono Variable, monospace">
              AGL {nf0.format(snap.aglFt)} ft
            </text>
          )}
        </svg>
      </div>
    </div>
  )
}

function Marker({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <line x1={x} x2={x} y1={y - 12} y2={y + 4} stroke="#9aa8c2" strokeOpacity="0.6" />
      <text x={x} y={y - 15} textAnchor="middle" fontSize="9" fill="#9aa8c2" fontFamily="JetBrains Mono Variable, monospace">
        {label}
      </text>
    </g>
  )
}
