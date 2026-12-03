// Generates the seat map of an aircraft from its cabin layout definitions.
import type { AircraftId, CabinClass, SeatAssignment } from '../types'
import { AIRCRAFT } from './aircraft'
import { seededUnit } from '../sim/FlightSimulationEngine'

export interface Seat extends SeatAssignment {
  occupied: boolean
  /** Column index within the row layout (aisles included). */
  col: number
  category: 'standard' | 'legroom' | 'front' | 'suite'
}

export interface SeatRow {
  row: number
  cabin: CabinClass
  deck: 'main' | 'upper'
  layout: string
  exit: boolean
  firstOfCabin: boolean
  seats: Seat[]
}

export function buildSeatMap(aircraftId: AircraftId, flightSeed: string): SeatRow[] {
  const rows: SeatRow[] = []
  for (const sec of AIRCRAFT[aircraftId].cabins) {
    const groups = sec.layout.split('-')
    const occRate = sec.cabin === 'Y' ? 0.68 : sec.cabin === 'W' ? 0.6 : sec.cabin === 'J' ? 0.55 : 0.4
    for (let r = sec.from; r <= sec.to; r++) {
      if (r === 13 && sec.cabin === 'Y') continue // many airlines skip row 13
      const exit = sec.exitRows?.includes(r) ?? false
      const first = r === sec.from
      const seats: Seat[] = []
      let col = 0
      groups.forEach((g, gi) => {
        for (let i = 0; i < g.length; i++) {
          const letter = g[i]
          const isWindow = (gi === 0 && i === 0) || (gi === groups.length - 1 && i === g.length - 1)
          const isAisle = (i === g.length - 1 && gi < groups.length - 1) || (i === 0 && gi > 0)
          const id = `${r}${letter}`
          const legroom = exit || (first && sec.cabin === 'Y')
          const category: Seat['category'] = sec.cabin === 'F' ? 'suite' : legroom ? 'legroom' : sec.cabin === 'Y' && r < sec.from + 5 ? 'front' : 'standard'
          seats.push({
            id,
            row: r,
            letter,
            cabin: sec.cabin,
            deck: sec.deck,
            position: isWindow ? 'window' : isAisle ? 'aisle' : 'middle',
            extraLegroom: legroom,
            occupied: seededUnit(flightSeed + id) < occRate,
            col: col++,
            category,
          })
        }
        col++ // aisle
      })
      rows.push({ row: r, cabin: sec.cabin, deck: sec.deck, layout: sec.layout, exit, firstOfCabin: first, seats })
    }
  }
  return rows
}

export function boardingGroupFor(seat: SeatAssignment, aircraftId: AircraftId) {
  if (seat.cabin === 'F' || seat.cabin === 'J') return 1
  if (seat.cabin === 'W') return 2
  const y = AIRCRAFT[aircraftId].cabins.find((c) => c.cabin === 'Y')!
  const frac = (seat.row - y.from) / Math.max(1, y.to - y.from)
  // back-to-front boarding, window seats first within a zone
  if (frac > 0.66) return seat.position === 'window' ? 3 : 4
  if (frac > 0.33) return seat.position === 'window' ? 4 : 5
  return 5
}
