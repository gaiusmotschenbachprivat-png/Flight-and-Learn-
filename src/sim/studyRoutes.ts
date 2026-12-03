// Finds destinations whose study session (takeoff roll → end of landing) matches a desired duration.
import type { AircraftId, Airport } from '../types'
import { AirportDatabase } from '../data/airportDatabase'
import { AIRCRAFT, rangeOk } from '../data/aircraft'
import { distance } from '../lib/geo'
import { FlightSimulationEngine } from './FlightSimulationEngine'

export interface StudyRoute {
  destination: Airport
  studyS: number
  km: number
}

/** Calibrated against the flight profile: ≈ 10 min climb/approach overhead + cruise at TAS. */
const estimate = (km: number, aircraftId: AircraftId) => 600 + (km * 1000) / (AIRCRAFT[aircraftId].cruiseTasKts * 0.5144)

export function findStudyRoutes(origin: Airport, aircraftId: AircraftId, targetS: number, count = 6): StudyRoute[] {
  const tol = Math.max(240, targetS * 0.12)
  const rough = AirportDatabase.all()
    .filter((a) => a.iata !== origin.iata && a.size !== 'S')
    .map((a) => ({ a, km: distance(origin, a) / 1000 }))
    .filter(({ a, km }) => km > 80 && rangeOk(aircraftId, km) && Math.abs(estimate(km, aircraftId) - targetS) < tol * 1.5 && (a.size === 'L' || targetS < 5400))
    .sort((x, y) => Number(y.a.size === 'L') - Number(x.a.size === 'L') || Math.abs(estimate(x.km, aircraftId) - targetS) - Math.abs(estimate(y.km, aircraftId) - targetS))
    .slice(0, 60)

  const exact: StudyRoute[] = []
  for (const { a, km } of rough) {
    try {
      const e = new FlightSimulationEngine({
        id: 'study',
        flightNumber: '',
        callsign: '',
        origin,
        destination: a,
        aircraftId,
        departureUtc: 0,
        gate: '',
        arrivalGate: '',
        createdAt: 0,
      })
      if (Math.abs(e.sessionDuration - targetS) <= tol) exact.push({ destination: a, studyS: e.sessionDuration, km })
    } catch {
      /* skip airports whose route cannot be built */
    }
  }
  // closest first, but at most two per country for variety
  exact.sort((x, y) => Number(y.destination.size === 'L') - Number(x.destination.size === 'L') || Math.abs(x.studyS - targetS) - Math.abs(y.studyS - targetS))
  const perCountry = new Map<string, number>()
  const out: StudyRoute[] = []
  for (const r of exact) {
    const n = perCountry.get(r.destination.countryCode) ?? 0
    if (n >= 2) continue
    perCountry.set(r.destination.countryCode, n + 1)
    out.push(r)
    if (out.length >= count) break
  }
  return out.sort((x, y) => x.studyS - y.studyS)
}
