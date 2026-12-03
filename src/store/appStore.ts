// Global application state (Zustand). The current journey is persisted to LocalStorage so a reload
// resumes exactly where the learner left off.
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AircraftId, Airport, BoardingPass, CabinClass, FlightPlan, SeatAssignment } from '../types'

export type Screen = 'plan' | 'ticket' | 'flight' | 'summary' | 'logbook'

export interface SavedClock {
  simT: number
  running: boolean
  /** Wall-clock time (ms) when this was saved. */
  at: number
}

export interface Draft {
  origin: Airport | null
  destination: Airport | null
  aircraftId: AircraftId
}

interface AppState {
  screen: Screen
  lastJourneyScreen: Screen
  draft: Draft
  plan: FlightPlan | null
  cabin: CabinClass
  seat: SeatAssignment | null
  boardingPass: BoardingPass | null
  /** Ticket has been redeemed – the flight (study session) may start. */
  ticketRedeemed: boolean
  /** Id of the history record being replayed (replays are not logged again). */
  replayOf: string | null
  /** Saved simulation clock for resuming after reload / background (null = not started). */
  clock: SavedClock | null
  flightLogged: boolean

  go: (s: Screen) => void
  setDraft: (d: Partial<Draft>) => void
  confirmPlan: (plan: FlightPlan) => void
  setCabin: (c: CabinClass) => void
  setSeat: (s: SeatAssignment | null) => void
  setBoardingPass: (b: BoardingPass | null) => void
  redeemTicket: (plan: FlightPlan) => void
  saveClock: (c: SavedClock) => void
  markLogged: () => void
  startReplay: (plan: FlightPlan, recordId: string) => void
  newJourney: () => void
}

const JOURNEY: Screen[] = ['plan', 'ticket', 'flight', 'summary']

const emptyDraft = (): Draft => ({ origin: null, destination: null, aircraftId: 'A320' })

const resetJourney = {
  plan: null,
  seat: null,
  boardingPass: null,
  ticketRedeemed: false,
  replayOf: null,
  clock: null,
  flightLogged: false,
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      screen: 'plan',
      lastJourneyScreen: 'plan',
      draft: emptyDraft(),
      cabin: 'Y',
      ...resetJourney,

      go: (screen) => set((s) => ({ screen, lastJourneyScreen: JOURNEY.includes(screen) ? screen : s.lastJourneyScreen })),
      setDraft: (d) => set((s) => ({ draft: { ...s.draft, ...d } })),
      confirmPlan: (plan) => set({ ...resetJourney, plan, screen: 'ticket', lastJourneyScreen: 'ticket' }),
      setCabin: (cabin) => set((s) => ({ cabin, seat: s.seat && s.seat.cabin !== cabin ? null : s.seat, boardingPass: null })),
      setSeat: (seat) => set({ seat, boardingPass: null }),
      setBoardingPass: (boardingPass) => set({ boardingPass }),
      redeemTicket: (plan) => set({ plan, ticketRedeemed: true, screen: 'flight', lastJourneyScreen: 'flight', clock: null, flightLogged: false }),
      saveClock: (clock) => set({ clock }),
      markLogged: () => set({ flightLogged: true }),
      startReplay: (plan, recordId) =>
        set({
          ...resetJourney,
          // fresh id → fresh engine instance
          plan: { ...plan, id: `${plan.id.replace(/-r\d+$/, '')}-r${Date.now()}` },
          replayOf: recordId,
          ticketRedeemed: true,
          flightLogged: true,
          screen: 'flight',
          lastJourneyScreen: 'flight',
        }),
      newJourney: () =>
        set((s) => ({
          ...resetJourney,
          screen: 'plan',
          lastJourneyScreen: 'plan',
          // keep the home airport and aircraft – learners usually start from the same place
          draft: { ...emptyDraft(), origin: s.draft.origin, aircraftId: s.draft.aircraftId },
        })),
    }),
    {
      name: 'wfe-journey-v3',
      storage: createJSONStorage(() => localStorage),
      version: 3,
    },
  ),
)
