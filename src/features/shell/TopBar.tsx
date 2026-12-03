import { motion } from 'framer-motion'
import { useApp, type Screen } from '../../store/appStore'
import { useHistory } from '../../store/historyStore'
import { Icon } from '../../components/Icon'
import { cx } from '../../components/ui'

const STEPS: { id: Screen; label: string }[] = [
  { id: 'plan', label: 'Planung' },
  { id: 'checkin', label: 'Check-in' },
  { id: 'boarding', label: 'Boarding' },
  { id: 'flight', label: 'Flug' },
  { id: 'summary', label: 'Ankunft' },
]

export function TopBar() {
  const screen = useApp((s) => s.screen)
  const last = useApp((s) => s.lastJourneyScreen)
  const plan = useApp((s) => s.plan)
  const boardingPass = useApp((s) => s.boardingPass)
  const boardingDone = useApp((s) => s.boardingDone)
  const flightLogged = useApp((s) => s.flightLogged)
  const replayOf = useApp((s) => s.replayOf)
  const go = useApp((s) => s.go)
  const flights = useHistory((s) => s.flights.length)

  const reachable: Record<string, boolean> = {
    plan: true,
    checkin: !!plan && !replayOf,
    boarding: !!boardingPass && !replayOf,
    flight: boardingDone,
    summary: !!plan && flightLogged && !replayOf,
  }
  const current = screen === 'logbook' ? last : screen
  const idx = STEPS.findIndex((s) => s.id === current)

  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-ink-950/55 px-3 backdrop-blur-xl sm:h-16 sm:px-5">
      <button className="flex items-center gap-2.5 text-left" onClick={() => go(last)} aria-label="Zur aktuellen Reise">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-accent to-accent-strong text-white shadow-[0_6px_20px_-6px_rgba(47,134,255,0.8)]">
          <Icon name="logo" size={18} />
        </span>
        <span className="hidden leading-tight sm:block">
          <span className="block text-[13px] font-semibold tracking-[0.18em]">WORLD FLIGHT</span>
          <span className="block text-[10px] font-medium tracking-[0.32em] text-fg-dim">EXPERIENCE</span>
        </span>
      </button>

      <nav className="mx-auto hidden items-center gap-1 md:flex" aria-label="Reiseschritte">
        {STEPS.map((s, i) => {
          const active = screen === s.id
          const done = i < idx
          const can = reachable[s.id]
          return (
            <div key={s.id} className="flex items-center">
              {i > 0 && <div className={cx('mx-1 h-px w-6 lg:w-10', i <= idx ? 'bg-accent/60' : 'bg-line')} />}
              <button
                disabled={!can}
                onClick={() => go(s.id)}
                className={cx(
                  'relative flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium transition-colors',
                  active ? 'text-white' : can ? 'text-fg-muted hover:text-fg' : 'text-fg-dim/60',
                )}
              >
                {active && <motion.span layoutId="step-pill" className="absolute inset-0 rounded-lg border border-accent/30 bg-accent-soft" transition={{ type: 'spring', stiffness: 400, damping: 35 }} />}
                <span
                  className={cx(
                    'relative grid h-5 w-5 place-items-center rounded-full border text-[10px] font-semibold',
                    done ? 'border-accent bg-accent text-ink-950' : active ? 'border-accent text-accent' : 'border-line-strong',
                  )}
                >
                  {done ? <Icon name="check" size={12} strokeWidth={2.5} /> : i + 1}
                </span>
                <span className="relative">{s.label}</span>
              </button>
            </div>
          )
        })}
      </nav>

      <div className="ml-auto flex items-center gap-2 md:ml-0">
        <div className="flex items-center gap-1.5 md:hidden">
          {STEPS.map((s, i) => (
            <span key={s.id} className={cx('h-1.5 rounded-full transition-all', i === idx ? 'w-5 bg-accent' : i < idx ? 'w-1.5 bg-accent/60' : 'w-1.5 bg-white/15')} />
          ))}
        </div>
        <button
          onClick={() => go(screen === 'logbook' ? last : 'logbook')}
          className={cx(
            'flex h-9 items-center gap-2 rounded-xl border px-3 text-[13px] font-medium transition-colors',
            screen === 'logbook' ? 'border-accent/40 bg-accent-soft text-white' : 'border-line bg-white/[0.03] text-fg-muted hover:text-fg',
          )}
        >
          <Icon name="chart" size={16} />
          <span className="hidden sm:inline">Logbuch</span>
          {flights > 0 && <span className="rounded-md bg-white/10 px-1.5 font-mono text-[11px]">{flights}</span>}
        </button>
      </div>
    </header>
  )
}
