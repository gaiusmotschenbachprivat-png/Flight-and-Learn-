// FlightView: composes the live flight UI around the persistent 3D globe.
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useApp } from '../../store/appStore'
import { useHistory, type FlightRecord } from '../../store/historyStore'
import { useProfile } from '../../store/profileStore'
import { useActiveEngine, useClock, useSnapshot } from '../../store/simulation'
import type { FlightSimulationEngine } from '../../sim/FlightSimulationEngine'
import { setCameraMode, useGlobe } from '../../globe/GlobeVisualization'
import type { CameraMode } from '../../globe/CameraController'
import { formatClock, formatLocalTime } from '../../lib/time'
import { Button, cx } from '../../components/ui'
import { Icon, type IconName } from '../../components/Icon'
import { FlightDashboard, FlightHeader, PhaseBadge } from './FlightDashboard'
import { TimeController } from './TimeController'
import { PhaseTimeline } from './PhaseTimeline'
import { VerticalProfile } from './VerticalProfile'
import { ArrivalOverlay, LandingSequence } from './LandingSequence'
import { fmtAlt, nf0 } from './format'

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
  if (!engine) return <div className="grid h-full place-items-center text-fg-muted">Simulation konnte nicht gestartet werden.</div>
  return <FlightViewInner engine={engine} />
}

function FlightViewInner({ engine }: { engine: FlightSimulationEngine }) {
  const snap = useSnapshot(engine, 10)
  const clock = useClock(engine)
  const simT = useApp((s) => s.simT)
  const saveClock = useApp((s) => s.saveClock)
  const flightLogged = useApp((s) => s.flightLogged)
  const markLogged = useApp((s) => s.markLogged)
  const replayOf = useApp((s) => s.replayOf)
  const profile = useProfile((s) => s.profile)
  const seat = useApp((s) => s.seat)
  const go = useApp((s) => s.go)
  const addRecord = useHistory((s) => s.add)
  const [panel, setPanel] = useState<'data' | 'profile' | null>('data')

  // Fresh session → take off immediately. After a reload → restore the clock (paused).
  useEffect(() => {
    if (restored.has(engine)) return
    restored.add(engine)
    const demo = Number(new URLSearchParams(window.location.search).get('speed'))
    if (demo > 0 && demo <= 1000) engine.setSpeed(demo)
    if (simT >= 0) engine.seek(simT)
    else engine.play()
  }, [engine])

  // Persist the clock periodically and when leaving.
  useEffect(() => {
    const save = () => saveClock(engine.now())
    const id = window.setInterval(save, 2000)
    window.addEventListener('beforeunload', save)
    return () => {
      save()
      window.clearInterval(id)
      window.removeEventListener('beforeunload', save)
    }
  }, [engine, saveClock])

  // Log the completed flight exactly once.
  useEffect(() => {
    if (!snap?.complete || flightLogged || replayOf) return
    addRecord(buildRecord(engine, profile ? `${profile.firstName} ${profile.lastName}` : 'Passagier', seat?.id ?? '—', seat?.cabin ?? 'Y'))
    markLogged()
  }, [snap?.complete, flightLogged, replayOf, engine, profile, seat, addRecord, markLogged])

  if (!snap) return null
  const onBreak = clock.paused && !snap.complete

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col p-2 sm:p-3">
      <div className="flex min-h-0 flex-1 gap-3">
        {/* left column */}
        <div className="pointer-events-auto hidden w-[340px] shrink-0 flex-col gap-3 overflow-y-auto pb-1 lg:flex">
          <FlightHeader engine={engine} snap={snap} />
          <FlightDashboard engine={engine} snap={snap} />
        </div>

        {/* centre */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* mobile header */}
          <div className="pointer-events-auto lg:hidden">
            <MobileHeader engine={engine} snap={snap} />
          </div>
          <div className="pointer-events-auto mt-2 flex justify-end lg:mt-0">
            <CameraControls />
          </div>
          {replayOf && (
            <div className="pointer-events-auto mx-auto mt-2 rounded-lg border border-warn/30 bg-ink-900/80 px-3 py-1 text-[12px] text-warn">Wiederholung eines vergangenen Fluges</div>
          )}
          <div className="flex-1" />
          <div className="mx-auto w-full max-w-[720px]">
            <LandingSequence engine={engine} snap={snap} />
          </div>
        </div>

        {/* right column */}
        <div className="pointer-events-auto hidden w-[330px] shrink-0 flex-col gap-3 overflow-y-auto pb-1 xl:flex">
          <div className="panel p-4">
            <VerticalProfile engine={engine} snap={snap} />
          </div>
          <FlightLog engine={engine} snap={snap} />
        </div>
      </div>

      {/* mobile panels */}
      <div className="pointer-events-auto mt-2 lg:hidden">
        <div className="mb-2 flex gap-1">
          {(['data', 'profile'] as const).map((p) => (
            <button key={p} onClick={() => setPanel(panel === p ? null : p)} className={cx('rounded-lg border px-3 py-1 text-[12px]', panel === p ? 'border-accent/40 bg-accent-soft text-white' : 'border-line bg-ink-900/70 text-fg-muted')}>
              {p === 'data' ? 'Flugdaten' : 'Profil & Log'}
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait">
          {panel && (
            <motion.div key={panel} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="max-h-[38vh] overflow-y-auto rounded-[18px]">
              {panel === 'data' ? (
                <FlightDashboard engine={engine} snap={snap} />
              ) : (
                <div className="space-y-2">
                  <div className="panel p-3">
                    <VerticalProfile engine={engine} snap={snap} height={120} />
                  </div>
                  <FlightLog engine={engine} snap={snap} />
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* bottom: phases + time control */}
      <div className="pointer-events-auto mt-2 flex flex-col gap-2 xl:mt-3">
        <div className="hidden xl:block">
          <PhaseTimeline engine={engine} snap={snap} />
        </div>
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

function MobileHeader({ engine, snap }: { engine: FlightSimulationEngine; snap: ReturnType<FlightSimulationEngine['sample']> }) {
  return (
    <div className="panel p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[15px] font-semibold">
          {engine.plan.origin.iata} → {engine.plan.destination.iata}
        </span>
        <PhaseBadge snap={snap} />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[13px]">
        <span>{fmtAlt(snap.altFt)}</span>
        <span className="text-center">{nf0.format(snap.gsKts)} kt</span>
        <span className="text-right text-accent">{(snap.progress * 100).toFixed(1)}%</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-accent" style={{ width: `${snap.progress * 100}%` }} />
      </div>
    </div>
  )
}

const CAMS: { id: CameraMode; label: string; icon: IconName }[] = [
  { id: 'globe', label: 'Globus', icon: 'globe' },
  { id: 'follow', label: 'Verfolgen', icon: 'target' },
  { id: 'chase', label: 'Chase', icon: 'video' },
  { id: 'free', label: 'Frei', icon: 'move' },
]

function CameraControls() {
  const mode = useGlobe((s) => s.cameraMode)
  const renderer = useGlobe((s) => s.renderer)
  return (
    <div className="panel flex items-center gap-1 p-1">
      {CAMS.map((c) => (
        <button
          key={c.id}
          onClick={() => setCameraMode(c.id)}
          className={cx('flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors', mode === c.id ? 'bg-accent-strong text-white' : 'text-fg-muted hover:bg-white/[0.06] hover:text-fg')}
          title={`Kamera: ${c.label}`}
        >
          <Icon name={c.icon} size={15} />
          <span className="hidden sm:inline">{c.label}</span>
        </button>
      ))}
      <span className="mx-0.5 h-5 w-px bg-line" />
      <button className="grid h-8 w-8 place-items-center rounded-lg text-fg-muted hover:bg-white/[0.06] hover:text-fg" onClick={() => renderer?.zoom(0.6)} aria-label="Hineinzoomen">
        <Icon name="plus" size={15} />
      </button>
      <button className="grid h-8 w-8 place-items-center rounded-lg text-fg-muted hover:bg-white/[0.06] hover:text-fg" onClick={() => renderer?.zoom(1.6)} aria-label="Herauszoomen">
        <Icon name="minus" size={15} />
      </button>
    </div>
  )
}

function FlightLog({ engine, snap }: { engine: FlightSimulationEngine; snap: ReturnType<FlightSimulationEngine['sample']> }) {
  const tz = engine.plan.origin.timezone
  const events = engine.profile.events.filter((e) => e.t >= engine.startT - 1 && e.t <= engine.endT)
  return (
    <div className="panel flex min-h-0 flex-col p-4">
      <div className="eyebrow">Flight Log</div>
      <ol className="mt-3 space-y-2.5">
        {events.map((e, i) => {
          const done = e.t <= snap.t
          const next = !done && (i === 0 || events[i - 1].t <= snap.t)
          return (
            <li key={i} className={cx('flex gap-3 text-[12px] transition-opacity', done ? 'opacity-100' : next ? 'opacity-90' : 'opacity-40')}>
              <span className={cx('mt-1 h-2 w-2 shrink-0 rounded-full', done ? 'bg-accent' : next ? 'animate-pulse-soft bg-warn' : 'bg-white/20')} />
              <span className="min-w-0 flex-1">
                <span className={cx('block font-medium', done ? 'text-fg' : 'text-fg-muted')}>{e.label}</span>
                {e.detail && <span className="block text-[11px] text-fg-dim">{e.detail}</span>}
              </span>
              <span className="font-mono text-[11px] text-fg-dim">{formatLocalTime(engine.plan.departureUtc + e.t * 1000, tz)}</span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 text-[10.5px] text-fg-dim">Zeiten in Ortszeit {engine.plan.origin.iata}</p>
    </div>
  )
}
