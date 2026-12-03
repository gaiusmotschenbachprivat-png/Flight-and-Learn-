// FlightPlanner: turns the user's selection into a concrete FlightPlan (flight number, gates,
// schedule) and validates it.
import type { AircraftId, Airport, FlightPlan } from '../types'
import { distance } from '../lib/geo'
import { utcToZonedParts, zonedToUtc } from '../lib/time'
import { AIRCRAFT, rangeOk } from '../data/aircraft'
import { seededUnit } from './FlightSimulationEngine'

export const AIRLINE = { name: 'World Flight', code: 'WF', icao: 'WFX', callsign: 'WORLDFLIGHT' }

export function flightNumberFor(origin: Airport, destination: Airport) {
  const r = seededUnit(`${origin.iata}-${destination.iata}`)
  const dKm = distance(origin, destination) / 1000
  // long-haul flights get low numbers, regional flights high ones – like real airlines
  const base = dKm > 6000 ? 1 : dKm > 2500 ? 200 : dKm > 800 ? 1000 : 3000
  const span = dKm > 6000 ? 199 : dKm > 2500 ? 799 : dKm > 800 ? 1999 : 5999
  return base + Math.floor(r * span)
}

export function gateFor(airport: Airport, seed: string, aircraftId: AircraftId) {
  const r = seededUnit(seed + airport.iata)
  const wide = AIRCRAFT[aircraftId].category !== 'Narrowbody'
  const piers = airport.size === 'L' ? (wide ? 'ABEFKZ' : 'ABCDH') : airport.size === 'M' ? 'AB' : 'A'
  const letter = piers[Math.floor(r * piers.length)]
  const num = 1 + Math.floor(seededUnit(seed + airport.iata + 'n') * (airport.size === 'L' ? 68 : airport.size === 'M' ? 24 : 8))
  return `${letter}${num}`
}

/** Next sensible departure: ~2 h from now, rounded to 5 minutes, in the origin's local time. */
export interface PlanValidation {
  ok: boolean
  errors: string[]
  warnings: string[]
}

export function validateSelection(origin: Airport | null, destination: Airport | null, aircraftId: AircraftId): PlanValidation {
  const errors: string[] = []
  const warnings: string[] = []
  if (!origin) errors.push('Bitte einen Abflughafen wählen.')
  if (!destination) errors.push('Bitte einen Zielflughafen wählen.')
  if (origin && destination) {
    if (origin.iata === destination.iata) errors.push('Abflug- und Zielflughafen müssen sich unterscheiden.')
    const km = distance(origin, destination) / 1000
    if (!rangeOk(aircraftId, km))
      errors.push(`Die Strecke (${Math.round(km).toLocaleString('de-DE')} km) übersteigt die Reichweite der ${AIRCRAFT[aircraftId].name} (${AIRCRAFT[aircraftId].rangeKm.toLocaleString('de-DE')} km).`)
    if (km < 60) warnings.push('Sehr kurze Strecke – Steig- und Sinkflug werden stark verkürzt.')
    const big = AIRCRAFT[aircraftId].category !== 'Narrowbody'
    if (big && (origin.size === 'S' || destination.size === 'S'))
      warnings.push('Kleiner Regionalflughafen – für Großraumflugzeuge in der Realität oft nicht zugelassen.')
  }
  return { ok: errors.length === 0, errors, warnings }
}

export function createPlan(origin: Airport, destination: Airport, aircraftId: AircraftId, date: string, time: string, idSuffix = ''): FlightPlan {
  const no = flightNumberFor(origin, destination)
  const departureUtc = zonedToUtc(date, time, origin.timezone)
  const id = `${origin.iata}-${destination.iata}-${aircraftId}-${departureUtc}${idSuffix}`
  return {
    id,
    flightNumber: `${AIRLINE.code} ${no}`,
    callsign: `${AIRLINE.callsign} ${no}`,
    origin,
    destination,
    aircraftId,
    departureUtc,
    gate: gateFor(origin, id, aircraftId),
    arrivalGate: gateFor(destination, id + 'arr', aircraftId),
    createdAt: Date.now(),
  }
}

/** Plan departing "now" (rounded to the minute) – used for previews and bookings. */
export function createPlanNow(origin: Airport, destination: Airport, aircraftId: AircraftId, idSuffix = ''): FlightPlan {
  const p = utcToZonedParts(Math.floor(Date.now() / 60_000) * 60_000, origin.timezone)
  return createPlan(origin, destination, aircraftId, p.date, p.time, idSuffix)
}

/** Re-times a plan so that the takeoff roll (session start, `startT` s after off-block) happens now. */
export function retimeForTakeoffNow(plan: FlightPlan, startT: number): FlightPlan {
  const departureUtc = Date.now() - Math.round(startT * 1000)
  return { ...plan, departureUtc, id: `${plan.origin.iata}-${plan.destination.iata}-${plan.aircraftId}-${departureUtc}` }
}
