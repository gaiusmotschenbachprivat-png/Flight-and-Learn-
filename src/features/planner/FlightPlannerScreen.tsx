// FlightPlanner screen: airport selection, schedule, aircraft and the computed route briefing.
import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { useApp } from '../../store/appStore'
import { AIRCRAFT_LIST, AIRCRAFT, rangeOk } from '../../data/aircraft'
import { AirportSearch } from './AirportSearch'
import { AirportDatabase } from '../../data/airportDatabase'
import { createPlanNow, validateSelection } from '../../sim/FlightPlanner'
import { findStudyRoutes } from '../../sim/studyRoutes'
import type { FlightSimulationEngine } from '../../sim/FlightSimulationEngine'
import { NM, distance } from '../../lib/geo'
import { dayShift, formatDiff, formatDuration, formatLocalTime, tzOffsetMinutes } from '../../lib/time'
import { Badge, Button, Eyebrow, Stat, cx } from '../../components/ui'
import { Icon } from '../../components/Icon'

export function FlightPlannerScreen({ previewEngine }: { previewEngine: FlightSimulationEngine | null }) {
  const draft = useApp((s) => s.draft)
  const setDraft = useApp((s) => s.setDraft)
  const confirmPlan = useApp((s) => s.confirmPlan)
  const { origin, destination, aircraftId } = draft

  const validation = useMemo(() => validateSelection(origin, destination, aircraftId), [origin, destination, aircraftId])
  const km = origin && destination ? distance(origin, destination) / 1000 : 0

  const book = () => {
    if (!origin || !destination || !validation.ok) return
    confirmPlan(createPlanNow(origin, destination, aircraftId))
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col gap-4 p-3 sm:p-5 lg:flex-row lg:items-start">
        <motion.section
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="panel w-full shrink-0 p-4 sm:p-6 lg:w-[460px]"
        >
          <Eyebrow>Lernflug planen</Eyebrow>
          <h1 className="mt-1.5 text-[26px] font-semibold leading-tight tracking-tight">Wie lange willst du lernen?</h1>
          <p className="mt-1.5 text-[13.5px] text-fg-muted">
            {`Deine Lernzeit ist so lang wie der Flug. Wähle Start und Ziel aus ${AirportDatabase.count.toLocaleString('de-DE')} Flughäfen – oder lass dir passende Ziele für deine Wunsch-Lernzeit vorschlagen.`}
          </p>

          <div className="mt-5 space-y-3">
            <AirportSearch label="Von" role="dep" value={origin} exclude={destination} onChange={(a) => setDraft({ origin: a })} />
            <div className="relative flex justify-center">
              <div className="hairline absolute inset-x-0 top-1/2" />
              <button
                type="button"
                className="relative grid h-8 w-8 place-items-center rounded-full border border-line bg-ink-850 text-fg-muted transition-colors hover:text-white disabled:opacity-40"
                onClick={() => setDraft({ origin: destination, destination: origin })}
                disabled={!origin && !destination}
                aria-label="Flughäfen tauschen"
              >
                <Icon name="swap" size={15} className="rotate-90" />
              </button>
            </div>
            <AirportSearch label="Nach" role="arr" value={destination} exclude={origin} onChange={(a) => setDraft({ destination: a })} />
          </div>

          {origin && <StudyTimePicker key={origin.iata + aircraftId} />}

          <div className="mt-5">
            <div className="eyebrow mb-2 flex items-center justify-between">
              <span>Flugzeug</span>
              <span className="normal-case tracking-normal text-fg-dim">{AIRCRAFT[aircraftId].engineType}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {AIRCRAFT_LIST.map((a) => {
                const ok = !km || rangeOk(a.id, km)
                const sel = a.id === aircraftId
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setDraft({ aircraftId: a.id })}
                    className={cx(
                      'relative rounded-xl border p-2.5 text-left transition-all',
                      sel ? 'border-accent/60 bg-accent-soft shadow-[0_0_0_3px_rgba(94,168,255,0.12)]' : 'border-line bg-black/25 hover:border-line-strong',
                      !ok && 'opacity-45',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-dim">{a.manufacturer}</span>
                      {sel && <Icon name="check" size={13} className="text-accent" strokeWidth={2.4} />}
                    </div>
                    <div className="mt-0.5 font-mono text-[17px] font-semibold text-white">{a.id}</div>
                    <div className="mt-0.5 truncate text-[11px] text-fg-muted">{a.name.replace(/^(Airbus|Boeing) /, '')}</div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-fg-dim">
                      <span>{(a.rangeKm / 1000).toFixed(1)}k km</span>·<span>M{a.cruiseMach.toFixed(2)}</span>
                    </div>
                    {!ok && <span className="absolute right-2 top-7 text-[10px] font-semibold text-bad">Reichweite</span>}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-fg-dim">{AIRCRAFT[aircraftId].description}</p>
          </div>

          <AnimatePresence>
            {(validation.errors.length > 0 && (origin || destination)) || validation.warnings.length > 0 ? (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-4 space-y-1.5 overflow-hidden">
                {(origin || destination) &&
                  validation.errors.map((e) => (
                    <div key={e} className="flex items-start gap-2 rounded-lg border border-bad/25 bg-bad/[0.07] px-3 py-2 text-[12.5px] text-bad">
                      <Icon name="alert" size={15} className="mt-px shrink-0" /> {e}
                    </div>
                  ))}
                {validation.warnings.map((e) => (
                  <div key={e} className="flex items-start gap-2 rounded-lg border border-warn/25 bg-warn/[0.07] px-3 py-2 text-[12.5px] text-warn">
                    <Icon name="info" size={15} className="mt-px shrink-0" /> {e}
                  </div>
                ))}
              </motion.div>
            ) : null}
          </AnimatePresence>

          <Button size="lg" className="mt-5 w-full" iconRight="arrowRight" disabled={!validation.ok || !previewEngine} onClick={book}>
            Ticket ausstellen
          </Button>
        </motion.section>

        <div className="hidden flex-1 lg:block" />

        <AnimatePresence>
          {previewEngine && origin && destination && (
            <motion.aside
              key={previewEngine.plan.id.replace('-preview', '')}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="w-full lg:w-[380px] lg:shrink-0"
            >
              <RouteBriefing engine={previewEngine} km={km} />
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function RouteBriefing({ engine, km }: { engine: FlightSimulationEngine; km: number }) {
  const { plan, route } = engine
  const s = engine.summary
  const o = plan.origin
  const d = plan.destination
  const startUtc = Date.now()
  const landUtc = startUtc + s.studyTime * 1000
  const offO = tzOffsetMinutes(o.timezone, startUtc)
  const offD = tzOffsetMinutes(d.timezone, landUtc)
  const shift = dayShift(startUtc, o.timezone, landUtc, d.timezone)
  const fl = (a: number) => (a >= 18000 ? `FL${a / 100}` : `${a.toLocaleString('de-DE')} ft`)

  return (
    <div className="panel p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <Eyebrow>Routen-Briefing</Eyebrow>
        <Badge tone="accent">{plan.flightNumber}</Badge>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <div className="font-mono text-3xl font-semibold tracking-tight">{o.iata}</div>
          <div className="max-w-[120px] truncate text-[12px] text-fg-muted">{o.city || o.name}</div>
        </div>
        <div className="mb-2 flex flex-1 flex-col items-center">
          <span className="text-[11px] text-fg-muted">{formatDuration(s.studyTime)}</span>
          <div className="relative my-1 h-px w-full bg-gradient-to-r from-accent/20 via-accent to-accent/20">
            <Icon name="plane" size={16} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 text-white" />
          </div>
          <span className="font-mono text-[11px] text-fg-dim">{Math.round(km).toLocaleString('de-DE')} km</span>
        </div>
        <div className="text-right">
          <div className="font-mono text-3xl font-semibold tracking-tight">{d.iata}</div>
          <div className="ml-auto max-w-[120px] truncate text-[12px] text-fg-muted">{d.city || d.name}</div>
        </div>
      </div>

      <div className="hairline my-4" />

      <div className="grid grid-cols-2 gap-x-4 gap-y-4">
        <div className="col-span-2 rounded-xl border border-accent/30 bg-accent-soft/60 p-3">
          <Stat label="Deine Lernzeit" value={formatDuration(s.studyTime)} sub="vom Startlauf bis zur Landung – Pausen jederzeit möglich" size="lg" />
        </div>
        <Stat
          label={`Landung ${d.iata}`}
          value={
            <>
              {formatLocalTime(landUtc, d.timezone)}
              {shift !== 0 && <sup className="ml-0.5 text-[11px] text-warn">{shift > 0 ? `+${shift}` : shift}</sup>}
            </>
          }
          sub="Ortszeit, bei Start jetzt"
        />
        <Stat label="Großkreisdistanz" value={Math.round(s.gcKm).toLocaleString('de-DE')} unit="km" sub={`${Math.round((s.gcKm * 1000) / NM).toLocaleString('de-DE')} NM`} />
        <Stat label="Zeitverschiebung" value={formatDiff(offD - offO)} sub={`${o.iata} → ${d.iata}`} />
        <Stat label="Reiseflughöhe" value={fl(s.cruiseAltFt)} sub={s.finalCruiseAltFt !== s.cruiseAltFt ? `Step Climb auf ${fl(s.finalCruiseAltFt)}` : 'Semicircular Rule'} />
        <Stat label="Anfangskurs" value={`${Math.round(route.initialCourse).toString().padStart(3, '0')}°`} sub={`Endkurs ${Math.round(route.finalCourse).toString().padStart(3, '0')}°`} />
      </div>

      <div className="hairline my-4" />

      <div className="grid grid-cols-2 gap-3 text-[12px]">
        <div className="panel-flat p-2.5">
          <div className="eyebrow">Startbahn</div>
          <div className="mt-1 font-mono text-[15px] text-white">{route.depRunway.ident}</div>
          <div className="text-fg-dim">{Math.round(route.depRunway.lengthM).toLocaleString('de-DE')} m{route.depRunway.synthetic ? ' · geschätzt' : ''}</div>
        </div>
        <div className="panel-flat p-2.5">
          <div className="eyebrow">Landebahn</div>
          <div className="mt-1 font-mono text-[15px] text-white">{route.arrRunway.ident}</div>
          <div className="text-fg-dim">{Math.round(route.arrRunway.lengthM).toLocaleString('de-DE')} m{route.arrRunway.synthetic ? ' · geschätzt' : ''}</div>
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-fg-dim">
        Berechnet aus Großkreisroute, Pistengeometrie und den Leistungsdaten der {engine.spec.name}. Ohne Wind, ohne Live-Daten.
      </p>
    </div>
  )
}

const DURATIONS = [
  { s: 25 * 60, label: '25 min' },
  { s: 45 * 60, label: '45 min' },
  { s: 60 * 60, label: '1 h' },
  { s: 90 * 60, label: '1,5 h' },
  { s: 120 * 60, label: '2 h' },
  { s: 180 * 60, label: '3 h' },
]

/** Suggests destinations whose flight time matches the desired study time. */
function StudyTimePicker() {
  const draft = useApp((s) => s.draft)
  const setDraft = useApp((s) => s.setDraft)
  const [target, setTarget] = useState<number | null>(null)
  const routes = useMemo(() => (target && draft.origin ? findStudyRoutes(draft.origin, draft.aircraftId, target) : []), [target, draft.origin, draft.aircraftId])
  return (
    <div className="mt-4 rounded-xl border border-line bg-black/20 p-3">
      <div className="eyebrow mb-2 flex items-center gap-1.5">
        <Icon name="clock" size={13} /> Ziel nach Lernzeit vorschlagen
      </div>
      <div className="flex flex-wrap gap-1.5">
        {DURATIONS.map((d) => (
          <button
            key={d.s}
            type="button"
            onClick={() => setTarget(target === d.s ? null : d.s)}
            className={cx(
              'h-8 rounded-lg border px-3 font-mono text-[12.5px] font-semibold transition-colors',
              target === d.s ? 'border-accent/60 bg-accent-strong text-white' : 'border-line bg-white/[0.03] text-fg-muted hover:text-white',
            )}
          >
            {d.label}
          </button>
        ))}
      </div>
      <AnimatePresence initial={false}>
        {target && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            {routes.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-fg-dim">Keine passenden Ziele mit diesem Flugzeug gefunden – probier ein anderes Flugzeug oder eine andere Dauer.</p>
            ) : (
              <div className="mt-3 grid gap-1.5">
                {routes.map((r) => {
                  const sel = draft.destination?.iata === r.destination.iata
                  return (
                    <button
                      key={r.destination.iata}
                      type="button"
                      onClick={() => setDraft({ destination: r.destination })}
                      className={cx(
                        'flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors',
                        sel ? 'border-accent/60 bg-accent-soft' : 'border-line bg-white/[0.02] hover:border-line-strong hover:bg-white/[0.05]',
                      )}
                    >
                      <span className="w-10 font-mono text-[13px] font-semibold text-white">{r.destination.iata}</span>
                      <span className="min-w-0 flex-1 truncate text-[12.5px] text-fg-muted">
                        {r.destination.city || r.destination.name}, {r.destination.country}
                      </span>
                      <span className="font-mono text-[12px] text-accent">{formatDuration(r.studyS)}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
