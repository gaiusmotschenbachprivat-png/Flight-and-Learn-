// FlightPlanner screen: airport selection, schedule, aircraft and the computed route briefing.
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo } from 'react'
import { useApp } from '../../store/appStore'
import { AIRCRAFT_LIST, AIRCRAFT, rangeOk } from '../../data/aircraft'
import { AirportSearch } from './AirportSearch'
import { AirportDatabase } from '../../data/airportDatabase'
import { createPlan, defaultDeparture, validateSelection } from '../../sim/FlightPlanner'
import type { FlightSimulationEngine } from '../../sim/FlightSimulationEngine'
import { NM, distance } from '../../lib/geo'
import { dayShift, formatDiff, formatDuration, formatLocalDate, formatLocalTime, formatOffset, tzOffsetMinutes } from '../../lib/time'
import { Badge, Button, Eyebrow, Stat, cx } from '../../components/ui'
import { Icon } from '../../components/Icon'

export function FlightPlannerScreen({ previewEngine }: { previewEngine: FlightSimulationEngine | null }) {
  const draft = useApp((s) => s.draft)
  const setDraft = useApp((s) => s.setDraft)
  const confirmPlan = useApp((s) => s.confirmPlan)
  const { origin, destination, aircraftId, date, time } = draft

  // Default schedule once an origin exists.
  useEffect(() => {
    if (origin && (!date || !time)) setDraft(defaultDeparture(origin))
  }, [origin, date, time, setDraft])

  const validation = useMemo(() => validateSelection(origin, destination, aircraftId), [origin, destination, aircraftId])
  const km = origin && destination ? distance(origin, destination) / 1000 : 0

  const book = () => {
    if (!origin || !destination || !validation.ok) return
    confirmPlan(createPlan(origin, destination, aircraftId, date, time))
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
          <Eyebrow>Flugplanung</Eyebrow>
          <h1 className="mt-1.5 text-[26px] font-semibold leading-tight tracking-tight">Wohin geht die Reise?</h1>
          <p className="mt-1.5 text-[13.5px] text-fg-muted">
            {`Wähle aus ${AirportDatabase.count.toLocaleString('de-DE')} Verkehrsflughäfen weltweit – Route, Flugzeit und Zeitzonen werden automatisch berechnet.`}
          </p>

          <div className="mt-5 space-y-3">
            <AirportSearch label="Von" role="dep" value={origin} exclude={destination} onChange={(a) => setDraft({ origin: a, ...(a ? defaultDeparture(a) : {}) })} />
            <div className="relative flex justify-center">
              <div className="hairline absolute inset-x-0 top-1/2" />
              <button
                type="button"
                className="relative grid h-8 w-8 place-items-center rounded-full border border-line bg-ink-850 text-fg-muted transition-colors hover:text-white disabled:opacity-40"
                onClick={() => setDraft({ origin: destination, destination: origin, ...(destination ? defaultDeparture(destination) : {}) })}
                disabled={!origin && !destination}
                aria-label="Flughäfen tauschen"
              >
                <Icon name="swap" size={15} className="rotate-90" />
              </button>
            </div>
            <AirportSearch label="Nach" role="arr" value={destination} exclude={origin} onChange={(a) => setDraft({ destination: a })} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="eyebrow mb-1.5 block">Abflugdatum</span>
              <input type="date" className="field" value={date} disabled={!origin} onChange={(e) => setDraft({ date: e.target.value })} />
            </label>
            <label className="block">
              <span className="eyebrow mb-1.5 block">Abflugzeit (lokal)</span>
              <input type="time" className="field" value={time} disabled={!origin} onChange={(e) => setDraft({ time: e.target.value })} />
            </label>
          </div>
          {origin && (
            <div className="mt-1.5 text-[11.5px] text-fg-dim">
              Ortszeit {origin.city || origin.iata} · {origin.timezone} · {formatOffset(tzOffsetMinutes(origin.timezone, Date.now()))}
            </div>
          )}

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
            Flug buchen & zum Check-in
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
  const offO = tzOffsetMinutes(o.timezone, plan.departureUtc)
  const offD = tzOffsetMinutes(d.timezone, s.arrivalUtc)
  const shift = dayShift(plan.departureUtc, o.timezone, s.arrivalUtc, d.timezone)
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
          <span className="text-[11px] text-fg-muted">{formatDuration(s.airTime)}</span>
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
        <Stat label="Abflug (lokal)" value={formatLocalTime(plan.departureUtc, o.timezone)} sub={`${formatLocalDate(plan.departureUtc, o.timezone)} · ${formatOffset(offO)}`} />
        <Stat
          label="Ankunft (lokal)"
          value={
            <>
              {formatLocalTime(s.arrivalUtc, d.timezone)}
              {shift !== 0 && <sup className="ml-0.5 text-[11px] text-warn">{shift > 0 ? `+${shift}` : shift}</sup>}
            </>
          }
          sub={`${formatLocalDate(s.arrivalUtc, d.timezone)} · ${formatOffset(offD)}`}
        />
        <Stat label="Großkreisdistanz" value={Math.round(s.gcKm).toLocaleString('de-DE')} unit="km" sub={`${Math.round((s.gcKm * 1000) / NM).toLocaleString('de-DE')} NM`} />
        <Stat label="Zeitverschiebung" value={formatDiff(offD - offO)} sub={`${o.iata} → ${d.iata}`} />
        <Stat label="Flugzeit (Air)" value={formatDuration(s.airTime, true)} unit="h" sub="Abheben bis Aufsetzen" />
        <Stat label="Blockzeit" value={formatDuration(s.blockTime, true)} unit="h" sub="Gate bis Gate" />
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
