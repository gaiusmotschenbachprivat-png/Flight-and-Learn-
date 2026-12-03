// Live FlightDashboard – every value is read from the FlightSimulationEngine snapshot.
import type { FlightSnapshot, FlightSimulationEngine } from '../../sim/FlightSimulationEngine'
import { formatLatLon } from '../../lib/geo'
import { formatClock, formatLocalTime, formatUtc } from '../../lib/time'
import { PHASES } from '../../sim/phases'
import { Badge, ProgressBar, Stat, cx } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { fmtAlt, fmtHdg, fmtKm, ktToKmh, nf0 } from './format'

export function FlightHeader({ engine, snap }: { engine: FlightSimulationEngine; snap: FlightSnapshot }) {
  const { plan, spec } = engine
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge tone="accent">{plan.flightNumber}</Badge>
          <span className="truncate text-[12px] text-fg-muted">{spec.name}</span>
        </div>
        <PhaseBadge snap={snap} />
      </div>
      <div className="mt-3 flex items-end justify-between">
        <div>
          <div className="font-mono text-[26px] font-semibold leading-none">{plan.origin.iata}</div>
          <div className="mt-1 max-w-[110px] truncate text-[11px] text-fg-dim">{plan.origin.city}</div>
        </div>
        <div className="mb-1 text-center font-mono text-[22px] font-semibold tabular text-accent">{(snap.progress * 100).toFixed(1)}%</div>
        <div className="text-right">
          <div className="font-mono text-[26px] font-semibold leading-none">{plan.destination.iata}</div>
          <div className="ml-auto mt-1 max-w-[110px] truncate text-[11px] text-fg-dim">{plan.destination.city}</div>
        </div>
      </div>
      <div className="relative mt-3">
        <ProgressBar value={snap.progress} className="h-2" />
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-150" style={{ left: `${snap.progress * 100}%` }}>
          <Icon name="plane" size={16} className="rotate-90 text-white drop-shadow-[0_0_6px_rgba(94,168,255,1)]" />
        </div>
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-fg-dim">
        <span>{fmtKm(snap.distFlownM)} km</span>
        <span>{fmtKm(snap.distRemainingM)} km</span>
      </div>
    </div>
  )
}

export function PhaseBadge({ snap }: { snap: FlightSnapshot }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
      <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-accent" />
      {snap.phaseLabel}
    </span>
  )
}

export function FlightDashboard({ engine, snap }: { engine: FlightSimulationEngine; snap: FlightSnapshot }) {
  const { plan } = engine
  const dest = plan.destination
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between">
        <div className="eyebrow">Live Flight Data</div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className={cx('flex items-center gap-1', snap.seatbelt ? 'text-warn' : 'text-fg-dim')} title="Anschnallzeichen">
            <Icon name="belt" size={14} /> {snap.seatbelt ? 'AN' : 'AUS'}
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-3">
        <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
          <Stat label="Höhe" value={fmtAlt(snap.altFt)} sub={`${nf0.format(snap.altFt * 0.3048)} m MSL`} accent />
          <Stat label="Speed (GS)" value={nf0.format(snap.gsKts)} unit="kt" sub={`${nf0.format(ktToKmh(snap.gsKts))} km/h`} />
          <Stat
            label="Vertikal"
            value={
              <span className={snap.vsFpm > 150 ? 'text-ok' : snap.vsFpm < -150 ? 'text-warn' : ''}>
                {snap.vsFpm > 50 ? '▲' : snap.vsFpm < -50 ? '▼' : '■'} {nf0.format(Math.abs(Math.round(snap.vsFpm / 10) * 10))}
              </span>
            }
            unit="ft/min"
          />
          <Stat label="Kurs" value={`${fmtHdg(snap.headingDeg)}°`} sub={snap.bankDeg > 2 ? `Rechtskurve ${Math.round(snap.bankDeg)}°` : snap.bankDeg < -2 ? `Linkskurve ${Math.round(-snap.bankDeg)}°` : 'Geradeausflug'} />
        </div>
        <Compass heading={snap.headingDeg} />
      </div>

      <div className="hairline my-3.5" />
      <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
        <Stat label="Zurückgelegt" value={fmtKm(snap.distFlownM)} unit="km" size="sm" />
        <Stat label="Verbleibend" value={fmtKm(snap.distRemainingM)} unit="km" size="sm" />
        <Stat label="Verstrichen" value={formatClock(snap.elapsed)} size="sm" />
        <Stat label="Restflugzeit" value={formatClock(snap.remaining)} size="sm" />
        <Stat label={`ETA ${dest.iata} (lokal)`} value={formatLocalTime(snap.etaUtc, dest.timezone)} size="sm" sub={formatUtc(snap.etaUtc)} />
        <Stat label="Sim-Zeit (UTC)" value={formatLocalTime(snap.utc, 'UTC', true)} size="sm" sub={`${plan.origin.iata} ${formatLocalTime(snap.utc, plan.origin.timezone)} · ${dest.iata} ${formatLocalTime(snap.utc, dest.timezone)}`} />
      </div>

      <div className="hairline my-3.5" />
      <div>
        <div className="eyebrow">Position</div>
        <div className="mt-1 font-mono text-[13px] text-fg tabular">{formatLatLon(snap.position)}</div>
        <div className="mt-0.5 font-mono text-[10.5px] text-fg-dim">
          {snap.position.lat.toFixed(4)}°, {snap.position.lon.toFixed(4)}° · AGL {nf0.format(snap.aglFt)} ft
        </div>
      </div>
      <p className="mt-3 text-[11.5px] leading-relaxed text-fg-dim">{PHASES[snap.phase].description}</p>
    </div>
  )
}

function Compass({ heading }: { heading: number }) {
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10)
  return (
    <svg viewBox="-50 -50 100 100" className="h-[92px] w-[92px]" aria-label={`Kurs ${Math.round(heading)} Grad`}>
      <circle r="47" fill="rgba(0,0,0,0.35)" stroke="rgba(148,178,255,0.2)" />
      <g transform={`rotate(${-heading})`}>
        {ticks.map((t) => (
          <line key={t} x1="0" y1={-44} x2="0" y2={t % 30 === 0 ? -37 : -40} stroke={t === 0 ? '#ff6b6b' : 'rgba(200,215,240,0.55)'} strokeWidth={t % 30 === 0 ? 1.4 : 0.8} transform={`rotate(${t})`} />
        ))}
        {[
          ['N', 0],
          ['O', 90],
          ['S', 180],
          ['W', 270],
        ].map(([l, a]) => (
          <text key={l} x="0" y="-27" textAnchor="middle" dominantBaseline="middle" fontSize="9" fontWeight="700" fill={l === 'N' ? '#ff8a8a' : '#c9d6ee'} transform={`rotate(${a})`}>
            {l}
          </text>
        ))}
      </g>
      <path d="M0 -16 L4 6 L0 3 L-4 6 Z" fill="#5ea8ff" />
      <line x1="0" y1="-47" x2="0" y2="-40" stroke="#5ea8ff" strokeWidth="2" />
    </svg>
  )
}
