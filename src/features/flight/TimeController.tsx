// Study timer controls: remaining study time, pause/resume and ending the session early.
// The simulation runs in real time – the flight IS the study session.
import { useEffect, useState } from 'react'
import type { FlightSimulationEngine, FlightSnapshot } from '../../sim/FlightSimulationEngine'
import { useClock } from '../../store/simulation'
import { useApp } from '../../store/appStore'
import { formatClock } from '../../lib/time'
import { Button } from '../../components/ui'
import { Icon } from '../../components/Icon'

export function TimeController({ engine, snap }: { engine: FlightSimulationEngine; snap: FlightSnapshot }) {
  const { paused, speed } = useClock(engine)
  const newJourney = useApp((s) => s.newJourney)
  const [confirmEnd, setConfirmEnd] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return
      if (e.code === 'Space') {
        e.preventDefault()
        engine.toggle()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine])

  const total = engine.sessionDuration
  const done = Math.min(1, snap.elapsed / total)
  // wall-clock remaining (identical to simulated remaining unless a demo speed is set via ?speed=)
  const realRemaining = snap.remaining / speed

  return (
    <div className="panel flex flex-wrap items-center gap-3 p-2.5 sm:gap-4 sm:p-3">
      <button
        onClick={() => engine.toggle()}
        disabled={snap.complete}
        className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-[#6db1ff] to-[#2f86ff] text-white shadow-[0_8px_24px_-8px_rgba(47,134,255,0.8)] transition hover:brightness-110 disabled:opacity-40"
        aria-label={paused ? 'Weiterlernen' : 'Pause'}
        title={paused ? 'Weiterlernen (Leertaste)' : 'Pause (Leertaste)'}
      >
        <Icon name={paused ? 'play' : 'pause'} size={paused ? 19 : 21} strokeWidth={2.4} />
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="eyebrow">{snap.complete ? 'Lernzeit geschafft' : paused ? 'Pausiert' : 'Verbleibende Lernzeit'}</span>
          <span className="font-mono text-[11.5px] text-fg-dim tabular">
            {formatClock(snap.elapsed)} / {formatClock(total)}
            {speed !== 1 && <span className="ml-2 text-warn">Demo {speed}×</span>}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-3">
          <span className="font-mono text-[26px] font-semibold leading-none text-white tabular sm:text-[30px]">{formatClock(realRemaining)}</span>
          <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
            <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-accent-strong to-accent shadow-[0_0_12px_#5ea8ff]" style={{ width: `${done * 100}%` }} />
          </div>
          <span className="w-12 text-right font-mono text-[13px] text-accent tabular">{Math.floor(done * 100)}%</span>
        </div>
      </div>

      {!snap.complete &&
        (confirmEnd ? (
          <div className="flex items-center gap-2">
            <span className="hidden text-[12px] text-fg-muted sm:inline">Flug abbrechen? Er wird nicht ins Logbuch eingetragen.</span>
            <Button size="sm" variant="secondary" onClick={() => setConfirmEnd(false)}>
              Weiterfliegen
            </Button>
            <Button size="sm" variant="danger" onClick={() => newJourney()}>
              Abbrechen
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" icon="x" onClick={() => setConfirmEnd(true)}>
            Beenden
          </Button>
        ))}
    </div>
  )
}
