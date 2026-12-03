// Shared, UI-independent domain types for World Flight Experience.

export interface LatLon {
  lat: number
  lon: number
}

export type AirportSize = 'L' | 'M' | 'S'

export interface Airport extends LatLon {
  iata: string
  icao: string
  name: string
  city: string
  countryCode: string
  country: string
  elevationFt: number
  timezone: string
  size: AirportSize
}

export interface Runway {
  /** Threshold where the aircraft starts its takeoff roll / crosses for landing. */
  start: LatLon
  end: LatLon
  ident: string
  lengthM: number
  widthM: number
  headingDeg: number
  /** True if the geometry was synthesised (no runway data in the database). */
  synthetic: boolean
}

export type AircraftId = 'A320' | 'A350' | 'A380' | 'B737' | 'B777' | 'B787'

export type CabinClass = 'F' | 'J' | 'W' | 'Y'

export type FlightPhase =
  | 'PREFLIGHT'
  | 'PUSHBACK'
  | 'TAXI_OUT'
  | 'TAKEOFF_ROLL'
  | 'LIFTOFF'
  | 'CLIMB'
  | 'CRUISE'
  | 'DESCENT'
  | 'APPROACH'
  | 'LANDING'
  | 'TAXI_IN'
  | 'ARRIVED'

export interface FlightPlan {
  id: string
  flightNumber: string
  callsign: string
  origin: Airport
  destination: Airport
  aircraftId: AircraftId
  /** Scheduled off-block time (UTC epoch ms). */
  departureUtc: number
  gate: string
  arrivalGate: string
  createdAt: number
}

export interface Passenger {
  firstName: string
  lastName: string
  birthDate: string // yyyy-mm-dd
  type: 'ADT' | 'YTH' | 'CHD'
  cabin: CabinClass
}

export interface SeatAssignment {
  id: string // e.g. "23A"
  row: number
  letter: string
  cabin: CabinClass
  position: 'window' | 'middle' | 'aisle'
  extraLegroom: boolean
  deck?: 'main' | 'upper'
}

export interface Bag {
  id: string
  tag: string
  weightKg: number
}

export interface Baggage {
  carryOnKg: number
  personalItem: boolean
  checked: Bag[]
  confirmed: boolean
}

export interface BoardingPass {
  boardingGroup: number
  boardingTimeUtc: number
  sequence: number
  bookingRef: string
  barcode: string
}
