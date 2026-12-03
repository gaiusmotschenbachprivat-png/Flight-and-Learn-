// LandingSequence: approach / touchdown / rollout / taxi-in visualisation with radio-altimeter
// callouts, and the arrival sequence once the aircraft is parked at the gate.
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import type { FlightSimulationEngine, FlightSnapshot } from '../../sim/FlightSimulationEngine'
import { formatLocalDate, formatLocalTime, formatDuration } from '../../lib/time'
import { Button, cx } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { VerticalProfile } from './VerticalProfile'
import { nf0 } from './format'

const RA_CALLS = [2500, 1000, 500, 100, 50, 40, 30, 20, 10]

function callout(snap: FlightSnapshot, engine: FlightSimulationEngine): string | null {
  if (snap.phase === 'APPROACH') {
    const agl = snap.aglFt
    if (agl < 215 && agl > 185) return 'MINIMUMS'
    for (const c of RA_CALLS) if (agl <= c + (c >= 100 ? 25 : 4) && agl > c - (c >= 100 ? 25 : 4)) return c >= 1000 ? `${c.toLocaleString('de-DE')}` : String(c)
    if (agl < 2100 && agl > 1700) return 'GEAR DOWN · FLAPS FULL'
    return null
  }
  if (snap.phase === 'LANDING') {
    const p = snap.phaseProgress
    if (p < 0.12) return `TOUCHDOWN · ${Math.round(Math.abs(engine.profile.touchdownVsFpm))} FT/MIN`
    if (p < 0.3) return 'SPOILERS · REVERSE GREEN'
    if (snap.gsKts > 70 && snap.gsKts < 90) return '80 KNOTS'
    if (snap.gsKts > 50 && snap.gsKts <= 70) return '60 KNOTS'
    if (p > 0.85) return 'RUNWAY VACATED'
    return 'AUTOBRAKE'
  }
  if (snap.phase === 'TAXI_IN') return `TAXI TO GATE ${engine.plan.arrivalGate}`
  return null
}

export function LandingSequence({ engine, snap }: { engine: FlightSimulationEngine; snap: FlightSnapshot }) {
  const active = snap.phase === 'APPROACH' || snap.phase === 'LANDING' || snap.phase === 'TAXI_IN'
  const call = callout(snap, engine)
  const steps = [
    { id: 'DESCENT', label: 'Sinkflug' },
    { id: 'APPROACH', label: 'Landeanflug' },
    { id: 'TOUCHDOWN', label: 'Aufsetzen' },
    { id: 'ROLLOUT', label: 'Ausrollen' },
  ]
  const cur =
    snap.phase === 'APPROACH' ? 1 : snap.phase === 'LANDING' ? (snap.phaseProgress < 0.15 ? 2 : 3) : snap.phase === 'TAXI_IN' || snap.phase === 'ARRIVED' ? 4 : 0
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="panel pointer-events-auto w-full p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Icon name="landing" size={18} className="text-accent" />
              <span className="text-[13px] font-semibold">Ankunftssequenz · {engine.plan.destination.iata} RWY {engine.route.arrRunway.ident}</span>
            </div>
            <div className="flex gap-1">
              {steps.map((s, i) => (
                <span key={s.id} className={cx('rounded-md px-2 py-0.5 text-[10.5px] font-semibold', i === cur ? 'bg-accent text-ink-950' : i < cur ? 'text-ok' : 'text-fg-dim')}>
                  {i < cur ? '✓ ' : ''}
                  {s.label}
                </span>
              ))}
            </div>
          </div>
          <div className="relative mt-3">
            <VerticalProfile engine={engine} snap={snap} height={140} forceView="approach" showTabs={false} />
            <AnimatePresence mode="wait">
              {call && (
                <motion.div
                  key={call}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="absolute left-1/2 top-2 -translate-x-1/2 rounded-md border border-[#3fd08f]/40 bg-black/60 px-3 py-1 font-mono text-[13px] font-bold tracking-widest text-[#3fd08f]"
                >
                  {call}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2 text-center font-mono text-[11.5px]">
            <Readout label="RA" value={`${nf0.format(snap.aglFt)} ft`} />
            <Readout label="GS" value={`${nf0.format(snap.gsKts)} kt`} />
            <Readout label="V/S" value={`${nf0.format(snap.vsFpm)}`} />
            <Readout label="Gear" value={snap.phase === 'APPROACH' && snap.aglFt > 2000 ? 'UP' : 'DOWN'} ok={!(snap.phase === 'APPROACH' && snap.aglFt > 2000)} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Readout({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="rounded-lg border border-line bg-black/30 px-2 py-1.5">
      <div className="text-[9.5px] uppercase tracking-widest text-fg-dim">{label}</div>
      <div className={cx('mt-0.5', ok ? 'text-ok' : 'text-fg')}>{value}</div>
    </div>
  )
}

/** Arrival overlay shown once the study session (flight) is complete. */
export function ArrivalOverlay({ engine, snap, onSummary }: { engine: FlightSimulationEngine; snap: FlightSnapshot; onSummary: () => void }) {
  const [dismissed, setDismissed] = useState(false)
  const wasComplete = useRef(snap.complete)
  useEffect(() => {
    if (!snap.complete) {
      setDismissed(false)
      wasComplete.current = false
    }
  }, [snap.complete])
  const d = engine.plan.destination
  const show = snap.complete && !dismissed
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }} className="pointer-events-auto absolute inset-0 z-40 grid place-items-center bg-ink-950/55 p-4 backdrop-blur-[3px]">
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.9, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="panel relative w-full max-w-xl overflow-hidden p-7 text-center sm:p-10"
          >
            <motion.div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.4, delay: 0.6 }} />
            <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 16, delay: 0.6 }} className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-accent to-accent-strong text-white shadow-[0_12px_40px_-10px_rgba(47,134,255,0.9)]">
              <Icon name="landing" size={30} />
            </motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="eyebrow mt-6">
              {engine.plan.flightNumber} · Gelandet auf Piste {engine.route.arrRunway.ident}
            </motion.div>
            <motion.h2 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05 }} className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Geschafft! Willkommen in {d.city || d.name}
            </motion.h2>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} className="mt-3 text-[14px] text-fg-muted">
              Du hast <span className="font-semibold text-white">{formatDuration(engine.sessionDuration)}</span> konzentriert gelernt.
              <br />
              Ortszeit in {d.city || d.iata}: {formatLocalTime(snap.utc, d.timezone)} · {formatLocalDate(snap.utc, d.timezone, 'long')}
            </motion.p>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }} className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
              <Button size="lg" iconRight="arrowRight" onClick={onSummary}>
                Zusammenfassung
              </Button>
              <Button size="lg" variant="secondary" onClick={() => setDismissed(true)}>
                Noch umsehen
              </Button>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
