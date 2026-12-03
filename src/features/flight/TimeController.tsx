// TimeController: pause / resume / restart and simulation rate. Pure delegation to the engine.
import { useEffect } from 'react'
import { SIM_SPEEDS, type FlightSimulationEngine, type FlightSnapshot, type SimSpeed } from '../../sim/FlightSimulationEngine'
import { useClock } from '../../store/simulation'
import { formatDuration } from '../../lib/time'

import { cx } from '../../components/ui'
import { Icon } from '../../components/Icon'

function realFmt(sec: number) {
  if (sec < 60) return `${Math.ceil(sec)} s`
  if (sec < 3600) return `${Math.floor(sec / 60)} min ${String(Math.floor(sec % 60)).padStart(2, '0')} s`
  return formatDuration(sec)
}

export function TimeController({ engine, snap }: { engine: FlightSimulationEngine; snap: FlightSnapshot }) {
  const { paused, speed } = useClock(engine)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return
      if (e.code === 'Space') {
        e.preventDefault()
        engine.toggle()
      }
      const n = Number(e.key)
      if (n >= 1 && n <= SIM_SPEEDS.length) engine.setSpeed(SIM_SPEEDS[n - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine])

  const realRemaining = snap.remaining / speed
  return (
    <div className="panel flex flex-wrap items-center gap-2 p-2 sm:gap-3 sm:p-2.5">
      <button
        onClick={() => engine.toggle()}
        disabled={snap.complete}
        className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-b from-[#6db1ff] to-[#2f86ff] text-white shadow-[0_8px_24px_-8px_rgba(47,134,255,0.8)] transition hover:brightness-110 disabled:opacity-40"
        aria-label={paused ? 'Fortsetzen' : 'Pause'}
        title={paused ? 'Fortsetzen (Leertaste)' : 'Pause (Leertaste)'}
      >
        <Icon name={paused ? 'play' : 'pause'} size={paused ? 18 : 20} strokeWidth={2.4} />
      </button>
      <button
        onClick={() => engine.restart()}
        className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-white/[0.04] text-fg-muted transition hover:text-white"
        aria-label="Neustart"
        title="Flug neu starten"
      >
        <Icon name="restart" size={18} />
      </button>

      <div className="flex rounded-xl border border-line bg-black/30 p-1" role="radiogroup" aria-label="Simulationsgeschwindigkeit">
        {SIM_SPEEDS.map((s, i) => (
          <button
            key={s}
            role="radio"
            aria-checked={speed === s}
            onClick={() => engine.setSpeed(s as SimSpeed)}
            title={`${s}× (Taste ${i + 1})`}
            className={cx(
              'h-9 min-w-[38px] rounded-lg px-1.5 font-mono text-[12.5px] font-semibold transition-colors sm:min-w-[44px]',
              speed === s ? 'bg-accent-strong text-white shadow-[0_4px_14px_-4px_rgba(47,134,255,0.8)]' : 'text-fg-muted hover:bg-white/[0.06] hover:text-fg',
            )}
          >
            {s}×
          </button>
        ))}
      </div>

      <div className="ml-auto hidden min-w-0 text-right sm:block">
        <div className="eyebrow">{paused ? 'Pausiert' : `Echtzeit-Restdauer bei ${speed}×`}</div>
        <div className="font-mono text-[13px] text-fg tabular">{snap.complete ? 'Flug beendet' : realFmt(realRemaining)}</div>
      </div>
    </div>
  )
}
