// React wrapper around the imperative MapRenderer. One persistent instance lives behind all screens;
// screens only change its stage, engine and view.
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { MapRenderer, type MapStage, type MapView } from './MapRenderer'
import type { FlightSimulationEngine } from '../sim/FlightSimulationEngine'
import type { Airport } from '../types'

interface MapState {
  renderer: MapRenderer | null
  view: MapView
  error: string | null
  set: (p: Partial<MapState>) => void
}

export const useMap = create<MapState>((set) => ({
  renderer: null,
  view: 'follow',
  error: null,
  set: (p) => set(p),
}))

export function MapVisualization({
  engine,
  stage,
  viewShift = 0,
  focus = null,
}: {
  engine: FlightSimulationEngine | null
  stage: MapStage
  viewShift?: number
  focus?: Airport | null
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [renderer, setRenderer] = useState<MapRenderer | null>(null)
  const [fatal, setFatal] = useState<string | null>(null)

  useEffect(() => {
    if (!ref.current) return
    let r: MapRenderer
    try {
      r = new MapRenderer(ref.current)
    } catch (err) {
      console.error(err)
      setFatal('WebGL ist in diesem Browser nicht verfügbar – die Karte kann nicht angezeigt werden. Der Lern-Timer funktioniert trotzdem.')
      return
    }
    r.onViewChange = (v) => useMap.getState().set({ view: v })
    r.onError = (msg) => useMap.getState().set({ error: msg })
    const ro = new ResizeObserver(() => r.resize())
    ro.observe(ref.current)
    setRenderer(r)
    useMap.getState().set({ renderer: r })
    return () => {
      ro.disconnect()
      useMap.getState().set({ renderer: null })
      r.dispose()
    }
  }, [])

  useEffect(() => {
    renderer?.setEngine(engine)
  }, [renderer, engine])

  useEffect(() => {
    renderer?.setStage(stage, { viewShift, focus })
  }, [renderer, stage, viewShift, focus])

  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_center,#1b2c4f_0%,#0a1224_70%)]" aria-label="Flugkarte">
      {fatal && <div className="absolute inset-0 grid place-items-center p-8 text-center text-white/80">{fatal}</div>}
    </div>
  )
}
