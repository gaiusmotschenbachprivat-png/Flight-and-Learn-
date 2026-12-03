// The airborne flight phases of the study session, sized by duration.
import type { FlightSimulationEngine, FlightSnapshot } from '../../sim/FlightSimulationEngine'
import type { FlightPhase } from '../../types'
import { PHASES, TIMELINE_PHASES } from '../../sim/phases'
import { formatDuration } from '../../lib/time'
import { cx } from '../../components/ui'

const TIMELINE_LABEL: Partial<Record<string, string>> = { APPROACH: 'Anflug' }
const GROUND: FlightPhase[] = ['PUSHBACK', 'TAXI_OUT', 'TAXI_IN']

export function PhaseTimeline({ engine, snap }: { engine: FlightSimulationEngine; snap: FlightSnapshot }) {
  const spans = TIMELINE_PHASES.filter((p) => !GROUND.includes(p))
    .map((p) => engine.phaseSpan(p))
    .filter((s): s is NonNullable<typeof s> => !!s)
  const total = engine.sessionDuration
  const curIdx = spans.findIndex((s) => s.phase === snap.phase)
  return (
    <div className="panel p-2.5">
      <div className="flex gap-[3px]">
        {spans.map((s, i) => {
          const dur = s.tEnd - s.tStart
          // ground phases are short – give every phase a readable minimum width
          const grow = Math.max(0.07, dur / total)
          const active = s.phase === snap.phase
          const past = i < curIdx || snap.complete
          const fill = active ? snap.phaseProgress : past ? 1 : 0
          return (
            <div key={s.phase} className="group min-w-0 text-left" style={{ flexGrow: grow, flexBasis: 0 }} title={`${PHASES[s.phase].label} · ${formatDuration(dur)}`}>
              <div className="relative h-1.5 overflow-hidden rounded-full bg-white/[0.08] ">
                <div className={cx('absolute inset-y-0 left-0 rounded-full', active ? 'bg-accent shadow-[0_0_10px_#5ea8ff]' : 'bg-accent/55')} style={{ width: `${fill * 100}%` }} />
              </div>
              <div className={cx('mt-1.5 truncate text-[10.5px] font-medium', active ? 'text-white' : past ? 'text-fg-muted' : 'text-fg-dim')}>
                <span className="hidden lg:inline">{TIMELINE_LABEL[s.phase] ?? PHASES[s.phase].label}</span>
                <span className="lg:hidden">{PHASES[s.phase].short}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
