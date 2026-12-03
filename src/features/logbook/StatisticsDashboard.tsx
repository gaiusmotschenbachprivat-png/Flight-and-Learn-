// StatisticsDashboard + FlightHistory: personal logbook persisted in LocalStorage.
import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { computeStatistics, useHistory, type FlightRecord } from '../../store/historyStore'
import { useApp } from '../../store/appStore'
import { AIRCRAFT, CABIN_SHORT } from '../../data/aircraft'
import { formatDuration, formatLocalDate, formatLocalTime } from '../../lib/time'
import { Badge, Button, Eyebrow, Panel, Stat, cx } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { WorldMap } from '../../components/WorldMap'

export function StatisticsDashboard() {
  const flights = useHistory((s) => s.flights)
  const remove = useHistory((s) => s.remove)
  const clear = useHistory((s) => s.clear)
  const startReplay = useApp((s) => s.startReplay)
  const go = useApp((s) => s.go)
  const newJourney = useApp((s) => s.newJourney)
  const stats = useMemo(() => computeStatistics(flights), [flights])
  const [selected, setSelected] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const sel = flights.find((f) => f.id === selected) ?? null
  const earthLaps = stats.totalKm / 40075

  if (flights.length === 0) {
    return (
      <div className="grid h-full place-items-center p-4">
        <Panel className="max-w-md p-8 text-center" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-line bg-white/[0.03] text-accent">
            <Icon name="chart" size={26} />
          </div>
          <h1 className="mt-4 text-xl font-semibold">Dein Logbuch ist noch leer</h1>
          <p className="mt-2 text-[13.5px] text-fg-muted">Jeder abgeschlossene Lernflug wird automatisch lokal in deinem Browser gespeichert – mit Lernzeit, Strecke und besuchten Ländern.</p>
          <Button className="mt-6" icon="takeoff" onClick={() => go('plan')}>
            Ersten Flug planen
          </Button>
        </Panel>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-7xl space-y-4 p-3 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Eyebrow>Persönliches Logbuch</Eyebrow>
            <h1 className="mt-1 text-[28px] font-semibold tracking-tight">Deine Lernflüge</h1>
          </div>
          <Button icon="takeoff" onClick={newJourney}>
            Neuen Flug planen
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { l: 'Gesamte Lernzeit', v: formatDuration(stats.totalStudyS), s: `in ${stats.flights} Lernflügen` },
            { l: 'Gesamtstrecke', v: Math.round(stats.totalKm).toLocaleString('de-DE'), u: 'km', s: `${earthLaps.toFixed(2).replace('.', ',')}× um die Erde` },
            { l: 'Ø Lernzeit pro Flug', v: formatDuration(stats.flights ? stats.totalStudyS / stats.flights : 0), s: `${stats.airports.length} Flughäfen` },
            { l: 'Länder', v: String(stats.countries.length), s: stats.countries.slice(0, 3).map((c) => c.code).join(' · ') },
          ].map((k, i) => (
            <Panel key={k.l} className="p-4" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
              <Stat label={k.l} value={k.v} unit={k.u} sub={k.s} size="lg" />
            </Panel>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <Panel className="overflow-hidden p-0">
            <div className="flex items-center justify-between px-5 pt-4">
              <Eyebrow>Alle Routen</Eyebrow>
              <span className="text-[11.5px] text-fg-dim">Route anklicken für Details</span>
            </div>
            <WorldMap
              className="mt-2 block w-full"
              routes={flights.map((f) => ({ id: f.id, from: f.plan.origin, to: f.plan.destination, highlight: f.id === selected }))}
              onSelect={setSelected}
            />
          </Panel>
          <div className="grid gap-4">
            <Panel className="p-5">
              <Eyebrow>Flugzeugtypen</Eyebrow>
              <div className="mt-3 space-y-2.5">
                {stats.aircraft.map((a) => (
                  <div key={a.id}>
                    <div className="flex justify-between text-[12.5px]">
                      <span>{AIRCRAFT[a.id].name}</span>
                      <span className="font-mono text-fg-muted">{a.count}×</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${(a.count / stats.flights) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel className="p-5">
              <Eyebrow>Rekorde</Eyebrow>
              <div className="mt-3 grid grid-cols-2 gap-4">
                {stats.longest && <Stat size="sm" label="Längster Flug" value={`${stats.longest.plan.origin.iata}–${stats.longest.plan.destination.iata}`} sub={`${Math.round(stats.longest.distanceKm).toLocaleString('de-DE')} km`} />}
                {stats.shortest && <Stat size="sm" label="Kürzester Flug" value={`${stats.shortest.plan.origin.iata}–${stats.shortest.plan.destination.iata}`} sub={`${Math.round(stats.shortest.distanceKm).toLocaleString('de-DE')} km`} />}
              </div>
            </Panel>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="p-5">
            <Eyebrow>Besuchte Länder</Eyebrow>
            <div className="mt-3 flex flex-wrap gap-2">
              {stats.countries.map((c) => (
                <span key={c.code} className="inline-flex items-center gap-2 rounded-lg border border-line bg-white/[0.03] px-2.5 py-1.5 text-[12.5px]">
                  <span className="font-mono text-[11px] font-semibold text-accent">{c.code}</span>
                  {c.name}
                  <span className="text-fg-dim">{c.visits}</span>
                </span>
              ))}
            </div>
          </Panel>
          <Panel className="p-5">
            <Eyebrow>Angeflogene Flughäfen</Eyebrow>
            <div className="mt-3 flex flex-wrap gap-2">
              {stats.airports.map((a) => (
                <span key={a.iata} title={a.name} className="inline-flex items-center gap-2 rounded-lg border border-line bg-white/[0.03] px-2.5 py-1.5 text-[12.5px]">
                  <span className="font-mono font-semibold text-white">{a.iata}</span>
                  <span className="max-w-[140px] truncate text-fg-muted">{a.city || a.name}</span>
                  <span className="text-fg-dim">{a.visits}</span>
                </span>
              ))}
            </div>
          </Panel>
        </div>

        <Panel className="p-0">
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <Eyebrow>Flugverlauf</Eyebrow>
            {confirmClear ? (
              <div className="flex items-center gap-2 text-[12px]">
                <span className="text-fg-muted">Alle Flüge löschen?</span>
                <Button size="sm" variant="danger" onClick={() => { clear(); setConfirmClear(false) }}>
                  Löschen
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmClear(false)}>
                  Abbrechen
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="ghost" icon="trash" onClick={() => setConfirmClear(true)}>
                Verlauf leeren
              </Button>
            )}
          </div>
          <ul className="divide-y divide-line">
            {flights.map((f) => (
              <HistoryRow key={f.id} f={f} open={f.id === selected} onToggle={() => setSelected(f.id === selected ? null : f.id)} onReplay={() => startReplay(f.plan, f.id)} onRemove={() => remove(f.id)} />
            ))}
          </ul>
        </Panel>
        {sel && <div className="h-2" />}
      </div>
    </div>
  )
}

function HistoryRow({ f, open, onToggle, onReplay, onRemove }: { f: FlightRecord; open: boolean; onToggle: () => void; onReplay: () => void; onRemove: () => void }) {
  const o = f.plan.origin
  const d = f.plan.destination
  return (
    <li>
      <button onClick={onToggle} className={cx('grid w-full grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-white/[0.03]', open && 'bg-accent-soft/50')}>
        <div className="font-mono text-[15px] font-semibold">
          {o.iata} <span className="text-fg-dim">→</span> {d.iata}
        </div>
        <div className="min-w-0 text-[12.5px] text-fg-muted">
          <span className="truncate">
            {f.flightNumber} · {AIRCRAFT[f.aircraftId].name} · {formatLocalDate(f.departureUtc, o.timezone)}
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[12px] text-fg-muted">
          <span className="hidden sm:inline">{Math.round(f.distanceKm).toLocaleString('de-DE')} km</span>
          <span>{formatDuration(f.studyS ?? f.airTimeS, true)} h</span>
          <Icon name="chevronRight" size={15} className={cx('transition-transform', open && 'rotate-90')} />
        </div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid gap-4 px-5 pb-5 pt-1 sm:grid-cols-4">
              <Stat size="sm" label="Abflug" value={formatLocalTime(f.departureUtc, o.timezone)} sub={`${o.name} · RWY ${f.depRunway}`} />
              <Stat size="sm" label="Ankunft" value={formatLocalTime(f.arrivalUtc, d.timezone)} sub={`${d.name} · RWY ${f.arrRunway}`} />
              <Stat size="sm" label="Reiseflughöhe" value={`FL${Math.round(f.cruiseAltFt / 100)}`} sub={`Aufsetzen ${Math.round(Math.abs(f.touchdownVsFpm))} ft/min`} />
              <Stat size="sm" label="Passagier" value={f.seat} sub={`${f.passengerName} · ${CABIN_SHORT[f.cabin]}`} />
              <div className="flex flex-wrap gap-2 sm:col-span-4">
                <Badge tone="neutral">Abgeschlossen {new Date(f.completedAt).toLocaleDateString('de-DE')}</Badge>
                <div className="ml-auto flex gap-2">
                  <Button size="sm" variant="ghost" icon="trash" onClick={onRemove}>
                    Entfernen
                  </Button>
                  <Button size="sm" icon="play" onClick={onReplay}>
                    Flug erneut ansehen
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}
