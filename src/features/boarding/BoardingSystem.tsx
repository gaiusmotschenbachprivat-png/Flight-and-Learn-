// BoardingSystem: gate display + six interactive boarding sequences. The gate clock advances in
// simulated time towards the scheduled off-block time as the passenger progresses.
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../../store/appStore'
import { AIRCRAFT, CABIN_NAMES } from '../../data/aircraft'
import { formatClock, formatLocalTime } from '../../lib/time'
import { Badge, Button, Panel, cx } from '../../components/ui'
import { Icon, type IconName } from '../../components/Icon'

const STEPS: { title: string; icon: IconName; status: string }[] = [
  { title: 'Aufruf zum Boarding', icon: 'bell', status: 'BOARDING' },
  { title: 'Kontrolle der Bordkarte', icon: 'scan', status: 'BOARDING' },
  { title: 'Fluggastbrücke', icon: 'gate', status: 'BOARDING' },
  { title: 'Begrüßung an Bord', icon: 'user', status: 'FINAL CALL' },
  { title: 'Sicherheitsdemonstration', icon: 'shield', status: 'GATE CLOSED' },
  { title: 'Türen schließen', icon: 'door', status: 'DOORS CLOSED' },
]

export function BoardingSystem() {
  const plan = useApp((s) => s.plan)!
  const pass = useApp((s) => s.boardingPass)!
  const passenger = useApp((s) => s.passenger)!
  const seat = useApp((s) => s.seat)!
  const completeBoarding = useApp((s) => s.completeBoarding)
  const spec = AIRCRAFT[plan.aircraftId]
  const B = spec.boardingMinutes
  // minutes before departure at the start of each step (+ final state)
  const marks = useMemo(() => [B + 5, B - 4, Math.round(B * 0.6), Math.round(B * 0.45), 14, 5, 0], [B])
  const [step, setStep] = useState(0)
  const [stepDone, setStepDone] = useState(false)
  const clock = useMotionValue(plan.departureUtc - marks[0] * 60_000)
  const [clockMs, setClockMs] = useState(clock.get())
  useMotionValueEvent(clock, 'change', (v) => setClockMs(v))

  useEffect(() => {
    const target = plan.departureUtc - marks[Math.min(step + (stepDone ? 1 : 0), marks.length - 1)] * 60_000
    const c = animate(clock, target, { duration: 2.2, ease: 'easeInOut' })
    return () => c.stop()
  }, [step, stepDone, marks, plan.departureUtc, clock])

  const next = () => {
    setStep((s) => s + 1)
    setStepDone(false)
  }
  const allDone = step === STEPS.length - 1 && stepDone
  const remaining = Math.max(0, (plan.departureUtc - clockMs) / 1000)
  const status = allDone ? 'READY FOR DEPARTURE' : STEPS[step].status

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid w-full max-w-6xl gap-4 p-3 sm:p-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Gate information display */}
        <Panel className="overflow-hidden p-0" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <div className="border-b border-line bg-black/40 px-5 py-4">
            <div className="flex items-center justify-between">
              <span className="eyebrow">Terminal · {plan.origin.iata}</span>
              <span className="font-mono text-[12px] text-fg-muted">{formatLocalTime(clockMs, plan.origin.timezone, true)}</span>
            </div>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <div className="eyebrow">Gate</div>
                <div className="font-mono text-6xl font-semibold leading-none tracking-tight text-[#ffd479]">{plan.gate}</div>
              </div>
              <div className="text-right">
                <div className="eyebrow">Flug</div>
                <div className="font-mono text-2xl font-semibold">{plan.flightNumber}</div>
              </div>
            </div>
          </div>
          <div className="space-y-4 px-5 py-5">
            <Row label="Ziel" value={`${plan.destination.city || plan.destination.name}`} sub={`${plan.destination.iata} · ${plan.destination.country}`} />
            <Row label="Abflug" value={formatLocalTime(plan.departureUtc, plan.origin.timezone)} sub={`Boarding ab ${formatLocalTime(pass.boardingTimeUtc, plan.origin.timezone)}`} />
            <div className="grid grid-cols-2 gap-3">
              <Row label="Ihre Gruppe" value={String(pass.boardingGroup)} />
              <Row label="Sitz" value={seat.id} sub={CABIN_NAMES[seat.cabin]} />
            </div>
            <div>
              <div className="eyebrow">Status</div>
              <div className={cx('mt-1.5 inline-flex items-center gap-2 rounded-md px-2.5 py-1 font-mono text-[13px] font-semibold tracking-wider', allDone ? 'bg-ok/15 text-ok' : 'bg-[#ffd479]/10 text-[#ffd479]')}>
                <span className="h-2 w-2 animate-pulse-soft rounded-full bg-current" />
                {status}
              </div>
            </div>
            <div className="panel-flat p-3">
              <div className="eyebrow">Zeit bis zum Abflug</div>
              <div className="mt-1 font-mono text-3xl font-medium tabular">{formatClock(remaining)}</div>
            </div>
            <div className="text-[11.5px] text-fg-dim">
              {spec.name} · {spec.seats} Sitze · {spec.engineType}
            </div>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel className="p-3">
            <ol className="flex gap-1 overflow-x-auto">
              {STEPS.map((s, i) => (
                <li key={s.title} className={cx('flex min-w-max flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-[12px]', i === step ? 'bg-accent-soft text-white' : i < step ? 'text-ok' : 'text-fg-dim')}>
                  <Icon name={i < step || (i === step && stepDone) ? 'check' : s.icon} size={15} />
                  <span className="hidden xl:inline">{s.title}</span>
                  <span className="xl:hidden">{i + 1}</span>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel className="relative min-h-[420px] overflow-hidden p-5 sm:p-7">
            <div className="eyebrow">
              Sequenz {step + 1} von {STEPS.length}
            </div>
            <h2 className="mt-1 text-[22px] font-semibold tracking-tight">{STEPS[step].title}</h2>
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35 }} className="mt-5">
                {step === 0 && <CallScene group={pass.boardingGroup} flight={plan.flightNumber} dest={plan.destination.city || plan.destination.iata} done={stepDone} onDone={() => setStepDone(true)} />}
                {step === 1 && <ScanScene done={stepDone} onDone={() => setStepDone(true)} name={`${passenger.firstName} ${passenger.lastName}`} />}
                {step === 2 && <BridgeScene done={stepDone} onDone={() => setStepDone(true)} />}
                {step === 3 && <WelcomeScene done={stepDone} onDone={() => setStepDone(true)} name={passenger.lastName} seat={seat.id} row={seat.row} letter={seat.letter} deck={seat.deck} />}
                {step === 4 && <SafetyScene done={stepDone} onDone={() => setStepDone(true)} aircraft={spec.name} />}
                {step === 5 && <DoorsScene done={stepDone} onDone={() => setStepDone(true)} />}
              </motion.div>
            </AnimatePresence>

            <div className="mt-6 flex justify-end">
              {allDone ? (
                <Button size="lg" icon="takeoff" onClick={completeBoarding}>
                  Flug freigeben – Pushback
                </Button>
              ) : (
                <Button size="lg" iconRight="arrowRight" disabled={!stepDone} onClick={next}>
                  Weiter
                </Button>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function Row({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className="mt-0.5 text-[17px] font-medium">{value}</div>
      {sub && <div className="text-[12px] text-fg-dim">{sub}</div>}
    </div>
  )
}

type SceneProps = { done: boolean; onDone: () => void }

function CallScene({ group, flight, dest, done, onDone }: SceneProps & { group: number; flight: string; dest: string }) {
  const [called, setCalled] = useState(0)
  useEffect(() => {
    if (done) {
      setCalled(5)
      return
    }
    const id = window.setInterval(() => setCalled((c) => Math.min(5, c + 1)), 1300)
    return () => window.clearInterval(id)
  }, [done])
  const myTurn = called >= group
  return (
    <div>
      <div className="flex items-start gap-3 rounded-xl border border-line bg-black/30 p-4">
        <Icon name="bell" size={20} className="mt-0.5 shrink-0 text-[#ffd479]" />
        <p className="text-[14px] leading-relaxed text-fg-muted">
          „Meine Damen und Herren, Flug <span className="text-white">{flight}</span> nach <span className="text-white">{dest}</span> ist jetzt bereit zum Einsteigen. Wir beginnen mit dem
          Boarding nach Gruppen. Bitte halten Sie Ihre Bordkarte und Ihren Ausweis bereit.“
        </p>
      </div>
      <div className="mt-5 grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((g) => (
          <motion.div
            key={g}
            animate={{ scale: called === g ? 1.05 : 1 }}
            className={cx(
              'rounded-xl border p-3 text-center transition-colors',
              g <= called ? (g === group ? 'border-accent bg-accent/20 text-white' : 'border-ok/30 bg-ok/[0.06] text-ok') : 'border-line text-fg-dim',
            )}
          >
            <div className="text-[10px] font-semibold uppercase tracking-widest">Gruppe</div>
            <div className="font-mono text-2xl font-semibold">{g}</div>
            {g === group && <div className="text-[10px] text-accent">Ihre Gruppe</div>}
          </motion.div>
        ))}
      </div>
      <Button className="mt-5" variant={myTurn && !done ? 'primary' : 'secondary'} disabled={!myTurn || done} icon={done ? 'check' : 'user'} onClick={onDone}>
        {done ? 'In der Warteschlange' : myTurn ? 'Zum Boarding anstellen' : `Bitte warten – Gruppe ${group} wird gleich aufgerufen`}
      </Button>
    </div>
  )
}

function ScanScene({ done, onDone, name }: SceneProps & { name: string }) {
  const [scanning, setScanning] = useState(false)
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-48 w-40 shrink-0 rounded-2xl border border-line bg-gradient-to-b from-ink-700 to-ink-900 p-3">
        <div className="h-20 rounded-lg border border-line bg-black/50 p-2 font-mono text-[10px] text-ok">
          {done ? (
            <>
              OK ✓
              <br />
              {name.toUpperCase().slice(0, 16)}
            </>
          ) : scanning ? (
            'LESE …'
          ) : (
            'BITTE SCANNEN'
          )}
        </div>
        <div className="mx-auto mt-4 grid h-14 w-24 place-items-center rounded-lg border border-accent/30 bg-accent/10">
          <Icon name="qr" size={26} className="text-accent" />
        </div>
        <div className={cx('absolute bottom-3 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full', done ? 'bg-ok shadow-[0_0_12px_#3fd08f]' : scanning ? 'animate-pulse bg-warn' : 'bg-bad/60')} />
        {scanning && <motion.div className="absolute inset-x-3 h-0.5 bg-ok shadow-[0_0_10px_#3fd08f]" animate={{ top: ['55%', '85%', '55%'] }} transition={{ duration: 0.8, repeat: Infinity }} />}
      </div>
      <div>
        <p className="text-[14px] text-fg-muted">Halte den QR-Code deiner Bordkarte an das Lesegerät am Gate. Das Bodenpersonal prüft zusätzlich deinen Ausweis.</p>
        <Button
          className="mt-4"
          icon={done ? 'check' : 'scan'}
          disabled={done || scanning}
          onClick={() => {
            setScanning(true)
            window.setTimeout(() => {
              setScanning(false)
              onDone()
            }, 1400)
          }}
        >
          {done ? 'Bordkarte gültig' : scanning ? 'Wird geprüft …' : 'Bordkarte scannen'}
        </Button>
      </div>
    </div>
  )
}

function BridgeScene({ done, onDone }: SceneProps) {
  const [walking, setWalking] = useState(false)
  return (
    <div>
      <div className="relative h-40 overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-[#0b1830] to-[#060c18]">
        {/* terminal */}
        <div className="absolute inset-y-6 left-0 w-16 border-r border-line bg-white/[0.04]" />
        {/* jet bridge */}
        <div className="absolute left-16 right-24 top-1/2 h-14 -translate-y-1/2 rounded-sm border-y border-line-strong bg-[repeating-linear-gradient(90deg,rgba(255,255,255,0.04)_0_30px,rgba(255,255,255,0.02)_30px_60px)]" />
        {/* aircraft door */}
        <div className="absolute right-0 top-4 h-32 w-24 rounded-l-[60px] border border-line-strong bg-gradient-to-r from-[#dfe6f0] to-[#c8d1dd]">
          <div className="absolute left-3 top-1/2 h-12 w-7 -translate-y-1/2 rounded-md border border-ink-500/40 bg-ink-800" />
        </div>
        <motion.div
          className="absolute top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-accent text-ink-950 shadow-[0_0_20px_rgba(94,168,255,0.8)]"
          initial={{ left: '6%' }}
          animate={{ left: done ? '78%' : walking ? '78%' : '6%' }}
          transition={{ duration: 3.2, ease: 'easeInOut' }}
          onAnimationComplete={() => {
            if (walking && !done) {
              setWalking(false)
              onDone()
            }
          }}
        >
          <Icon name="user" size={16} />
        </motion.div>
      </div>
      <p className="mt-4 text-[14px] text-fg-muted">Die Fluggastbrücke verbindet das Terminal direkt mit der vorderen linken Tür (Door 1L).</p>
      <Button className="mt-4" icon={done ? 'check' : 'arrowRight'} disabled={done || walking} onClick={() => setWalking(true)}>
        {done ? 'An Bord angekommen' : walking ? 'Unterwegs …' : 'Über die Fluggastbrücke gehen'}
      </Button>
    </div>
  )
}

function WelcomeScene({ done, onDone, name, seat, row, letter, deck }: SceneProps & { name: string; seat: string; row: number; letter: string; deck?: string }) {
  const left = letter <= 'C'
  return (
    <div>
      <div className="flex items-start gap-3 rounded-xl border border-line bg-black/30 p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
          <Icon name="user" size={18} />
        </span>
        <p className="text-[14px] leading-relaxed text-fg-muted">
          „Guten Tag {name} und herzlich willkommen an Bord! Ihr Platz <span className="text-white">{seat}</span> befindet sich {deck === 'upper' ? 'auf dem Oberdeck, ' : ''}in Reihe {row}, {left ? 'links' : 'rechts'} vom Gang. Ihr Handgepäck verstauen Sie bitte in den Fächern über Ihnen.“
        </p>
      </div>
      <Button className="mt-5" icon={done ? 'check' : 'seat'} disabled={done} onClick={onDone}>
        {done ? `Platz ${seat} eingenommen – angeschnallt` : 'Platz einnehmen & anschnallen'}
      </Button>
    </div>
  )
}

const SAFETY: { icon: IconName; title: string; text: string }[] = [
  { icon: 'belt', title: 'Sicherheitsgurt', text: 'Zum Schließen die Lasche in das Schloss stecken, zum Öffnen die Klappe anheben. Gurt straff und tief sitzend tragen.' },
  { icon: 'droplet', title: 'Sauerstoffmasken', text: 'Bei Druckverlust fallen Masken herunter. Maske kräftig heranziehen, über Mund und Nase legen – erst sich selbst, dann anderen helfen.' },
  { icon: 'shield', title: 'Schwimmweste', text: 'Unter Ihrem Sitz. Über den Kopf ziehen, Bänder festziehen, erst beim Verlassen des Flugzeugs aufblasen.' },
  { icon: 'door', title: 'Notausgänge', text: 'Machen Sie sich mit dem nächstgelegenen Ausgang vertraut – er kann sich auch hinter Ihnen befinden. Leuchtstreifen am Boden weisen den Weg.' },
  { icon: 'phone', title: 'Elektronische Geräte', text: 'Bitte in den Flugmodus schalten. Große Geräte bei Start und Landung sicher verstauen. Rauchen ist an Bord verboten.' },
]

function SafetyScene({ done, onDone, aircraft }: SceneProps & { aircraft: string }) {
  const [i, setI] = useState(done ? SAFETY.length - 1 : 0)
  const card = SAFETY[i]
  return (
    <div>
      <p className="text-[13px] text-fg-muted">Bitte achten Sie auf die Sicherheitsvorführung für die {aircraft}.</p>
      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-black/30">
        <AnimatePresence mode="wait">
          <motion.div key={i} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.3 }} className="flex items-start gap-4 p-5">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-accent/30 bg-accent-soft text-accent">
              <Icon name={card.icon} size={26} />
            </span>
            <div>
              <div className="text-[16px] font-semibold">{card.title}</div>
              <p className="mt-1 text-[13.5px] leading-relaxed text-fg-muted">{card.text}</p>
            </div>
          </motion.div>
        </AnimatePresence>
        <div className="flex gap-1 px-5 pb-4">
          {SAFETY.map((_, k) => (
            <span key={k} className={cx('h-1 flex-1 rounded-full', k <= i ? 'bg-accent' : 'bg-white/10')} />
          ))}
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        {i < SAFETY.length - 1 ? (
          <Button variant="secondary" iconRight="chevronRight" onClick={() => setI(i + 1)}>
            Nächster Hinweis
          </Button>
        ) : (
          <Button icon={done ? 'check' : 'shield'} disabled={done} onClick={onDone}>
            {done ? 'Sicherheitshinweise verstanden' : 'Verstanden'}
          </Button>
        )}
      </div>
    </div>
  )
}

function DoorsScene({ done, onDone }: SceneProps) {
  const [closing, setClosing] = useState(false)
  return (
    <div>
      <div className="relative mx-auto h-44 max-w-md overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-[#dfe6f0] to-[#b9c3d1]">
        <div className="absolute inset-y-4 left-1/2 w-28 -translate-x-1/2 rounded-[18px] bg-ink-900/90" />
        <motion.div
          className="absolute inset-y-4 w-28 rounded-[18px] border-2 border-[#9aa6b6] bg-gradient-to-r from-[#eef2f7] to-[#cfd7e2]"
          initial={{ left: '78%', x: '-50%' }}
          animate={{ left: closing || done ? '50%' : '78%', x: '-50%' }}
          transition={{ duration: 1.8, ease: 'easeInOut' }}
          onAnimationComplete={() => {
            if (closing && !done) onDone()
          }}
        >
          <div className="absolute left-1/2 top-6 h-8 w-8 -translate-x-1/2 rounded-full border-2 border-[#9aa6b6] bg-ink-700/50" />
          <div className="absolute bottom-8 left-1/2 h-2 w-14 -translate-x-1/2 rounded bg-[#9aa6b6]" />
        </motion.div>
        {done && <div className="absolute bottom-2 right-3 rounded bg-ok px-2 py-0.5 font-mono text-[10px] font-bold text-ink-950">ARMED</div>}
      </div>
      <div className="mt-4 rounded-xl border border-line bg-black/30 p-4 font-mono text-[12.5px] text-fg-muted">
        {done ? (
          <>
            <span className="text-ok">✓</span> „Cabin crew, doors in flight, arm slides and cross-check.“
            <br />
            <span className="text-ok">✓</span> Türen geschlossen · Notrutschen scharf · Kabine startklar
          </>
        ) : (
          'Alle Passagiere sind an Bord. Die Passagierliste stimmt mit dem Ladeplan überein.'
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant={done ? 'secondary' : 'primary'} icon={done ? 'check' : 'door'} disabled={done || closing} onClick={() => setClosing(true)}>
          {done ? 'Türen geschlossen' : closing ? 'Türen werden geschlossen …' : 'Türen schließen'}
        </Button>
        {done && <Badge tone="ok">Startfreigabe erteilt</Badge>}
      </div>
    </div>
  )
}
