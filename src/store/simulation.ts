// Bridges the (framework-agnostic) FlightSimulationEngine into React.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { FlightPlan } from '../types'
import { FlightSimulationEngine, type ClockState, type FlightSnapshot } from '../sim/FlightSimulationEngine'
import { useApp } from './appStore'

const cache = new Map<string, FlightSimulationEngine>()

/** Engines are memoised per plan id – the route & profile are computed exactly once. */
export function engineFor(plan: FlightPlan): FlightSimulationEngine {
  let e = cache.get(plan.id)
  if (!e) {
    e = new FlightSimulationEngine(plan)
    cache.set(plan.id, e)
    if (cache.size > 12) cache.delete(cache.keys().next().value as string)
  }
  return e
}

export function useActiveEngine(): FlightSimulationEngine | null {
  const plan = useApp((s) => s.plan)
  return useMemo(() => {
    if (!plan) return null
    try {
      return engineFor(plan)
    } catch (err) {
      console.error('Simulation konnte nicht erstellt werden', err)
      return null
    }
  }, [plan])
}

export function useClock(engine: FlightSimulationEngine | null): ClockState {
  const subscribe = (cb: () => void) => (engine ? engine.subscribe(cb) : () => {})
  const paused = useSyncExternalStore(subscribe, () => engine?.paused ?? true)
  const speed = useSyncExternalStore(subscribe, () => engine?.speed ?? 10)
  return { paused, speed } as ClockState
}

/** Throttled snapshot for UI panels (the 3D view samples the engine every frame itself). */
export function useSnapshot(engine: FlightSimulationEngine | null, hz = 8): FlightSnapshot | null {
  const [snap, setSnap] = useState<FlightSnapshot | null>(() => (engine ? engine.sample() : null))
  useEffect(() => {
    if (!engine) {
      setSnap(null)
      return
    }
    setSnap(engine.sample())
    const id = window.setInterval(() => setSnap(engine.sample()), 1000 / hz)
    const unsub = engine.subscribe(() => setSnap(engine.sample()))
    return () => {
      window.clearInterval(id)
      unsub()
    }
  }, [engine, hz])
  return snap
}
