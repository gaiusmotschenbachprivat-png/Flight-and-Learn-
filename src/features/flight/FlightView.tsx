// FlightView: the study session. A full-screen animated map, a small flight card and the study timer.
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { useApp } from '../../store/appStore'
import { useHistory, type FlightRecord } from '../../store/historyStore'
import { useProfile } from '../../store/profileStore'
import { useActiveEngine, useClock, useSnapshot } from '../../store/simulation'
import type { FlightSimulationEngine, FlightSnapshot } from '../../sim/FlightSimulationEngine'
import { useMap } from '../../map/MapVisualization'
import { formatClock } from '../../lib/time'
import { Button, cx } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { TimeController } from './TimeController'
import { ArrivalOverlay } from './ArrivalOverlay'
import { fmtAlt, ktToKmh, nf0 } from './format'
import { notifyLanding } from '../../lib/background'

const restored = new WeakSet<FlightSimulationEngine>()

export function buildRecord(engine: FlightSimulationEngine, name: string, seat: string, cabin: FlightRecord['cabin']): FlightRecord {
  const s = engine.summary
  return {
    id: engine.plan.id,
    plan: engine.plan,
    flightNumber: engine.plan.flightNumber,
    aircraftId: engine.plan.aircraftId,
    passengerName: name,
    seat,
    cabin,
    departureUtc: engine.plan.departureUtc,
    arrivalUtc: s.arrivalUtc,
    blockTimeS: s.blockTime,
    studyS: s.studyTime,
    airTimeS: s.airTime,
    distanceKm: s.gcKm,
    pathKm: s.pathKm,
    cruiseAltFt: s.finalCruiseAltFt,
    touchdownVsFpm: engine.profile.touchdownVsFpm,
    depRunway: engine.route.depRunway.ident,
    arrRunway: engine.route.arrRunway.ident,
    completedAt: Date.now(),
  }
}

export function FlightView() {
  const engine = useActiveEngine()
  if (!engine) return <div className="grid h-full place-items-center text-fg-muted">Der Flug konnte nicht gestartet werden.</div>
  return <FlightViewInner engine={engine} />
}

function FlightViewInner({ engine }: { engine: FlightSimulationEngine }) {
  const snap = useSnapshot(engine, 4)
  const clock = useClock(engine)
  const saved = useApp((s) => s.clock)
  const saveClock = useApp((s) => s.saveClock)
  const flightLogged = useApp((s) => s.flightLogged)
  const markLogged = useApp((s) => s.markLogged)
  const replayOf = useApp((s) => s.replayOf)
  const profile = useProfile((s) => s.profile)
  const seat = useApp((s) => s.seat)
  const go = useApp((s) => s.go)
  const addRecord = useHistory((s) => s.add)
  const sawRunning = useRef(false)

  // Fresh session → take off immediately. After a reload or when coming back to the app, the clock
  // continues from wall-clock time: a running flight keeps flying while the app is closed.
  useEffect(() => {
    if (restored.has(engine)) return
    restored.add(engine)
    const demo = Number(new URLSearchParams(window.location.search).get('speed'))
    if (demo > 0 && demo <= 1000) engine.setSpeed(demo)
    if (!saved) engine.play()
    else if (saved.running) {
      engine.seek(saved.simT + ((Date.now() - saved.at) / 1000) * engine.speed)
      engine.play()
    } else engine.seek(saved.simT)
  }, [engine])

  // Persist the clock periodically and whenever the page is hidden or closed.
  useEffect(() => {
    const save = () => saveClock({ simT: engine.now(), running: !engine.paused, at: Date.now() })
    const id = window.setInterval(save, 5000)
    const unsub = engine.subscribe(save)
    const onHide = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', save)
    return () => {
      save()
      unsub()
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', save)
    }
  }, [engine, saveClock])

  // Countdown in the browser tab.
  useEffect(() => {
    const original = document.title
    const tick = () => {
      const s = engine.sample()
      const route = `${engine.plan.origin.iata}→${engine.plan.destination.iata}`
      document.title = s.complete ? `Gelandet · ${route}` : `${engine.paused ? '⏸' : '✈'} ${formatClock(s.remaining / engine.speed)} · ${route}`
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => {
      window.clearInterval(id)
      document.title = original
    }
  }, [engine])

  // Wake up exactly at landing even if the tab sits in the background (timers there are throttled,
  // so the check also runs on every visibility change).
  useEffect(() => {
    let id = 0
    const arm = () => {
      window.clearTimeout(id)
      if (engine.paused) return
      const ms = (engine.sample().remaining / engine.speed) * 1000
      id = window.setTimeout(() => engine.now(), Math.max(0, ms) + 50)
    }
    arm()
    const unsub = engine.subscribe(arm)
    document.addEventListener('visibilitychange', arm)
    return () => {
      window.clearTimeout(id)
      unsub()
      document.removeEventListener('visibilitychange', arm)
    }
  }, [engine])

  if (snap && !snap.complete && !clock.paused) sawRunning.current = true

  // Log the completed flight exactly once and announce the landing.
  useEffect(() => {
    if (!snap?.complete || flightLogged) return
    if (!replayOf) addRecord(buildRecord(engine, profile ? `${profile.firstName} ${profile.lastName}` : 'Passagier', seat?.id ?? '—', seat?.cabin ?? 'Y'))
    markLogged()
    notifyLanding(engine)
  }, [snap?.complete, flightLogged, replayOf, engine, profile, seat, addRecord, markLogged])

  if (!snap) return null
  const onBreak = clock.paused && !snap.complete

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col p-2 sm:p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-auto w-full max-w-[360px]">
          <FlightCard engine={engine} snap={snap} />
        </div>
        <div className="pointer-events-auto">
          <ViewControls />
        </div>
      </div>
      {replayOf && <div className="pointer-events-auto mx-auto mt-2 rounded-lg bg-ink-900/80 px-3 py-1 text-[12px] text-warn">Wiederholung eines vergangenen Fluges</div>}
      <div className="flex-1" />
      <div className="pointer-events-auto">
        <TimeController engine={engine} snap={snap} />
      </div>

      {/* study break */}
      <AnimatePresence>
        {onBreak && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 grid place-items-center p-4">
            <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }} className="panel pointer-events-auto max-w-sm p-6 text-center">
              <div className="eyebrow">Lernpause</div>
              <h2 className="mt-2 text-2xl font-semibold">Kurz durchatmen</h2>
              <p className="mt-2 text-[13.5px] text-fg-muted">
                Das Flugzeug wartet auf dich. Noch <span className="font-mono text-white">{formatClock(snap.remaining)}</span> Lernzeit bis zur Landung in {engine.plan.destination.city || engine.plan.destination.iata}.
              </p>
              <div className="mt-5 flex flex-col items-center gap-3">
                <Button size="lg" icon="play" onClick={() => engine.play()}>
                  Weiterlernen
                </Button>
                <span className="text-[11.5px] text-fg-dim">Leertaste: Pause / Weiter</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ArrivalOverlay engine={engine} snap={snap} onSummary={() => go('summary')} />
    </div>
  )
}

const PHASE_TEXT: Record<string, string> = {
  TAKEOFF_ROLL: 'Startlauf',
  LIFTOFF: 'Abheben',
  CLIMB: 'Steigflug',
  CRUISE: 'Reiseflug',
  DESCENT: 'Sinkflug',
  APPROACH: 'Landeanflug',
  LANDING: 'Landung',
  TAXI_IN: 'Gelandet',
  ARRIVED: 'Gelandet',
}

function FlightCard({ engine, snap }: { engine: FlightSimulationEngine; snap: FlightSnapshot }) {
  const { plan } = engine
  const p = snap.progress
  return (
    <div className="panel p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-mono text-[17px] font-semibold">{plan.origin.iata}</span>
          <Icon name="plane" size={14} className="rotate-90 self-center text-accent" />
          <span className="font-mono text-[17px] font-semibold">{plan.destination.iata}</span>
          <span className="truncate text-[12px] text-fg-muted">{plan.destination.city}</span>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent">
          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-accent" />
          {PHASE_TEXT[snap.phase] ?? snap.phaseLabel}
        </span>
      </div>
      <div className="relative mt-3 h-1.5 rounded-full bg-white/10">
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-accent-strong to-[#ff7a59]" style={{ width: `${p * 100}%` }} />
        <Icon name="plane" size={15} className="absolute top-1/2 -translate-y-1/2 rotate-90 text-white" style={{ left: `calc(${p * 100}% - 7px)` }} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-fg-dim">
        <Chip label="Höhe" value={fmtAlt(snap.altFt)} />
        <Chip label="Tempo" value={`${nf0.format(ktToKmh(snap.gsKts))} km/h`} />
        <Chip label="Noch" value={`${nf0.format(snap.distRemainingM / 1000)} km`} />
      </div>
    </div>
  )
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-white/[0.04] px-2 py-1.5">
      <div className="uppercase tracking-wider">{label}</div>
      <div className="mt-0.5 truncate font-mono text-[12.5px] text-white tabular">{value}</div>
    </div>
  )
}

function ViewControls() {
  const view = useMap((s) => s.view)
  const renderer = useMap((s) => s.renderer)
  const btn = (active: boolean) =>
    cx('flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors', active ? 'bg-accent-strong text-white' : 'text-fg-muted hover:bg-white/[0.06] hover:text-fg')
  return (
    <div className="panel flex items-center gap-1 p-1">
      <button className={btn(view === 'follow')} onClick={() => renderer?.setView('follow')} title="Dem Flugzeug folgen">
        <Icon name="target" size={15} />
        <span className="hidden sm:inline">Flugzeug</span>
      </button>
      <button className={btn(view === 'route')} onClick={() => renderer?.setView('route')} title="Ganze Route zeigen">
        <Icon name="route" size={15} />
        <span className="hidden sm:inline">Route</span>
      </button>
      <span className="mx-0.5 h-5 w-px bg-line" />
      <button className="grid h-9 w-9 place-items-center rounded-lg text-fg-muted hover:bg-white/[0.06] hover:text-fg" onClick={() => renderer?.zoom(0.7)} aria-label="Hineinzoomen">
        <Icon name="plus" size={15} />
      </button>
      <button className="grid h-9 w-9 place-items-center rounded-lg text-fg-muted hover:bg-white/[0.06] hover:text-fg" onClick={() => renderer?.zoom(1.45)} aria-label="Herauszoomen">
        <Icon name="minus" size={15} />
      </button>
    </div>
  )
}
