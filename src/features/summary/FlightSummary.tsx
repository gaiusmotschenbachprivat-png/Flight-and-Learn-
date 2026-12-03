// Post-flight summary.
import { motion } from 'framer-motion'
import { useApp } from '../../store/appStore'
import { useActiveEngine } from '../../store/simulation'
import { useHistory } from '../../store/historyStore'
import { AIRCRAFT, CABIN_NAMES } from '../../data/aircraft'
import { NM } from '../../lib/geo'
import { dayShift, formatDuration, formatLocalDate, formatLocalTime } from '../../lib/time'
import { Badge, Button, Eyebrow, Panel, Stat } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { WorldMap } from '../../components/WorldMap'
import { VerticalProfile } from '../flight/VerticalProfile'

export function FlightSummary() {
  const engine = useActiveEngine()
  const passenger = useApp((s) => s.passenger)
  const seat = useApp((s) => s.seat)
  const newJourney = useApp((s) => s.newJourney)
  const go = useApp((s) => s.go)
  const startReplay = useApp((s) => s.startReplay)
  const count = useHistory((s) => s.flights.length)
  if (!engine) return null
  const { plan, route, profile, spec } = engine
  const s = engine.summary
  const end = engine.sample(engine.totalTime)
  const shift = dayShift(plan.departureUtc, plan.origin.timezone, s.arrivalUtc, plan.destination.timezone)
  const td = Math.abs(profile.touchdownVsFpm)
  const rating = td < 150 ? 'Butterweich' : td < 240 ? 'Sanft' : 'Bestimmt'

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl space-y-4 p-3 sm:p-5">
        <Panel className="overflow-hidden p-0" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <div className="grid lg:grid-cols-[1.1fr_1fr]">
            <div className="p-5 sm:p-7">
              <div className="flex items-center gap-2">
                <Badge tone="ok">
                  <Icon name="check" size={11} strokeWidth={3} /> Flug abgeschlossen
                </Badge>
                <Badge tone="accent">{plan.flightNumber}</Badge>
              </div>
              <h1 className="mt-4 text-[28px] font-semibold leading-tight tracking-tight sm:text-[34px]">
                {plan.origin.city || plan.origin.iata} <span className="text-fg-dim">→</span> {plan.destination.city || plan.destination.iata}
              </h1>
              <p className="mt-1.5 text-[13.5px] text-fg-muted">
                {formatLocalDate(plan.departureUtc, plan.origin.timezone, 'long')} · {spec.name}
                {passenger && ` · ${passenger.firstName} ${passenger.lastName}`}
                {seat && ` · Sitz ${seat.id} (${CABIN_NAMES[seat.cabin]})`}
              </p>
              <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
                <Stat label="Abflug" value={formatLocalTime(plan.departureUtc, plan.origin.timezone)} sub={`${plan.origin.iata} · Gate ${plan.gate} · RWY ${route.depRunway.ident}`} />
                <Stat
                  label="Ankunft"
                  value={
                    <>
                      {formatLocalTime(s.arrivalUtc, plan.destination.timezone)}
                      {shift !== 0 && <sup className="ml-0.5 text-[11px] text-warn">{shift > 0 ? `+${shift}` : shift}</sup>}
                    </>
                  }
                  sub={`${plan.destination.iata} · Gate ${plan.arrivalGate} · RWY ${route.arrRunway.ident}`}
                />
                <Stat label="Blockzeit" value={formatDuration(s.blockTime)} sub={`Flugzeit ${formatDuration(s.airTime)}`} />
                <Stat label="Distanz" value={Math.round(s.gcKm).toLocaleString('de-DE')} unit="km" sub={`${Math.round((s.gcKm * 1000) / NM).toLocaleString('de-DE')} NM Großkreis`} />
                <Stat label="Max. Höhe" value={`FL${Math.round(profile.finalCruiseAltFt / 100)}`} sub={`${Math.round(profile.finalCruiseAltFt * 0.3048).toLocaleString('de-DE')} m`} />
                <Stat label="Aufsetzen" value={Math.round(td)} unit="ft/min" sub={rating} />
              </div>
            </div>
            <div className="relative min-h-[240px] border-t border-line bg-black/30 lg:border-l lg:border-t-0">
              <WorldMap routes={[{ id: plan.id, from: plan.origin, to: plan.destination, highlight: true }]} className="absolute inset-0 h-full w-full" fit="slice" />
            </div>
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="panel p-5">
            <Eyebrow>Höhenprofil des Fluges</Eyebrow>
            <div className="mt-3">
              <VerticalProfile engine={engine} snap={end} height={170} forceView="full" showTabs={false} readout={false} />
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="panel p-5">
            <Eyebrow>Flugzeug</Eyebrow>
            <div className="mt-2 text-lg font-semibold">{spec.name}</div>
            <div className="text-[12.5px] text-fg-muted">{spec.engineType}</div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <Stat size="sm" label="Reise-Mach" value={`M${spec.cruiseMach.toFixed(2)}`} sub={`${spec.cruiseTasKts} kt TAS`} />
              <Stat size="sm" label="Spannweite" value={spec.wingspanM.toFixed(1)} unit="m" sub={`Länge ${spec.lengthM} m`} />
              <Stat size="sm" label="MTOW" value={spec.mtowT} unit="t" />
              <Stat size="sm" label="Sitze" value={spec.seats} sub={AIRCRAFT[spec.id].category} />
            </div>
          </motion.div>
        </div>

        <div className="flex flex-col gap-2 pb-4 sm:flex-row sm:justify-end">
          <Button variant="secondary" icon="restart" onClick={() => startReplay(plan, plan.id)}>
            Flug erneut ansehen
          </Button>
          <Button variant="secondary" icon="chart" onClick={() => go('logbook')}>
            Logbuch ({count})
          </Button>
          <Button icon="takeoff" onClick={newJourney}>
            Neuen Flug planen
          </Button>
        </div>
      </div>
    </div>
  )
}
