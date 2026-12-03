// CheckInSystem: five sequential steps that must all be completed before boarding.
import { AnimatePresence, motion } from 'framer-motion'
import { useApp } from '../../store/appStore'
import { AIRCRAFT } from '../../data/aircraft'
import { formatLocalDate, formatLocalTime } from '../../lib/time'
import { Icon, type IconName } from '../../components/Icon'
import { Badge, cx } from '../../components/ui'
import { PassengerStep } from './PassengerStep'
import { SeatSelection } from './SeatSelection'
import { BaggageStep } from './BaggageStep'
import { SecurityCheck } from './SecurityCheck'
import { BoardingPassStep } from './BoardingPassStep'

const STEPS: { label: string; icon: IconName; sub: string }[] = [
  { label: 'Passagier', icon: 'user', sub: 'Persönliche Daten' },
  { label: 'Sitzplatz', icon: 'seat', sub: 'Platz reservieren' },
  { label: 'Gepäck', icon: 'bag', sub: 'Gepäckaufgabe' },
  { label: 'Sicherheit', icon: 'shield', sub: 'Kontrolle' },
  { label: 'Bordkarte', icon: 'ticket', sub: 'Boarding Pass' },
]

export function CheckInSystem() {
  const plan = useApp((s) => s.plan)!
  const step = useApp((s) => s.checkInStep)
  const setStep = useApp((s) => s.setCheckInStep)
  const passenger = useApp((s) => s.passenger)
  const seat = useApp((s) => s.seat)
  const baggage = useApp((s) => s.baggage)
  const security = useApp((s) => s.securityCleared)
  const pass = useApp((s) => s.boardingPass)
  const done = [!!passenger, !!seat, !!baggage?.confirmed, security, !!pass]
  // a step is reachable when every previous step is complete
  const reachable = (i: number) => done.slice(0, i).every(Boolean)
  const spec = AIRCRAFT[plan.aircraftId]

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl p-3 sm:p-5">
        {/* flight strip */}
        <div className="panel mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xl font-semibold">{plan.origin.iata}</span>
            <Icon name="plane" size={16} className="rotate-90 text-accent" />
            <span className="font-mono text-xl font-semibold">{plan.destination.iata}</span>
          </div>
          <div className="text-[13px] text-fg-muted">
            {plan.origin.city} → {plan.destination.city}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2 text-[12px] text-fg-muted">
            <Badge tone="accent">{plan.flightNumber}</Badge>
            <span>{spec.name}</span>
            <span className="text-fg-dim">·</span>
            <span>
              {formatLocalDate(plan.departureUtc, plan.origin.timezone)} · {formatLocalTime(plan.departureUtc, plan.origin.timezone)}
            </span>
            <span className="text-fg-dim">·</span>
            <span>Gate {plan.gate}</span>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:flex-row">
          {/* stepper */}
          <nav className="panel flex shrink-0 gap-1 overflow-x-auto p-2 lg:w-56 lg:flex-col lg:p-3" aria-label="Check-in Schritte">
            <div className="eyebrow hidden px-2 pb-2 pt-1 lg:block">Online Check-in</div>
            {STEPS.map((s, i) => {
              const can = reachable(i)
              const active = i === step
              return (
                <button
                  key={s.label}
                  disabled={!can}
                  onClick={() => setStep(i)}
                  className={cx(
                    'relative flex min-w-max items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors lg:min-w-0',
                    active ? 'bg-accent-soft text-white' : can ? 'text-fg-muted hover:bg-white/[0.04] hover:text-fg' : 'text-fg-dim/50',
                  )}
                >
                  <span
                    className={cx(
                      'grid h-8 w-8 shrink-0 place-items-center rounded-lg border',
                      done[i] ? 'border-ok/40 bg-ok/10 text-ok' : active ? 'border-accent/50 text-accent' : 'border-line',
                    )}
                  >
                    <Icon name={done[i] ? 'check' : s.icon} size={16} strokeWidth={done[i] ? 2.4 : 1.6} />
                  </span>
                  <span className="hidden sm:block">
                    <span className="block text-[13px] font-medium">{s.label}</span>
                    <span className="block text-[11px] text-fg-dim">{s.sub}</span>
                  </span>
                </button>
              )
            })}
          </nav>

          <section className="min-w-0 flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              >
                {step === 0 && <PassengerStep onDone={() => setStep(1)} />}
                {step === 1 && <SeatSelection onDone={() => setStep(2)} />}
                {step === 2 && <BaggageStep onDone={() => setStep(3)} />}
                {step === 3 && <SecurityCheck onDone={() => setStep(4)} />}
                {step === 4 && <BoardingPassStep />}
              </motion.div>
            </AnimatePresence>
          </section>
        </div>
      </div>
    </div>
  )
}

export function StepHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5">
      <div className="eyebrow">{eyebrow}</div>
      <h2 className="mt-1 text-[22px] font-semibold tracking-tight">{title}</h2>
      {children && <p className="mt-1.5 max-w-2xl text-[13.5px] text-fg-muted">{children}</p>}
    </div>
  )
}
