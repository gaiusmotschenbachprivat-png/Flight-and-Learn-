// Aircraft performance & cabin data used by the FlightSimulationEngine and SeatSelection.
// Values are plausible, rounded public figures for typical airline configurations.
import type { AircraftId, CabinClass } from '../types'

export interface CabinSection {
  cabin: CabinClass
  deck: 'main' | 'upper'
  from: number
  to: number
  /** Seat letters with "-" marking aisles, e.g. "ABC-DEF". */
  layout: string
  exitRows?: number[]
}

export interface AircraftSpec {
  id: AircraftId
  name: string
  manufacturer: 'Airbus' | 'Boeing'
  variant: string
  category: 'Narrowbody' | 'Widebody' | 'Doppeldeck-Widebody'
  description: string
  /** Typical cruise Mach / true airspeed (kt). */
  cruiseMach: number
  cruiseTasKts: number
  /** Typical initial cruise altitude (ft) and certified ceiling (ft). */
  cruiseAltFt: number
  ceilingFt: number
  rangeKm: number
  /** Initial climb rate near the ground (ft/min). */
  climbRateFpm: number
  /** Typical idle descent rate at altitude (ft/min). */
  descentRateFpm: number
  vrKts: number
  v2Kts: number
  vappKts: number
  takeoffRollM: number
  landingRollM: number
  taxiKts: number
  lengthM: number
  wingspanM: number
  engines: 2 | 4
  engineType: string
  mtowT: number
  seats: number
  /** Visual model proportions. */
  model: { fuselageRadius: number; doubleDeck: boolean; sweepDeg: number; winglet: 'sharklet' | 'raked' | 'blended' | 'split' | 'curved' }
  boardingMinutes: number
  cabins: CabinSection[]
}

export const AIRCRAFT: Record<AircraftId, AircraftSpec> = {
  A320: {
    id: 'A320',
    name: 'Airbus A320neo',
    manufacturer: 'Airbus',
    variant: 'A320-251N',
    category: 'Narrowbody',
    description: 'Der meistverkaufte Kurz- und Mittelstreckenjet der Welt – effizient, leise, flexibel.',
    cruiseMach: 0.78,
    cruiseTasKts: 450,
    cruiseAltFt: 36000,
    ceilingFt: 39800,
    rangeKm: 6300,
    climbRateFpm: 2600,
    descentRateFpm: 2300,
    vrKts: 145,
    v2Kts: 150,
    vappKts: 136,
    takeoffRollM: 1750,
    landingRollM: 1250,
    taxiKts: 16,
    lengthM: 37.6,
    wingspanM: 35.8,
    engines: 2,
    engineType: '2 × CFM LEAP-1A',
    mtowT: 79,
    seats: 174,
    model: { fuselageRadius: 0.055, doubleDeck: false, sweepDeg: 25, winglet: 'sharklet' },
    boardingMinutes: 30,
    cabins: [
      { cabin: 'J', deck: 'main', from: 1, to: 4, layout: 'AC-DF' },
      { cabin: 'Y', deck: 'main', from: 5, to: 31, layout: 'ABC-DEF', exitRows: [12, 13] },
    ],
  },
  B737: {
    id: 'B737',
    name: 'Boeing 737-800',
    manufacturer: 'Boeing',
    variant: '737-8 (NG)',
    category: 'Narrowbody',
    description: 'Das Arbeitstier der Kurzstrecke – robust, zuverlässig und weltweit im Einsatz.',
    cruiseMach: 0.785,
    cruiseTasKts: 453,
    cruiseAltFt: 35000,
    ceilingFt: 41000,
    rangeKm: 5400,
    climbRateFpm: 2500,
    descentRateFpm: 2400,
    vrKts: 150,
    v2Kts: 156,
    vappKts: 145,
    takeoffRollM: 1950,
    landingRollM: 1450,
    taxiKts: 16,
    lengthM: 39.5,
    wingspanM: 35.8,
    engines: 2,
    engineType: '2 × CFM56-7B',
    mtowT: 79,
    seats: 180,
    model: { fuselageRadius: 0.052, doubleDeck: false, sweepDeg: 25, winglet: 'split' },
    boardingMinutes: 30,
    cabins: [
      { cabin: 'J', deck: 'main', from: 1, to: 4, layout: 'AC-DF' },
      { cabin: 'Y', deck: 'main', from: 5, to: 33, layout: 'ABC-DEF', exitRows: [15, 16] },
    ],
  },
  A350: {
    id: 'A350',
    name: 'Airbus A350-900',
    manufacturer: 'Airbus',
    variant: 'A350-941',
    category: 'Widebody',
    description: 'Moderner Langstrecken-Widebody aus Kohlefaser mit außergewöhnlich ruhiger Kabine.',
    cruiseMach: 0.85,
    cruiseTasKts: 488,
    cruiseAltFt: 38000,
    ceilingFt: 43100,
    rangeKm: 15000,
    climbRateFpm: 2400,
    descentRateFpm: 2300,
    vrKts: 152,
    v2Kts: 158,
    vappKts: 140,
    takeoffRollM: 2450,
    landingRollM: 1600,
    taxiKts: 15,
    lengthM: 66.8,
    wingspanM: 64.75,
    engines: 2,
    engineType: '2 × Rolls-Royce Trent XWB-84',
    mtowT: 283,
    seats: 300,
    model: { fuselageRadius: 0.052, doubleDeck: false, sweepDeg: 31, winglet: 'curved' },
    boardingMinutes: 40,
    cabins: [
      { cabin: 'J', deck: 'main', from: 1, to: 10, layout: 'A-DG-K' },
      { cabin: 'W', deck: 'main', from: 11, to: 14, layout: 'AC-DEF-HK' },
      { cabin: 'Y', deck: 'main', from: 20, to: 46, layout: 'ABC-DEF-HJK', exitRows: [20, 34] },
    ],
  },
  B787: {
    id: 'B787',
    name: 'Boeing 787-9 Dreamliner',
    manufacturer: 'Boeing',
    variant: '787-9',
    category: 'Widebody',
    description: 'Effizienter Langstrecken-Dreamliner mit großen Fenstern und höherem Kabinendruck.',
    cruiseMach: 0.85,
    cruiseTasKts: 488,
    cruiseAltFt: 39000,
    ceilingFt: 43100,
    rangeKm: 14000,
    climbRateFpm: 2500,
    descentRateFpm: 2300,
    vrKts: 158,
    v2Kts: 164,
    vappKts: 145,
    takeoffRollM: 2500,
    landingRollM: 1650,
    taxiKts: 15,
    lengthM: 62.8,
    wingspanM: 60.1,
    engines: 2,
    engineType: '2 × GEnx-1B',
    mtowT: 254,
    seats: 290,
    model: { fuselageRadius: 0.05, doubleDeck: false, sweepDeg: 32, winglet: 'raked' },
    boardingMinutes: 40,
    cabins: [
      { cabin: 'J', deck: 'main', from: 1, to: 8, layout: 'A-DG-K' },
      { cabin: 'W', deck: 'main', from: 10, to: 13, layout: 'AC-DEF-HK' },
      { cabin: 'Y', deck: 'main', from: 20, to: 43, layout: 'ABC-DEF-HJK', exitRows: [20, 30] },
    ],
  },
  B777: {
    id: 'B777',
    name: 'Boeing 777-300ER',
    manufacturer: 'Boeing',
    variant: '777-300ER',
    category: 'Widebody',
    description: 'Der große Twin-Jet für lange Strecken – kraftvoll, geräumig und bewährt.',
    cruiseMach: 0.84,
    cruiseTasKts: 482,
    cruiseAltFt: 35000,
    ceilingFt: 43100,
    rangeKm: 13650,
    climbRateFpm: 2300,
    descentRateFpm: 2400,
    vrKts: 165,
    v2Kts: 171,
    vappKts: 149,
    takeoffRollM: 3000,
    landingRollM: 1800,
    taxiKts: 15,
    lengthM: 73.9,
    wingspanM: 64.8,
    engines: 2,
    engineType: '2 × GE90-115B',
    mtowT: 351,
    seats: 360,
    model: { fuselageRadius: 0.05, doubleDeck: false, sweepDeg: 31, winglet: 'raked' },
    boardingMinutes: 45,
    cabins: [
      { cabin: 'F', deck: 'main', from: 1, to: 2, layout: 'A-E-K' },
      { cabin: 'J', deck: 'main', from: 5, to: 12, layout: 'A-DG-K' },
      { cabin: 'W', deck: 'main', from: 14, to: 18, layout: 'AC-DEFG-HK' },
      { cabin: 'Y', deck: 'main', from: 20, to: 50, layout: 'ABC-DEFG-HJK', exitRows: [20, 32, 43] },
    ],
  },
  A380: {
    id: 'A380',
    name: 'Airbus A380-800',
    manufacturer: 'Airbus',
    variant: 'A380-841',
    category: 'Doppeldeck-Widebody',
    description: 'Das größte Passagierflugzeug der Welt – zwei durchgehende Decks, vier Triebwerke.',
    cruiseMach: 0.85,
    cruiseTasKts: 488,
    cruiseAltFt: 37000,
    ceilingFt: 43000,
    rangeKm: 15000,
    climbRateFpm: 2100,
    descentRateFpm: 2200,
    vrKts: 155,
    v2Kts: 162,
    vappKts: 140,
    takeoffRollM: 2900,
    landingRollM: 1900,
    taxiKts: 13,
    lengthM: 72.7,
    wingspanM: 79.75,
    engines: 4,
    engineType: '4 × Rolls-Royce Trent 900',
    mtowT: 575,
    seats: 509,
    model: { fuselageRadius: 0.068, doubleDeck: true, sweepDeg: 33, winglet: 'blended' },
    boardingMinutes: 50,
    cabins: [
      { cabin: 'F', deck: 'main', from: 1, to: 3, layout: 'A-E-K' },
      { cabin: 'J', deck: 'upper', from: 6, to: 22, layout: 'A-DG-K' },
      { cabin: 'W', deck: 'upper', from: 24, to: 28, layout: 'AC-DEF-HK' },
      { cabin: 'Y', deck: 'main', from: 30, to: 74, layout: 'ABC-DEFG-HJK', exitRows: [30, 43, 57] },
    ],
  },
}

export const AIRCRAFT_LIST: AircraftSpec[] = ['A320', 'B737', 'A350', 'B787', 'B777', 'A380'].map(
  (id) => AIRCRAFT[id as AircraftId],
)

export const CABIN_NAMES: Record<CabinClass, string> = {
  F: 'First Class',
  J: 'Business Class',
  W: 'Premium Economy',
  Y: 'Economy Class',
}

export const CABIN_SHORT: Record<CabinClass, string> = { F: 'FIRST', J: 'BUSINESS', W: 'PREMIUM', Y: 'ECONOMY' }

export function availableCabins(id: AircraftId): CabinClass[] {
  const order: CabinClass[] = ['F', 'J', 'W', 'Y']
  const set = new Set(AIRCRAFT[id].cabins.map((c) => c.cabin))
  return order.filter((c) => set.has(c))
}

/** Baggage allowance per cabin (realistic IATA piece concept). */
export const BAGGAGE_RULES: Record<CabinClass, { pieces: number; maxKg: number; carryOnKg: number; carryOnPieces: number }> = {
  F: { pieces: 3, maxKg: 32, carryOnKg: 16, carryOnPieces: 2 },
  J: { pieces: 2, maxKg: 32, carryOnKg: 16, carryOnPieces: 2 },
  W: { pieces: 2, maxKg: 23, carryOnKg: 8, carryOnPieces: 1 },
  Y: { pieces: 1, maxKg: 23, carryOnKg: 8, carryOnPieces: 1 },
}

/** Rough great-circle range check with reserves. */
export function rangeOk(id: AircraftId, distanceKm: number) {
  return distanceKm <= AIRCRAFT[id].rangeKm * 0.97
}
