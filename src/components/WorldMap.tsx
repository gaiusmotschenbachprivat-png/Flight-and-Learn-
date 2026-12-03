// Equirectangular world map with great-circle routes (split at the antimeridian).
import type { Airport } from '../types'
import { interpolateGreatCircle } from '../lib/geo'

export interface MapRoute {
  id: string
  from: Airport
  to: Airport
  highlight?: boolean
}

function routeSegments(a: Airport, b: Airport, W: number, H: number) {
  const segs: string[][] = [[]]
  let prevLon: number | null = null
  const n = 96
  for (let i = 0; i <= n; i++) {
    const p = interpolateGreatCircle(a, b, i / n)
    if (prevLon !== null && Math.abs(p.lon - prevLon) > 180) segs.push([])
    prevLon = p.lon
    segs[segs.length - 1].push(`${(((p.lon + 180) / 360) * W).toFixed(1)},${(((90 - p.lat) / 180) * H).toFixed(1)}`)
  }
  return segs.filter((s) => s.length > 1)
}

export function WorldMap({ routes, className, onSelect, fit = 'meet' }: { routes: MapRoute[]; className?: string; onSelect?: (id: string) => void; fit?: 'meet' | 'slice' }) {
  const W = 1000
  const H = 500
  const airports = new Map<string, Airport>()
  routes.forEach((r) => {
    airports.set(r.from.iata, r.from)
    airports.set(r.to.iata, r.to)
  })
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={`xMidYMid ${fit}`} className={className} role="img" aria-label="Weltkarte der Flugrouten">
      <defs>
        <linearGradient id="wm-route" x1="0" x2="1">
          <stop offset="0" stopColor="#5ea8ff" />
          <stop offset="1" stopColor="#bcdcff" />
        </linearGradient>
      </defs>
      <image href={`${import.meta.env.BASE_URL}textures/earth-day.jpg`} x="0" y="0" width={W} height={H} preserveAspectRatio="none" opacity="0.55" />
      <rect width={W} height={H} fill="#050a16" opacity="0.45" />
      {[...Array(11)].map((_, i) => (
        <line key={`v${i}`} x1={(i * W) / 12 + W / 12} x2={(i * W) / 12 + W / 12} y1="0" y2={H} stroke="rgba(148,178,255,0.06)" />
      ))}
      {[...Array(5)].map((_, i) => (
        <line key={`h${i}`} y1={(i * H) / 6 + H / 6} y2={(i * H) / 6 + H / 6} x1="0" x2={W} stroke="rgba(148,178,255,0.06)" />
      ))}
      {routes.map((r) =>
        routeSegments(r.from, r.to, W, H).map((seg, i) => (
          <polyline
            key={`${r.id}-${i}`}
            points={seg.join(' ')}
            fill="none"
            stroke={r.highlight ? 'url(#wm-route)' : 'rgba(94,168,255,0.55)'}
            strokeWidth={r.highlight ? 2.6 : 1.4}
            strokeLinecap="round"
            className={onSelect ? 'cursor-pointer' : undefined}
            onClick={() => onSelect?.(r.id)}
          />
        )),
      )}
      {[...airports.values()].map((a) => {
        const x = ((a.lon + 180) / 360) * W
        const y = ((90 - a.lat) / 180) * H
        return (
          <g key={a.iata}>
            <circle cx={x} cy={y} r="6" fill="rgba(94,168,255,0.2)" />
            <circle cx={x} cy={y} r="2.6" fill="#fff" />
            <text x={x + 6} y={y - 6} fontSize="11" fontWeight="600" fill="#e6eefc" fontFamily="JetBrains Mono Variable, monospace" style={{ paintOrder: 'stroke', stroke: '#050a16', strokeWidth: 3 }}>
              {a.iata}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
