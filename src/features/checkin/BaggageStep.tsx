// Baggage drop: carry-on, checked bags with weights, allowance rules and bag-tag printing.
import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { useApp } from '../../store/appStore'
import { BAGGAGE_RULES, CABIN_NAMES } from '../../data/aircraft'
import type { Bag } from '../../types'
import { Badge, Button, Panel, cx } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { StepHeader } from './CheckInSystem'
import { seededUnit } from '../../sim/FlightSimulationEngine'

const MAX_KG = 32
const EXTRA_PIECE_EUR = 75
const OVERWEIGHT_EUR = 60

function newTag(seed: string, i: number) {
  // IATA licence plate: leading 0 + 3-digit airline code + 6-digit serial
  return `0${'742'}${String(Math.floor(seededUnit(seed + i) * 1e6)).padStart(6, '0')}`
}

export function BaggageStep({ onDone }: { onDone: () => void }) {
  const plan = useApp((s) => s.plan)!
  const passenger = useApp((s) => s.passenger)!
  const existing = useApp((s) => s.baggage)
  const setBaggage = useApp((s) => s.setBaggage)
  const rules = BAGGAGE_RULES[passenger.cabin]
  const [carryOnKg, setCarryOnKg] = useState(existing?.carryOnKg ?? Math.min(7, rules.carryOnKg))
  const [personalItem, setPersonalItem] = useState(existing?.personalItem ?? true)
  const [bags, setBags] = useState<Bag[]>(existing?.checked ?? [{ id: 'b0', tag: newTag(plan.id, 0), weightKg: 18.5 }])
  const [phase, setPhase] = useState<'edit' | 'dropping' | 'done'>(existing?.confirmed ? 'done' : 'edit')

  const carryOk = carryOnKg <= rules.carryOnKg
  const extraPieces = Math.max(0, bags.length - rules.pieces)
  const overweight = bags.filter((b) => b.weightKg > rules.maxKg && b.weightKg <= MAX_KG).length
  const tooHeavy = bags.some((b) => b.weightKg > MAX_KG)
  const fee = extraPieces * EXTRA_PIECE_EUR + overweight * OVERWEIGHT_EUR
  const total = bags.reduce((a, b) => a + b.weightKg, 0)
  const valid = carryOk && !tooHeavy

  const addBag = () => {
    if (bags.length >= rules.pieces + 2) return
    const i = bags.length + Math.floor(Math.random() * 1000)
    setBags([...bags, { id: `b${i}`, tag: newTag(plan.id, i), weightKg: 15 }])
  }

  const drop = () => {
    setPhase('dropping')
    setBaggage({ carryOnKg, personalItem, checked: bags, confirmed: false })
    window.setTimeout(() => {
      setBaggage({ carryOnKg, personalItem, checked: bags, confirmed: true })
      setPhase('done')
    }, 1600 + bags.length * 500)
  }

  if (phase !== 'edit') {
    return (
      <Panel className="p-5 sm:p-7">
        <StepHeader eyebrow="Schritt 3 von 5 · Gepäckaufgabe" title={phase === 'done' ? 'Gepäck aufgegeben' : 'Gepäck wird aufgegeben …'}>
          {phase === 'done'
            ? `Dein Gepäck ist bis ${plan.destination.city || plan.destination.iata} (${plan.destination.iata}) durchgecheckt.`
            : 'Waage, Banderole und Förderband – einen Moment bitte.'}
        </StepHeader>
        {/* conveyor */}
        <div className="relative h-28 overflow-hidden rounded-2xl border border-line bg-black/30">
          <div className="absolute inset-x-0 bottom-6 h-3 bg-[repeating-linear-gradient(90deg,#1b2742_0_18px,#121b30_18px_36px)]" style={{ animation: phase === 'dropping' ? 'conveyor 0.6s linear infinite' : undefined }} />
          <style>{`@keyframes conveyor{from{background-position:0 0}to{background-position:36px 0}}`}</style>
          {bags.map((b, i) => (
            <motion.div
              key={b.id}
              className="absolute bottom-9 grid h-12 w-16 place-items-center rounded-lg border border-accent/40 bg-gradient-to-b from-ink-600 to-ink-800 text-accent"
              initial={{ x: -90 }}
              animate={{ x: phase === 'done' ? 900 : [-90, 120 + i * 80] }}
              transition={{ duration: phase === 'done' ? 1.4 : 1.2, delay: i * 0.35, ease: 'easeInOut' }}
            >
              <Icon name="bag" size={22} />
            </motion.div>
          ))}
          {bags.length === 0 && <div className="grid h-full place-items-center text-sm text-fg-muted">Nur Handgepäck – kein Aufgabegepäck.</div>}
        </div>
        <AnimatePresence>
          {phase === 'done' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-5">
              <div className="grid gap-3 sm:grid-cols-2">
                {bags.map((b, i) => (
                  <div key={b.id} className="relative overflow-hidden rounded-xl border border-line bg-[#f4f1e8] p-3 text-ink-900">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-widest text-ink-600">World Flight · Bag {i + 1}/{bags.length}</div>
                        <div className="font-mono text-4xl font-bold tracking-tight">{plan.destination.iata}</div>
                      </div>
                      <div className="text-right text-[11px] font-semibold">
                        {plan.flightNumber}
                        <br />
                        {b.weightKg.toFixed(1)} kg
                      </div>
                    </div>
                    <div className="mt-2 flex h-9 items-end gap-[2px]">
                      {b.tag.split('').flatMap((d, k) => [
                        <span key={`a${k}`} className="h-full bg-ink-950" style={{ width: 1 + (Number(d) % 3) }} />,
                        <span key={`b${k}`} className="h-full bg-ink-950" style={{ width: 1 + ((Number(d) + k) % 2) }} />,
                        <span key={`c${k}`} style={{ width: 2 + (k % 2) }} />,
                      ])}
                    </div>
                    <div className="mt-1 font-mono text-[11px] tracking-[0.25em]">{b.tag}</div>
                  </div>
                ))}
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <Button variant="ghost" icon="chevronLeft" onClick={() => setPhase('edit')}>
                  Gepäck ändern
                </Button>
                <Button size="lg" iconRight="arrowRight" onClick={onDone}>
                  Weiter zur Sicherheitskontrolle
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Panel>
    )
  }

  return (
    <Panel className="p-5 sm:p-7">
      <StepHeader eyebrow="Schritt 3 von 5" title="Gepäckaufgabe">
        Freigepäck {CABIN_NAMES[passenger.cabin]}: {rules.carryOnPieces}× Handgepäck bis {rules.carryOnKg} kg, {rules.pieces}× Aufgabegepäck bis {rules.maxKg} kg.
      </StepHeader>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel-flat p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-medium">
              <Icon name="bag" size={17} className="text-accent" /> Handgepäck
            </div>
            <Badge tone={carryOk ? 'ok' : 'bad'}>{carryOk ? 'Zulässig' : 'Zu schwer'}</Badge>
          </div>
          <WeightSlider value={carryOnKg} max={rules.carryOnKg + 8} limit={rules.carryOnKg} onChange={setCarryOnKg} />
          <p className="mt-2 text-[11.5px] text-fg-dim">Max. 55 × 40 × 23 cm. Flüssigkeiten nur in Behältern bis 100 ml im 1-Liter-Beutel.</p>
          <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-[13px]">
            <input type="checkbox" checked={personalItem} onChange={(e) => setPersonalItem(e.target.checked)} className="h-4 w-4 accent-[#5ea8ff]" />
            Persönlicher Gegenstand (Laptoptasche / Handtasche)
          </label>
          {!carryOk && <p className="mt-2 text-[12px] text-bad">Das Handgepäck überschreitet {rules.carryOnKg} kg – bitte umpacken oder als Aufgabegepäck aufgeben.</p>}
        </div>

        <div className="panel-flat p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-medium">
              <Icon name="layers" size={17} className="text-accent" /> Aufgabegepäck
            </div>
            <span className="font-mono text-[12px] text-fg-muted">
              {bags.length}/{rules.pieces} Stück · {total.toFixed(1)} kg
            </span>
          </div>
          <div className="mt-3 space-y-3">
            <AnimatePresence initial={false}>
              {bags.map((b, i) => (
                <motion.div key={b.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="rounded-lg border border-line px-3 py-2.5">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-fg-muted">
                        Koffer {i + 1}
                        {i >= rules.pieces && <span className="ml-2 text-warn">Zusatzgepäck</span>}
                        {b.weightKg > rules.maxKg && b.weightKg <= MAX_KG && <span className="ml-2 text-warn">Übergewicht</span>}
                      </span>
                      <button className="text-fg-dim hover:text-bad" onClick={() => setBags(bags.filter((x) => x.id !== b.id))} aria-label="Koffer entfernen">
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                    <WeightSlider value={b.weightKg} max={MAX_KG + 3} limit={rules.maxKg} hardLimit={MAX_KG} onChange={(v) => setBags(bags.map((x) => (x.id === b.id ? { ...x, weightKg: v } : x)))} />
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            <Button variant="secondary" size="sm" icon="plus" onClick={addBag} disabled={bags.length >= rules.pieces + 2}>
              Koffer hinzufügen
            </Button>
          </div>
        </div>
      </div>

      <div className={cx('mt-4 rounded-xl border px-4 py-3 text-[13px]', tooHeavy ? 'border-bad/30 bg-bad/[0.06] text-bad' : fee > 0 ? 'border-warn/30 bg-warn/[0.06] text-warn' : 'border-ok/25 bg-ok/[0.05] text-ok')}>
        {tooHeavy
          ? `Gepäckstücke über ${MAX_KG} kg sind aus Arbeitsschutzgründen nicht zulässig – bitte aufteilen.`
          : fee > 0
            ? `Freigepäck überschritten: ${extraPieces ? `${extraPieces} Zusatzstück(e)` : ''}${extraPieces && overweight ? ', ' : ''}${overweight ? `${overweight}× Übergewicht` : ''} – simulierte Gebühr ${fee} €.`
            : 'Alles innerhalb deines Freigepäcks.'}
      </div>

      <div className="mt-5 flex justify-end">
        <Button size="lg" icon="check" disabled={!valid} onClick={drop}>
          Gepäck bestätigen & aufgeben
        </Button>
      </div>
    </Panel>
  )
}

function WeightSlider({ value, max, limit, hardLimit, onChange }: { value: number; max: number; limit: number; hardLimit?: number; onChange: (v: number) => void }) {
  const fill = (value / max) * 100
  const tone = hardLimit && value > hardLimit ? 'text-bad' : value > limit ? 'text-warn' : 'text-fg'
  return (
    <div className="mt-3">
      <div className="flex items-baseline justify-between">
        <span className={cx('font-mono text-2xl font-medium tabular', tone)}>
          {value.toFixed(1)}
          <span className="ml-1 text-xs text-fg-muted">kg</span>
        </span>
        <span className="text-[11px] text-fg-dim">Limit {limit} kg</span>
      </div>
      <input
        type="range"
        className="slider mt-2"
        min={0.5}
        max={max}
        step={0.5}
        value={value}
        style={{ ['--fill' as string]: `${fill}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label="Gewicht in Kilogramm"
      />
    </div>
  )
}
