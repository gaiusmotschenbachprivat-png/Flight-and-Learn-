// React wrapper around the imperative GlobeRenderer. One persistent instance lives behind all
// screens; screens only change its stage, engine and camera mode.
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { GlobeRenderer, type Stage } from './GlobeRenderer'
import type { CameraMode } from './CameraController'
import type { FlightSimulationEngine } from '../sim/FlightSimulationEngine'

interface GlobeState {
  renderer: GlobeRenderer | null
  cameraMode: CameraMode
  error: string | null
  set: (p: Partial<GlobeState>) => void
}

export const useGlobe = create<GlobeState>((set) => ({
  renderer: null,
  cameraMode: 'free',
  error: null,
  set: (p) => set(p),
}))

export function setCameraMode(mode: CameraMode) {
  useGlobe.getState().renderer?.setCameraMode(mode)
}

export function GlobeVisualization({
  engine,
  stage,
  viewShift = 0,
  dim = 1,
}: {
  engine: FlightSimulationEngine | null
  stage: Stage
  viewShift?: number
  dim?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [renderer, setRenderer] = useState<GlobeRenderer | null>(null)
  const [fatal, setFatal] = useState<string | null>(null)

  useEffect(() => {
    if (!ref.current) return
    let r: GlobeRenderer
    try {
      r = new GlobeRenderer(ref.current)
    } catch (err) {
      console.error(err)
      setFatal('WebGL ist in diesem Browser nicht verfügbar – die 3D-Ansicht kann nicht angezeigt werden.')
      return
    }
    r.onCameraModeChange = (m) => useGlobe.getState().set({ cameraMode: m })
    r.onError = (msg) => useGlobe.getState().set({ error: msg })
    setRenderer(r)
    useGlobe.getState().set({ renderer: r })
    return () => {
      useGlobe.getState().set({ renderer: null })
      r.dispose()
    }
  }, [])

  useEffect(() => {
    renderer?.setEngine(engine)
  }, [renderer, engine])

  useEffect(() => {
    renderer?.setStage(stage, { viewShift, dim })
  }, [renderer, stage, viewShift, dim])

  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden" aria-label="3D-Globus">
      {fatal && <div className="absolute inset-0 grid place-items-center p-8 text-center text-fg-muted">{fatal}</div>}
    </div>
  )
}
