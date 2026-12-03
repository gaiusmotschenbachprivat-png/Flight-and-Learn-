// Builds a time-parameterised vertical & speed profile of a complete flight by numerical
// integration of simple, aircraft-specific performance models.
// Output: keyframes (t, s, alt, gs, vs, phase) that the FlightSimulationEngine interpolates.
import type { FlightPhase } from '../types'
import type { AircraftSpec } from '../data/aircraft'
import type { FlightRoute } from './FlightRouteCalculator'
import { FT, KT } from '../lib/geo'

export interface ProfileFrame {
  t: number // s since off-block
  s: number // m along route path
  alt: number // ft MSL
  gs: number // kt ground speed (no wind)
  vs: number // ft/min
  phase: FlightPhase
}

export interface PhaseSpan {
  phase: FlightPhase
  tStart: number
  tEnd: number
  sStart: number
  sEnd: number
}

export interface FlightEvent {
  t: number
  label: string
  detail?: string
}

export interface FlightProfile {
  frames: ProfileFrame[]
  phases: PhaseSpan[]
  events: FlightEvent[]
  totalTime: number
  takeoffTime: number
  touchdownTime: number
  cruiseAltFt: number
  finalCruiseAltFt: number
  topOfClimbS: number
  topOfDescentS: number
  touchdownS: number
  touchdownVsFpm: number
  compressed: boolean
}

const GLIDE = Math.tan((3 * Math.PI) / 180)
const DT = 0.5
const REC = 2 // record a frame every 2 s of integration
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

class Recorder {
  frames: ProfileFrame[] = []
  private lastRec = -Infinity
  push(f: ProfileFrame, force = false) {
    if (force || f.t - this.lastRec >= REC - 1e-9) {
      this.frames.push({ ...f })
      this.lastRec = f.t
    }
  }
}

interface Segment {
  frames: ProfileFrame[]
  dist: number
  time: number
}

/** Integrates a phase in local coordinates (t and s start at 0). */
function integrate(
  phase: FlightPhase,
  init: { alt: number; gs: number },
  step: (st: { t: number; s: number; alt: number; gs: number }) => { gs: number; vs: number; done: boolean },
  maxT = 4 * 3600,
): Segment {
  const rec = new Recorder()
  const st = { t: 0, s: 0, alt: init.alt, gs: init.gs }
  let r = step(st)
  rec.push({ t: 0, s: 0, alt: st.alt, gs: r.gs, vs: r.vs, phase }, true)
  while (!r.done && st.t < maxT) {
    st.gs = r.gs
    st.s += r.gs * KT * DT
    st.alt += (r.vs / 60) * DT
    st.t += DT
    r = step(st)
    rec.push({ t: st.t, s: st.s, alt: st.alt, gs: r.gs, vs: r.vs, phase })
  }
  rec.push({ t: st.t, s: st.s, alt: st.alt, gs: r.gs, vs: r.vs, phase }, true)
  return { frames: rec.frames, dist: st.s, time: st.t }
}

/** Ground movement over a known distance: accelerate, roll, brake to a stop exactly at the end. */
function groundMove(phase: FlightPhase, alt: number, distM: number, vKts: number, v0Kts = 0, accel = 0.45): Segment {
  const rec = new Recorder()
  let t = 0
  let s = 0
  let v = v0Kts * KT
  rec.push({ t, s, alt, gs: v0Kts, vs: 0, phase }, true)
  const vmax = vKts * KT
  if (distM > 1) {
    while (distM - s > 0.25 && t < 3600) {
      const remain = distM - s
      const brake = (v * v) / (2 * accel)
      if (remain <= brake + v * DT) v = Math.max(0.6, v - accel * DT)
      else v = Math.min(vmax, v + accel * DT)
      s = Math.min(distM, s + v * DT)
      t += DT
      rec.push({ t, s, alt, gs: v / KT, vs: 0, phase })
    }
  }
  rec.push({ t, s: distM, alt, gs: 0, vs: 0, phase }, true)
  return { frames: rec.frames, dist: distM, time: t }
}

function tas(spec: AircraftSpec, ias: number, altMsl: number) {
  return Math.min(spec.cruiseTasKts, ias * (1 + (0.02 * Math.max(0, altMsl)) / 1000))
}

/** Picks a realistic cruise flight level: distance-limited and following the semicircular rule. */
export function chooseCruiseAltitude(spec: AircraftSpec, distanceKm: number, courseDeg: number) {
  const cap = Math.min(spec.cruiseAltFt, 12000 + distanceKm * 45)
  let fl = Math.floor(cap / 1000)
  const eastbound = courseDeg < 180
  if (fl >= 4) {
    if (eastbound && fl % 2 === 0) fl -= 1
    if (!eastbound && fl % 2 === 1) fl -= 1
  }
  return Math.max(4000, fl * 1000)
}

export function buildFlightProfile(spec: AircraftSpec, route: FlightRoute, seed = 0.5): FlightProfile {
  const depElev = route.origin.elevationFt
  const arrElev = route.destination.elevationFt
  const m = route.markers
  const distanceKm = route.greatCircleM / 1000

  // ---- Departure ground phases -------------------------------------------------------------
  const push: Segment = (() => {
    const rec = new Recorder()
    for (let t = 0; t <= 150; t += 5) {
      const gs = t < 20 || t > 130 ? 0 : 2.5
      rec.push({ t, s: 0, alt: depElev, gs, vs: 0, phase: 'PUSHBACK' }, true)
    }
    return { frames: rec.frames, dist: 0, time: 150 }
  })()
  const taxiOut = groundMove('TAXI_OUT', depElev, m.depThreshold, spec.taxiKts)
  // line-up & hold on the runway
  taxiOut.frames.push({ t: taxiOut.time + 45, s: m.depThreshold, alt: depElev, gs: 0, vs: 0, phase: 'TAXI_OUT' })
  taxiOut.time += 45

  const rwyLen = m.depRunwayEnd - m.depThreshold
  const rollDist = Math.min(spec.takeoffRollM, rwyLen * 0.85)
  const vr = spec.vrKts * KT
  const aRoll = (vr * vr) / (2 * rollDist)
  const roll = integrate('TAKEOFF_ROLL', { alt: depElev, gs: 0 }, (st) => {
    const v = Math.sqrt(2 * aRoll * Math.max(0, st.s)) / KT
    return { gs: Math.max(v, st.t === 0 ? 0 : 3), vs: 0, done: v >= spec.vrKts - 0.01 }
  })

  const v2plus = spec.v2Kts + 15
  const liftoff = integrate('LIFTOFF', { alt: depElev, gs: spec.vrKts }, (st) => {
    const agl = st.alt - depElev
    const rotate = clamp01((st.t - 2.5) / 4) // rotation ~2.5 s, then the climb builds up
    const vs = spec.climbRateFpm * 1.05 * rotate
    return { gs: lerp(spec.vrKts, v2plus, clamp01(agl / 1500)), vs, done: agl >= 1500 }
  })

  // ---- Climb / descent / approach as functions of the cruise altitude -----------------------
  const climbSpeed = (msl: number, agl: number) => {
    const ias = msl < 10000 ? 250 : lerp(250, 300, clamp01((msl - 10000) / 2000))
    const target = tas(spec, ias, msl)
    return agl < 3500 ? lerp(v2plus, target, clamp01((agl - 1500) / 2000)) : target
  }
  const makeClimb = (cruiseAlt: number) =>
    integrate('CLIMB', { alt: depElev + 1500, gs: v2plus }, (st) => {
      const frac = clamp01(st.alt / cruiseAlt)
      let vs = Math.max(600, spec.climbRateFpm * (1 - 0.68 * frac))
      // gentle level-off in the last 1000 ft
      const toGo = cruiseAlt - st.alt
      if (toGo < 1000) vs = Math.max(250, Math.min(vs, toGo * 1.2))
      return { gs: climbSpeed(st.alt, st.alt - depElev), vs, done: toGo <= 5 }
    })

  const appStartAlt = arrElev + 3000
  const makeDescent = (fromAlt: number) =>
    integrate('DESCENT', { alt: fromAlt, gs: spec.cruiseTasKts }, (st) => {
      const frac = clamp01(st.alt / fromAlt)
      let vs = -spec.descentRateFpm * (0.55 + 0.45 * frac)
      const toGo = st.alt - appStartAlt
      if (toGo < 800) vs = Math.min(-250, -toGo * 1.4)
      let ias: number
      if (st.alt > 12000) ias = 290
      else if (st.alt > 10000) ias = lerp(250, 290, (st.alt - 10000) / 2000)
      else ias = lerp(215, 250, clamp01((st.alt - appStartAlt) / Math.max(1, 10000 - appStartAlt)))
      const gs = Math.min(tas(spec, ias, st.alt), lerp(spec.cruiseTasKts, tas(spec, ias, st.alt), clamp01(st.t / 90)))
      return { gs, vs, done: toGo <= 5 }
    })

  // Final approach on a 3° glide path to the aiming point, followed by the flare.
  const glideDist = (3000 * FT) / GLIDE
  const touchdownFloor = 90 + seed * 190 // individual touchdown, ~90–280 ft/min
  const approach = integrate('APPROACH', { alt: appStartAlt, gs: 215 }, (st) => {
    const agl = st.alt - arrElev
    const gs =
      agl > 1500 ? lerp(spec.vappKts + 12, 215, clamp01((agl - 1500) / 1500)) : lerp(spec.vappKts, spec.vappKts + 12, clamp01((agl - 50) / 1450))
    let vs: number
    if (agl > 35) {
      // stay on the geometric glide path
      const targetAgl = ((glideDist - st.s) * GLIDE) / FT
      vs = -((gs * KT * GLIDE) / FT) * 60 + (targetAgl - agl) * 8
    } else {
      vs = -Math.max(touchdownFloor, agl * 14 + 60) // flare: sink rate bleeds off before touchdown
    }
    return { gs, vs, done: agl <= 0.3 }
  })
  const touchdownVs = approach.frames[approach.frames.length - 1].vs
  const aimS = m.arrThreshold + 300
  const appStartS = aimS - glideDist
  const touchdownS = appStartS + approach.dist

  // ---- Choose a cruise altitude that fits the available distance ---------------------------
  const tocMinS = m.depThreshold + roll.dist + liftoff.dist
  let cruiseAlt = chooseCruiseAltitude(spec, distanceKm, route.initialCourse)
  const minAlt = Math.max(depElev, arrElev) + 4000
  let climb = makeClimb(cruiseAlt)
  let finalAlt = cruiseAlt
  let descent = makeDescent(finalAlt)
  while (tocMinS + climb.dist + descent.dist > appStartS - 5000 && cruiseAlt - 1000 >= minAlt) {
    cruiseAlt -= 1000
    finalAlt = cruiseAlt
    climb = makeClimb(cruiseAlt)
    descent = makeDescent(finalAlt)
  }

  // Step climb on long sectors (+2000 ft roughly mid-cruise)
  let stepClimb: Segment | null = null
  const provisionalCruise = appStartS - descent.dist - (tocMinS + climb.dist)
  if (provisionalCruise > 3_500_000 && cruiseAlt + 4000 <= spec.ceilingFt) {
    finalAlt = cruiseAlt + 2000
    descent = makeDescent(finalAlt)
    stepClimb = integrate('CRUISE', { alt: cruiseAlt, gs: spec.cruiseTasKts }, (st) => ({
      gs: spec.cruiseTasKts,
      vs: Math.min(1000, Math.max(200, (finalAlt - st.alt) * 1.5)),
      done: finalAlt - st.alt <= 5,
    }))
  }

  // Compress climb/descent horizontally on extremely short hops so everything fits.
  let compressed = false
  const available = appStartS - tocMinS
  const needed = climb.dist + descent.dist + (stepClimb?.dist ?? 0)
  if (needed > available) {
    compressed = true
    const k = Math.max(0.05, available / needed)
    for (const seg of [climb, descent]) {
      for (const f of seg.frames) {
        f.s *= k
        f.gs *= k
      }
      seg.dist *= k
    }
    stepClimb = null
    finalAlt = cruiseAlt
  }

  // ---- Assemble the absolute timeline ------------------------------------------------------
  const frames: ProfileFrame[] = []
  const phases: PhaseSpan[] = []
  let T = 0
  const append = (seg: Segment, sOffset: number, phase: FlightPhase) => {
    const t0 = T
    for (const f of seg.frames) frames.push({ ...f, t: f.t + t0, s: f.s + sOffset })
    T = t0 + seg.time
    const last = phases[phases.length - 1]
    if (last && last.phase === phase) {
      last.tEnd = T
      last.sEnd = sOffset + seg.dist
    } else phases.push({ phase, tStart: t0, tEnd: T, sStart: sOffset, sEnd: sOffset + seg.dist })
  }
  const cruiseGs = compressed ? climb.frames[climb.frames.length - 1].gs : spec.cruiseTasKts
  const cruiseLeg = (fromS: number, toS: number, alt: number) => {
    const dur = Math.max(0, toS - fromS) / (cruiseGs * KT)
    return {
      frames: [
        { t: 0, s: 0, alt, gs: cruiseGs, vs: 0, phase: 'CRUISE' as FlightPhase },
        { t: dur, s: Math.max(0, toS - fromS), alt, gs: cruiseGs, vs: 0, phase: 'CRUISE' as FlightPhase },
      ],
      dist: Math.max(0, toS - fromS),
      time: dur,
    }
  }

  append(push, 0, 'PUSHBACK')
  append(taxiOut, 0, 'TAXI_OUT')
  const takeoffTime = T
  append(roll, m.depThreshold, 'TAKEOFF_ROLL')
  const liftoffTime = T
  append(liftoff, m.depThreshold + roll.dist, 'LIFTOFF')
  const climbStartS = m.depThreshold + roll.dist + liftoff.dist
  append(climb, climbStartS, 'CLIMB')
  const tocS = climbStartS + climb.dist
  const todS = appStartS - descent.dist
  if (stepClimb) {
    const stepAt = tocS + (todS - tocS - stepClimb.dist) * 0.45
    append(cruiseLeg(tocS, stepAt, cruiseAlt), tocS, 'CRUISE')
    append(stepClimb, stepAt, 'CRUISE')
    append(cruiseLeg(stepAt + stepClimb.dist, todS, finalAlt), stepAt + stepClimb.dist, 'CRUISE')
  } else {
    append(cruiseLeg(tocS, todS, cruiseAlt), tocS, 'CRUISE')
  }
  const todTime = T
  append(descent, todS, 'DESCENT')
  const appTime = T
  append(approach, appStartS, 'APPROACH')
  const touchdownTime = T

  // Landing: de-rotation & braking from touchdown to the runway exit.
  const rolloutDist = Math.max(300, m.arrRunwayEnd - touchdownS)
  const vtd = approach.frames[approach.frames.length - 1].gs * KT
  const vexit = 20 * KT
  const aBrake = (vtd * vtd - vexit * vexit) / (2 * rolloutDist)
  const landing = integrate('LANDING', { alt: arrElev, gs: vtd / KT }, (st) => {
    const v = Math.sqrt(Math.max(vexit * vexit, vtd * vtd - 2 * aBrake * st.s))
    return { gs: v / KT, vs: 0, done: st.s >= rolloutDist - 0.5 }
  })
  for (const f of landing.frames) f.alt = arrElev
  append(landing, touchdownS, 'LANDING')

  const taxiIn = groundMove('TAXI_IN', arrElev, Math.max(0, m.total - (touchdownS + landing.dist)), spec.taxiKts, 20)
  append(taxiIn, touchdownS + landing.dist, 'TAXI_IN')
  // engines shut down / parked
  frames.push({ t: T, s: m.total, alt: arrElev, gs: 0, vs: 0, phase: 'ARRIVED' })
  phases.push({ phase: 'ARRIVED', tStart: T, tEnd: T, sStart: m.total, sEnd: m.total })

  // Force monotonic time / distance (guards against tiny numeric overlaps).
  for (let i = 1; i < frames.length; i++) {
    if (frames[i].t < frames[i - 1].t) frames[i].t = frames[i - 1].t
    if (frames[i].s < frames[i - 1].s) frames[i].s = frames[i - 1].s
  }

  const fl = (a: number) => (a >= 18000 ? `FL${Math.round(a / 100)}` : `${Math.round(a).toLocaleString('de-DE')} ft`)
  const events: FlightEvent[] = [
    { t: 0, label: 'Pushback freigegeben', detail: 'Triebwerksstart' },
    { t: push.time, label: 'Rollen zur Startbahn', detail: `Piste ${route.depRunway.ident}` },
    { t: takeoffTime - 45, label: 'Line-up', detail: `Piste ${route.depRunway.ident}` },
    { t: takeoffTime, label: 'Startfreigabe – Startlauf', detail: `TOGA · V1/VR ${spec.vrKts} kt` },
    { t: liftoffTime, label: 'Rotate – Abheben', detail: `${spec.vrKts} kt` },
    { t: liftoffTime + 5, label: 'Fahrwerk eingefahren', detail: 'Positive rate' },
  ]
  const crossing = (alt: number, climbing: boolean) => {
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1]
      const b = frames[i]
      if (climbing ? a.alt < alt && b.alt >= alt : a.alt > alt && b.alt <= alt) {
        return a.t + ((alt - a.alt) / (b.alt - a.alt || 1)) * (b.t - a.t)
      }
    }
    return null
  }
  const up10 = crossing(10000, true)
  if (up10 !== null && cruiseAlt > 10500) events.push({ t: up10, label: 'FL100 durchflogen', detail: 'Anschnallzeichen aus' })
  events.push({ t: phases.find((p) => p.phase === 'CRUISE')!.tStart, label: 'Reiseflughöhe erreicht', detail: fl(cruiseAlt) })
  if (stepClimb) {
    const sc = crossing(cruiseAlt + 50, true)
    if (sc !== null) events.push({ t: sc, label: 'Step Climb', detail: `${fl(cruiseAlt)} → ${fl(finalAlt)}` })
  }
  events.push({ t: todTime, label: 'Top of Descent', detail: 'Sinkflug eingeleitet' })
  const down10 = crossing(10000, false)
  if (down10 !== null && finalAlt > 10500) events.push({ t: down10, label: 'FL100 durchflogen', detail: 'Anschnallzeichen an' })
  events.push({ t: appTime, label: 'Landeanflug', detail: `ILS Piste ${route.arrRunway.ident}` })
  const gearDown = crossing(arrElev + 2000, false)
  if (gearDown !== null) events.push({ t: gearDown, label: 'Fahrwerk ausgefahren', detail: 'Landing gear down' })
  const mins = crossing(arrElev + 200, false)
  if (mins !== null) events.push({ t: mins, label: 'Minimums', detail: 'Landing' })
  events.push({ t: touchdownTime, label: 'Aufsetzen', detail: `${Math.round(Math.abs(touchdownVs))} ft/min` })
  events.push({ t: touchdownTime + landing.time, label: 'Piste verlassen', detail: 'Rollen zum Gate' })
  events.push({ t: T, label: 'Parkposition erreicht', detail: 'Triebwerke aus' })
  events.sort((a, b) => a.t - b.t)

  return {
    frames,
    phases,
    events,
    totalTime: T,
    takeoffTime,
    touchdownTime,
    cruiseAltFt: cruiseAlt,
    finalCruiseAltFt: finalAlt,
    topOfClimbS: tocS,
    topOfDescentS: todS,
    touchdownS,
    touchdownVsFpm: touchdownVs,
    compressed,
  }
}
