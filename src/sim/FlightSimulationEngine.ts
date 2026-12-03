// FlightSimulationEngine: the single source of truth for simulation time and aircraft state.
// UI and 3D components only *read* from it (sample / snapshot) – they never compute flight state.
import type { FlightPhase, FlightPlan, LatLon } from '../types'
import { AIRCRAFT, type AircraftSpec } from '../data/aircraft'
import { KT, angleDiff, norm360, type Vec3 } from '../lib/geo'
import { calculateRoute, positionAt, trackAt, vecAt, type FlightRoute } from './FlightRouteCalculator'
import { buildFlightProfile, type FlightEvent, type FlightProfile, type ProfileFrame } from './flightProfile'
import { PHASES, isAirborne } from './phases'

export const SIM_SPEEDS = [1, 2, 5, 10, 50, 100, 500] as const
export type SimSpeed = (typeof SIM_SPEEDS)[number]

export interface FlightSnapshot {
  t: number
  utc: number
  phase: FlightPhase
  phaseLabel: string
  phaseProgress: number
  position: LatLon
  vec: Vec3
  altFt: number
  aglFt: number
  gsKts: number
  vsFpm: number
  headingDeg: number
  bankDeg: number
  pitchDeg: number
  s: number
  distFlownM: number
  distRemainingM: number
  progress: number
  elapsed: number
  remaining: number
  etaUtc: number
  complete: boolean
  seatbelt: boolean
  lastEvent: FlightEvent | null
  nextEvent: FlightEvent | null
}

export interface ClockState {
  paused: boolean
  speed: number
}

type Listener = (c: ClockState) => void

/** Deterministic pseudo-random number in [0,1) from a string. */
export function seededUnit(str: string) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 100000) / 100000
}

// Wall-clock based so the session keeps running while the device sleeps or the app is in the background.
const realNow = () => Date.now()

export class FlightSimulationEngine {
  readonly plan: FlightPlan
  readonly spec: AircraftSpec
  readonly route: FlightRoute
  readonly profile: FlightProfile

  // Anchored clock: simT = anchorSim + (realNow - anchorReal) / 1000 * speed.
  // Drift-free regardless of frame rate, background tabs or a sleeping device.
  private anchorReal = realNow()
  private anchorSim = 0
  private _speed: number = 1
  private _paused = true
  private listeners = new Set<Listener>()

  constructor(plan: FlightPlan) {
    this.plan = plan
    this.spec = AIRCRAFT[plan.aircraftId]
    this.route = calculateRoute(plan.origin, plan.destination, this.spec.takeoffRollM, this.spec.landingRollM)
    this.profile = buildFlightProfile(this.spec, this.route, seededUnit(`${plan.origin.iata}-${plan.destination.iata}-${plan.aircraftId}`))
    // Study session window: from the start of the takeoff roll until the aircraft has slowed down
    // after landing. Pushback/taxi are not part of the session.
    this.startT = this.profile.takeoffTime
    this.endT = this.profile.phases.find((p) => p.phase === 'LANDING')?.tEnd ?? this.profile.totalTime
    this.anchorSim = this.startT
  }

  /** Session start (s since off-block). */
  readonly startT: number
  /** Session end (s since off-block). */
  readonly endT: number

  /** Length of the study session in seconds. */
  get sessionDuration() {
    return this.endT - this.startT
  }

  // ---- Clock ------------------------------------------------------------------------------
  /** End of the simulated timeline (= end of the study session). */
  get totalTime() {
    return this.endT
  }
  get speed() {
    return this._speed
  }
  get paused() {
    return this._paused
  }

  /** Current simulation time in seconds since off-block. */
  now(): number {
    if (this._paused) return this.anchorSim
    const t = this.anchorSim + ((realNow() - this.anchorReal) / 1000) * this._speed
    if (t >= this.totalTime) {
      // freeze exactly at the end – the flight is complete
      this.anchorSim = this.totalTime
      this.anchorReal = realNow()
      this._paused = true
      this.emit()
      return this.totalTime
    }
    return t
  }

  private reanchor() {
    this.anchorSim = this.now()
    this.anchorReal = realNow()
  }

  play() {
    if (!this._paused) return
    if (this.anchorSim >= this.totalTime) return
    this.anchorReal = realNow()
    this._paused = false
    this.emit()
  }

  pause() {
    if (this._paused) return
    this.reanchor()
    this._paused = true
    this.emit()
  }

  toggle() {
    if (this._paused) this.play()
    else this.pause()
  }

  setSpeed(speed: number) {
    this.reanchor()
    this._speed = speed
    this.emit()
  }

  seek(t: number) {
    this.anchorSim = Math.max(this.startT, Math.min(this.totalTime, t))
    this.anchorReal = realNow()
    if (this.anchorSim >= this.totalTime) this._paused = true
    this.emit()
  }

  restart() {
    this.seek(this.startT)
    this._paused = true
    this.emit()
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  private emit() {
    const c = { paused: this._paused, speed: this._speed }
    this.listeners.forEach((l) => l(c))
  }

  // ---- State sampling -----------------------------------------------------------------------
  private frameIndex(t: number) {
    const f = this.profile.frames
    if (t <= f[0].t) return 0
    if (t >= f[f.length - 1].t) return f.length - 1
    let lo = 0
    let hi = f.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (f[mid].t <= t) lo = mid
      else hi = mid
    }
    return lo
  }

  /** Interpolated profile values at time t. */
  frameAt(t: number): ProfileFrame {
    const f = this.profile.frames
    const i = this.frameIndex(t)
    const a = f[i]
    const b = f[Math.min(i + 1, f.length - 1)]
    const span = b.t - a.t
    const k = span > 0 ? Math.max(0, Math.min(1, (t - a.t) / span)) : 0
    const L = (x: number, y: number) => x + (y - x) * k
    return { t, s: L(a.s, b.s), alt: L(a.alt, b.alt), gs: L(a.gs, b.gs), vs: L(a.vs, b.vs), phase: t >= this.totalTime ? 'ARRIVED' : a.phase }
  }

  phaseSpan(phase: FlightPhase) {
    return this.profile.phases.find((p) => p.phase === phase)
  }

  /** Altitude (ft MSL) as a function of path distance – used to draw the 3D flight path. */
  altitudeAtS(s: number): number {
    const f = this.profile.frames
    if (s <= f[0].s) return f[0].alt
    let lo = 0
    let hi = f.length - 1
    if (s >= f[hi].s) return f[hi].alt
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (f[mid].s <= s) lo = mid
      else hi = mid
    }
    const a = f[lo]
    const b = f[hi]
    const k = b.s - a.s > 0 ? (s - a.s) / (b.s - a.s) : 0
    return a.alt + (b.alt - a.alt) * k
  }

  sample(t = this.now()): FlightSnapshot {
    const fr = this.frameAt(t)
    const phase = fr.phase
    const span = this.phaseSpan(phase)
    const phaseProgress = span && span.tEnd > span.tStart ? Math.max(0, Math.min(1, (t - span.tStart) / (span.tEnd - span.tStart))) : 1
    const airborne = isAirborne(phase)
    const total = this.route.markers.total
    const w = airborne ? 1500 : 25
    let heading = trackAt(this.route, fr.s, w)

    if (phase === 'PUSHBACK') {
      const taxiHdg = trackAt(this.route, 0, 60)
      const e = phaseProgress < 0.13 ? 0 : Math.min(1, (phaseProgress - 0.13) / 0.74)
      const ease = e * e * (3 - 2 * e)
      heading = norm360(taxiHdg - 90 * (1 - ease))
    }

    // Bank from the rate of turn (coordinated turn: tan φ = v·ω / g)
    let bank = 0
    if (airborne && fr.gs > 60) {
      const d = 2500
      const h1 = trackAt(this.route, Math.max(0, fr.s - d), 600)
      const h2 = trackAt(this.route, Math.min(total, fr.s + d), 600)
      const v = fr.gs * KT
      const omega = (angleDiff(h1, h2) * Math.PI) / 180 / ((2 * d) / v)
      bank = Math.max(-25, Math.min(25, (Math.atan((v * omega) / 9.81) * 180) / Math.PI))
    }
    let pitch = 0
    if (phase === 'LIFTOFF' || airborne) pitch = Math.atan2(fr.vs / 196.85, Math.max(1, fr.gs * KT)) * (180 / Math.PI) + (phase === 'CRUISE' ? 2.5 : 3)
    if (phase === 'APPROACH' || phase === 'LANDING') pitch = Math.max(pitch, phase === 'LANDING' ? 0 : 2.5)
    if (phase === 'TAKEOFF_ROLL') pitch = 0

    const events = this.profile.events
    let lastEvent: FlightEvent | null = null
    let nextEvent: FlightEvent | null = null
    for (const e of events) {
      if (e.t <= t) lastEvent = e
      else {
        nextEvent = e
        break
      }
    }
    const aglFt = Math.max(0, fr.alt - (this.isDepartureSide(phase) ? this.plan.origin.elevationFt : this.plan.destination.elevationFt))
    const seatbelt = !(fr.alt > 10000 && (phase === 'CLIMB' || phase === 'CRUISE' || phase === 'DESCENT')) && phase !== 'ARRIVED'

    return {
      t,
      utc: this.plan.departureUtc + t * 1000,
      phase,
      phaseLabel: PHASES[phase].label,
      phaseProgress,
      position: positionAt(this.route, fr.s),
      vec: vecAt(this.route, fr.s),
      altFt: fr.alt,
      aglFt,
      gsKts: fr.gs,
      vsFpm: fr.vs,
      headingDeg: heading,
      bankDeg: bank,
      pitchDeg: pitch,
      s: fr.s,
      distFlownM: fr.s,
      distRemainingM: Math.max(0, total - fr.s),
      progress: Math.max(0, Math.min(1, fr.s / total)),
      elapsed: Math.max(0, t - this.startT),
      remaining: Math.max(0, this.totalTime - t),
      etaUtc: this.plan.departureUtc + this.totalTime * 1000,
      complete: t >= this.totalTime,
      seatbelt,
      lastEvent,
      nextEvent,
    }
  }

  private isDepartureSide(phase: FlightPhase) {
    return phase === 'PUSHBACK' || phase === 'TAXI_OUT' || phase === 'TAKEOFF_ROLL' || phase === 'LIFTOFF' || phase === 'CLIMB'
  }

  /** Summary numbers for planning screens. */
  get summary() {
    const p = this.profile
    return {
      blockTime: p.totalTime,
      studyTime: this.endT - this.startT,
      airTime: p.touchdownTime - p.takeoffTime,
      taxiOutTime: p.takeoffTime,
      cruiseAltFt: p.cruiseAltFt,
      finalCruiseAltFt: p.finalCruiseAltFt,
      pathKm: this.route.markers.total / 1000,
      gcKm: this.route.greatCircleM / 1000,
      arrivalUtc: this.plan.departureUtc + p.totalTime * 1000,
      takeoffUtc: this.plan.departureUtc + p.takeoffTime * 1000,
      landingUtc: this.plan.departureUtc + p.touchdownTime * 1000,
    }
  }
}

/** Builds an engine without a plan object – for previews in the planner. */
export function previewEngine(plan: FlightPlan) {
  return new FlightSimulationEngine(plan)
}
