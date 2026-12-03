// Global application state (Zustand). Booking & journey state is persisted to LocalStorage so a
// reload resumes exactly where the passenger left off.
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AircraftId, Airport, Baggage, BoardingPass, FlightPlan, Passenger, SeatAssignment } from '../types'

export type Screen = 'plan' | 'checkin' | 'boarding' | 'flight' | 'summary' | 'logbook'

export interface Draft {
  origin: Airport | null
  destination: Airport | null
  aircraftId: AircraftId
  date: string // local date at origin
  time: string // local time at origin
}

interface AppState {
  screen: Screen
  lastJourneyScreen: Screen
  draft: Draft
  plan: FlightPlan | null
  passenger: Passenger | null
  seat: SeatAssignment | null
  baggage: Baggage | null
  securityCleared: boolean
  boardingPass: BoardingPass | null
  checkInStep: number
  boardingDone: boolean
  /** Id of the history record being replayed (replays are not logged again). */
  replayOf: string | null
  /** Saved simulation clock for resuming after reload. */
  simT: number
  simSpeed: number
  flightLogged: boolean

  go: (s: Screen) => void
  setDraft: (d: Partial<Draft>) => void
  confirmPlan: (plan: FlightPlan) => void
  setPassenger: (p: Passenger) => void
  setSeat: (s: SeatAssignment | null) => void
  setBaggage: (b: Baggage) => void
  setSecurityCleared: (v: boolean) => void
  setBoardingPass: (b: BoardingPass) => void
  setCheckInStep: (n: number) => void
  completeBoarding: () => void
  saveClock: (t: number, speed: number) => void
  markLogged: () => void
  startReplay: (plan: FlightPlan, recordId: string) => void
  newJourney: () => void
}

const JOURNEY: Screen[] = ['plan', 'checkin', 'boarding', 'flight', 'summary']

const emptyDraft = (): Draft => ({ origin: null, destination: null, aircraftId: 'A350', date: '', time: '' })

const resetJourney = {
  plan: null,
  passenger: null,
  seat: null,
  baggage: null,
  securityCleared: false,
  boardingPass: null,
  checkInStep: 0,
  boardingDone: false,
  replayOf: null,
  simT: 0,
  flightLogged: false,
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      screen: 'plan',
      lastJourneyScreen: 'plan',
      draft: emptyDraft(),
      ...resetJourney,
      simSpeed: 10,

      go: (screen) => set((s) => ({ screen, lastJourneyScreen: JOURNEY.includes(screen) ? screen : s.lastJourneyScreen })),
      setDraft: (d) => set((s) => ({ draft: { ...s.draft, ...d } })),
      confirmPlan: (plan) =>
        set({ ...resetJourney, plan, screen: 'checkin', lastJourneyScreen: 'checkin' }),
      setPassenger: (passenger) =>
        set((s) => ({
          passenger,
          // a different cabin invalidates the seat
          seat: s.seat && s.seat.cabin !== passenger.cabin ? null : s.seat,
          boardingPass: null,
        })),
      setSeat: (seat) => set({ seat, boardingPass: null }),
      setBaggage: (baggage) => set({ baggage }),
      setSecurityCleared: (securityCleared) => set({ securityCleared }),
      setBoardingPass: (boardingPass) => set({ boardingPass }),
      setCheckInStep: (checkInStep) => set({ checkInStep }),
      completeBoarding: () => set({ boardingDone: true, screen: 'flight', lastJourneyScreen: 'flight', simT: 0, flightLogged: false }),
      saveClock: (simT, simSpeed) => set({ simT, simSpeed }),
      markLogged: () => set({ flightLogged: true }),
      startReplay: (plan, recordId) =>
        set({
          ...resetJourney,
          // fresh id → fresh engine instance, starting at t = 0
          plan: { ...plan, id: `${plan.id.replace(/-r\d+$/, '')}-r${Date.now()}` },
          replayOf: recordId,
          boardingDone: true,
          flightLogged: true,
          screen: 'flight',
          lastJourneyScreen: 'flight',
        }),
      newJourney: () =>
        set((s) => ({
          ...resetJourney,
          screen: 'plan',
          lastJourneyScreen: 'plan',
          draft: { ...emptyDraft(), aircraftId: s.draft.aircraftId },
        })),
    }),
    {
      name: 'wfe-journey-v1',
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
)
