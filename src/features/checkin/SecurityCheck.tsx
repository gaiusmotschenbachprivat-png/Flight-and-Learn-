// Interactive security screening: prepare trays → X-ray → body scanner.
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../store/appStore'
import { Badge, Button, Panel, cx } from '../../components/ui'
import { Icon, type IconName } from '../../components/Icon'
import { StepHeader } from './CheckInSystem'

type Where = 'bag' | 'tray' | 'bin' | 'body'
interface Item {
  id: string
  label: string
  icon: IconName
  correct: Where
  hint: string
}

const ITEMS: Item[] = [
  { id: 'laptop', label: 'Laptop', icon: 'laptop', correct: 'tray', hint: 'Große Elektronik muss separat in eine Wanne.' },
  { id: 'liquids', label: 'Flüssigkeitsbeutel (1 L, je ≤100 ml)', icon: 'droplet', correct: 'tray', hint: 'Der transparente 1-Liter-Beutel wird separat kontrolliert.' },
  { id: 'bottle', label: 'Wasserflasche 500 ml', icon: 'bottle', correct: 'bin', hint: 'Flüssigkeiten über 100 ml sind nicht erlaubt – entsorgen.' },
  { id: 'phone', label: 'Smartphone', icon: 'phone', correct: 'tray', hint: 'Taschen leeren: Smartphone in die Wanne.' },
  { id: 'keys', label: 'Schlüssel & Geldbörse', icon: 'key', correct: 'tray', hint: 'Metallgegenstände lösen den Scanner aus.' },
  { id: 'belt', label: 'Gürtel mit Metallschnalle', icon: 'belt', correct: 'tray', hint: 'Gürtel ablegen – die Schnalle löst Alarm aus.' },
  { id: 'jacket', label: 'Jacke', icon: 'jacket', correct: 'tray', hint: 'Jacken und Mäntel werden geröntgt.' },
  { id: 'book', label: 'Buch', icon: 'layers', correct: 'bag', hint: 'Bücher dürfen im Handgepäck bleiben.' },
]

const WHERE: { value: Where; label: string }[] = [
  { value: 'bag', label: 'Im Handgepäck' },
  { value: 'body', label: 'Am Körper' },
  { value: 'tray', label: 'In die Wanne' },
  { value: 'bin', label: 'Entsorgen' },
]

export function SecurityCheck({ onDone }: { onDone: () => void }) {
  const cleared = useApp((s) => s.securityCleared)
  const setCleared = useApp((s) => s.setSecurityCleared)
  const [placement, setPlacement] = useState<Record<string, Where>>(() =>
    Object.fromEntries(ITEMS.map((i) => [i.id, i.id === 'belt' || i.id === 'jacket' || i.id === 'phone' || i.id === 'keys' ? 'body' : 'bag'])),
  )
  const [stage, setStage] = useState<'prepare' | 'xray' | 'xrayFail' | 'body' | 'scanning' | 'bodyFail' | 'cleared'>(cleared ? 'cleared' : 'prepare')
  const [findings, setFindings] = useState<Item[]>([])

  const xrayProblems: Item[] = [
    ...ITEMS.filter((i) => (i.correct === 'tray' || i.correct === 'bin') && placement[i.id] === 'bag'),
    ...ITEMS.filter((i) => i.correct !== 'bin' && placement[i.id] === 'bin').map((i) => ({ ...i, hint: 'ist erlaubt und muss nicht entsorgt werden.' })),
  ]
  const bodyProblems = ITEMS.filter((i) => ['belt', 'keys', 'phone', 'jacket'].includes(i.id) && placement[i.id] === 'body')

  const startXray = () => {
    setStage('xray')
    window.setTimeout(() => {
      if (xrayProblems.length) {
        setFindings(xrayProblems)
        setStage('xrayFail')
      } else setStage('body')
    }, 3200)
  }

  const finishBodyScan = () => {
    if (bodyProblems.length) {
      setFindings(bodyProblems)
      setStage('bodyFail')
    } else {
      setStage('cleared')
      setCleared(true)
    }
  }

  return (
    <Panel className="p-5 sm:p-7">
      <StepHeader eyebrow="Schritt 4 von 5" title="Sicherheitskontrolle">
        Bereite dein Handgepäck für die Röntgenkontrolle vor und gehe anschließend durch den Körperscanner.
      </StepHeader>

      <div className="mb-5 flex items-center gap-2 text-[12px]">
        {['Vorbereiten', 'Röntgen', 'Körperscanner', 'Freigabe'].map((l, i) => {
          const idx = { prepare: 0, xray: 1, xrayFail: 1, body: 2, scanning: 2, bodyFail: 2, cleared: 3 }[stage]
          return (
            <div key={l} className="flex items-center gap-2">
              {i > 0 && <span className={cx('h-px w-5 sm:w-10', i <= idx ? 'bg-accent' : 'bg-line')} />}
              <span className={cx('rounded-full px-2.5 py-1', i === idx ? 'bg-accent-soft text-white' : i < idx ? 'text-accent' : 'text-fg-dim')}>{l}</span>
            </div>
          )
        })}
      </div>

      <AnimatePresence mode="wait">
        {(stage === 'prepare' || stage === 'xrayFail') && (
          <motion.div key="prep" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {stage === 'xrayFail' && (
              <div className="mb-4 rounded-xl border border-bad/30 bg-bad/[0.07] p-4 text-[13px] text-bad">
                <div className="flex items-center gap-2 font-semibold">
                  <Icon name="alert" size={16} /> Nachkontrolle erforderlich
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-bad/90">
                  {findings.map((f) => (
                    <li key={f.id}>
                      {f.label}: {f.hint}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid gap-2.5 md:grid-cols-2">
              {ITEMS.map((it) => (
                <div key={it.id} className="panel-flat flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-white/[0.03] text-accent">
                      <Icon name={it.icon} size={18} />
                    </span>
                    <span className="text-[13px] leading-tight">{it.label}</span>
                  </div>
                  <select
                    className="field !w-full !py-1.5 !text-[12.5px] sm:!w-40"
                    value={placement[it.id]}
                    onChange={(e) => setPlacement({ ...placement, [it.id]: e.target.value as Where })}
                    aria-label={`Ablage für ${it.label}`}
                  >
                    {WHERE.filter((w) => w.value !== 'body' || ['belt', 'jacket', 'phone', 'keys'].includes(it.id)).map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] text-fg-dim">
                Wannen: {Object.values(placement).filter((p) => p === 'tray').length} Gegenstände · Handgepäck läuft separat durch den Scanner.
              </p>
              <Button size="lg" icon="scan" onClick={startXray}>
                Wannen aufs Band legen
              </Button>
            </div>
          </motion.div>
        )}

        {stage === 'xray' && (
          <motion.div key="xray" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <XRay placement={placement} />
          </motion.div>
        )}

        {(stage === 'body' || stage === 'scanning' || stage === 'bodyFail') && (
          <motion.div key="body" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid items-center gap-6 md:grid-cols-[1fr_1.1fr]">
            <BodyScanner scanning={stage === 'scanning'} alarm={stage === 'bodyFail'} />
            <div>
              <Badge tone={stage === 'bodyFail' ? 'bad' : 'ok'}>{stage === 'bodyFail' ? 'Alarm' : 'Handgepäck freigegeben'}</Badge>
              {stage === 'bodyFail' ? (
                <>
                  <h3 className="mt-3 text-lg font-semibold">Der Scanner hat Metall erkannt</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-fg-muted">
                    {findings.map((f) => (
                      <li key={f.id}>{f.hint}</li>
                    ))}
                  </ul>
                  <Button className="mt-5" variant="secondary" icon="chevronLeft" onClick={() => setStage('prepare')}>
                    Gegenstände ablegen
                  </Button>
                </>
              ) : (
                <>
                  <h3 className="mt-3 text-lg font-semibold">Körperscanner</h3>
                  <p className="mt-2 text-[13px] text-fg-muted">Stelle dich in den Scanner, hebe die Arme und halte still. Halte die Taste gedrückt, bis der Scan abgeschlossen ist.</p>
                  <HoldButton
                    disabled={false}
                    onStart={() => setStage('scanning')}
                    onCancel={() => setStage('body')}
                    onComplete={finishBodyScan}
                  />
                </>
              )}
            </div>
          </motion.div>
        )}

        {stage === 'cleared' && (
          <motion.div key="ok" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="py-6 text-center">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-ok/40 bg-ok/10 text-ok">
              <Icon name="shield" size={30} />
            </motion.div>
            <h3 className="mt-4 text-xl font-semibold">Sicherheitskontrolle bestanden</h3>
            <p className="mt-1.5 text-[13px] text-fg-muted">Bitte packe deine Gegenstände wieder ein. Deine Bordkarte ist bereit.</p>
            <Button size="lg" className="mt-6" iconRight="arrowRight" onClick={onDone}>
              Bordkarte anzeigen
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  )
}

function XRay({ placement }: { placement: Record<string, Where> }) {
  const trays = [
    { label: 'Handgepäck', icons: ITEMS.filter((i) => placement[i.id] === 'bag').map((i) => i.icon).concat(['bag']) },
    { label: 'Wanne 1', icons: ITEMS.filter((i) => placement[i.id] === 'tray').slice(0, 3).map((i) => i.icon) },
    { label: 'Wanne 2', icons: ITEMS.filter((i) => placement[i.id] === 'tray').slice(3).map((i) => i.icon) },
  ].filter((t) => t.icons.length)
  return (
    <div>
      <div className="relative h-48 overflow-hidden rounded-2xl border border-line bg-[#03060c]">
        {/* scanner tunnel */}
        <div className="absolute inset-y-4 left-1/2 w-40 -translate-x-1/2 rounded-xl border border-accent/30 bg-gradient-to-b from-[#0b1d3a]/70 to-[#07142a]/70">
          <motion.div className="absolute inset-y-0 w-0.5 bg-accent shadow-[0_0_14px_#5ea8ff]" animate={{ left: ['0%', '100%', '0%'] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }} />
          <div className="absolute -top-0.5 left-1/2 -translate-x-1/2 -translate-y-full rounded bg-accent-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-accent">X-Ray</div>
        </div>
        {trays.map((t, i) => (
          <motion.div
            key={t.label}
            className="absolute bottom-6 flex h-20 w-36 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04]"
            initial={{ x: -180 }}
            animate={{ x: 1100 }}
            transition={{ duration: 3, delay: i * 0.45, ease: 'linear' }}
            style={{ mixBlendMode: 'screen' }}
          >
            {t.icons.map((ic, k) => (
              <Icon key={k} name={ic} size={22} className="text-[#ff9b4a] drop-shadow-[0_0_6px_rgba(255,155,74,0.8)]" />
            ))}
            <span className="absolute -bottom-5 text-[10px] text-fg-dim">{t.label}</span>
          </motion.div>
        ))}
        <div className="absolute inset-x-0 bottom-3 h-2 bg-[repeating-linear-gradient(90deg,#1b2742_0_14px,#111a2e_14px_28px)]" />
      </div>
      <p className="mt-3 text-center text-[13px] text-fg-muted">Röntgenbilder werden ausgewertet …</p>
    </div>
  )
}

function BodyScanner({ scanning, alarm }: { scanning: boolean; alarm: boolean }) {
  return (
    <div className={cx('relative mx-auto h-64 w-48 overflow-hidden rounded-[28px] border-2 bg-gradient-to-b from-[#0a1830] to-[#050b17]', alarm ? 'border-bad/60' : 'border-accent/40')}>
      <svg viewBox="0 0 100 200" className={cx('absolute inset-0 m-auto h-[86%]', alarm ? 'text-bad/70' : 'text-accent/60')} fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle cx="50" cy="24" r="12" />
        <path d="M50 36v70M50 50 22 22M50 50l28-28M50 106l-18 70M50 106l18 70" />
      </svg>
      {scanning && <motion.div className="absolute inset-x-0 h-10 bg-gradient-to-b from-transparent via-accent/40 to-transparent" animate={{ top: ['-10%', '100%'] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }} />}
      {alarm && <motion.div className="absolute inset-0 bg-bad/20" animate={{ opacity: [0, 1, 0] }} transition={{ duration: 0.7, repeat: Infinity }} />}
    </div>
  )
}

function HoldButton({ onStart, onCancel, onComplete, disabled }: { onStart: () => void; onCancel: () => void; onComplete: () => void; disabled: boolean }) {
  const [progress, setProgress] = useState(0)
  const raf = useRef(0)
  const start = useRef(0)
  const holding = useRef(false)
  const DURATION = 2200

  const tick = () => {
    if (!holding.current) return
    const p = Math.min(1, (performance.now() - start.current) / DURATION)
    setProgress(p)
    if (p >= 1) {
      holding.current = false
      onComplete()
      return
    }
    raf.current = requestAnimationFrame(tick)
  }
  const down = () => {
    if (disabled) return
    holding.current = true
    start.current = performance.now()
    onStart()
    raf.current = requestAnimationFrame(tick)
  }
  const up = () => {
    if (!holding.current) return
    holding.current = false
    cancelAnimationFrame(raf.current)
    if (progress < 1) {
      setProgress(0)
      onCancel()
    }
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  return (
    <button
      type="button"
      onPointerDown={down}
      onPointerUp={up}
      onPointerLeave={up}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !holding.current) {
          e.preventDefault()
          down()
        }
      }}
      onKeyUp={up}
      className="relative mt-5 h-12 w-full overflow-hidden rounded-xl border border-accent/40 bg-accent-soft text-[14px] font-medium text-white select-none sm:w-72"
    >
      <span className="absolute inset-y-0 left-0 bg-accent/40" style={{ width: `${progress * 100}%` }} />
      <span className="relative flex items-center justify-center gap-2">
        <Icon name="scan" size={17} /> {progress > 0 ? `Scan läuft … ${Math.round(progress * 100)} %` : 'Gedrückt halten zum Scannen'}
      </span>
    </button>
  )
}
