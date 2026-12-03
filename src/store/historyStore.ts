// FlightHistory persistence: completed flights are stored locally (LocalStorage).
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AircraftId, CabinClass, FlightPlan } from '../types'

export interface FlightRecord {
  id: string
  plan: FlightPlan
  flightNumber: string
  aircraftId: AircraftId
  passengerName: string
  seat: string
  cabin: CabinClass
  departureUtc: number
  arrivalUtc: number
  blockTimeS: number
  /** Study time (takeoff roll → end of landing). Older records lack it. */
  studyS?: number
  airTimeS: number
  distanceKm: number
  pathKm: number
  cruiseAltFt: number
  touchdownVsFpm: number
  depRunway: string
  arrRunway: string
  completedAt: number
}

interface HistoryState {
  flights: FlightRecord[]
  add: (r: FlightRecord) => void
  remove: (id: string) => void
  clear: () => void
}

export const useHistory = create<HistoryState>()(
  persist(
    (set) => ({
      flights: [],
      add: (r) => set((s) => (s.flights.some((f) => f.id === r.id) ? s : { flights: [r, ...s.flights] })),
      remove: (id) => set((s) => ({ flights: s.flights.filter((f) => f.id !== id) })),
      clear: () => set({ flights: [] }),
    }),
    { name: 'wfe-history-v1', storage: createJSONStorage(() => localStorage), version: 1 },
  ),
)

export interface Statistics {
  flights: number
  totalKm: number
  totalBlockS: number
  totalAirS: number
  totalStudyS: number
  countries: { code: string; name: string; visits: number }[]
  airports: { iata: string; name: string; city: string; visits: number }[]
  aircraft: { id: AircraftId; count: number }[]
  longest: FlightRecord | null
  shortest: FlightRecord | null
}

export function computeStatistics(flights: FlightRecord[]): Statistics {
  const countries = new Map<string, { code: string; name: string; visits: number }>()
  const airports = new Map<string, { iata: string; name: string; city: string; visits: number }>()
  const aircraft = new Map<AircraftId, number>()
  let totalKm = 0
  let totalBlockS = 0
  let totalAirS = 0
  let totalStudyS = 0
  let longest: FlightRecord | null = null
  let shortest: FlightRecord | null = null
  for (const f of flights) {
    totalKm += f.distanceKm
    totalBlockS += f.blockTimeS
    totalAirS += f.airTimeS
    totalStudyS += f.studyS ?? f.airTimeS
    if (!longest || f.distanceKm > longest.distanceKm) longest = f
    if (!shortest || f.distanceKm < shortest.distanceKm) shortest = f
    aircraft.set(f.aircraftId, (aircraft.get(f.aircraftId) ?? 0) + 1)
    for (const a of [f.plan.origin, f.plan.destination]) {
      const c = countries.get(a.countryCode) ?? { code: a.countryCode, name: a.country, visits: 0 }
      c.visits++
      countries.set(a.countryCode, c)
      const ap = airports.get(a.iata) ?? { iata: a.iata, name: a.name, city: a.city, visits: 0 }
      ap.visits++
      airports.set(a.iata, ap)
    }
  }
  return {
    flights: flights.length,
    totalKm,
    totalBlockS,
    totalAirS,
    totalStudyS,
    countries: [...countries.values()].sort((a, b) => b.visits - a.visits),
    airports: [...airports.values()].sort((a, b) => b.visits - a.visits),
    aircraft: [...aircraft.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count),
    longest,
    shortest,
  }
}
