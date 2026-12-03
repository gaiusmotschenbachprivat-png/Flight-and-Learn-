// FlightRouteCalculator: builds the full ground + air path of a flight
// gate → departure runway → great circle → final approach → arrival runway → gate.
import type { Airport, LatLon, Runway } from '../types'
import { AirportDatabase } from '../data/airportDatabase'
import {
  EARTH_RADIUS_M,
  type Vec3,
  add,
  angleBetween,
  angleDiff,
  bearing,
  destinationPoint,
  distance,
  fromVec,
  normalize,
  scale,
  slerp,
  toVec,
} from '../lib/geo'

export interface RouteMarkers {
  depThreshold: number
  depRunwayEnd: number
  arrThreshold: number
  arrRunwayEnd: number
  total: number
}

export interface FlightRoute {
  origin: Airport
  destination: Airport
  depRunway: Runway
  arrRunway: Runway
  /** Densified path as unit vectors and their cumulative distance (m). */
  vecs: Vec3[]
  cum: number[]
  markers: RouteMarkers
  greatCircleM: number
  initialCourse: number
  finalCourse: number
}

interface Node {
  v: Vec3
  key?: keyof Omit<RouteMarkers, 'total'>
}

const FINAL_APPROACH_M = 22_000
const CLIMB_OUT_M = 7_000

function pickRunway(options: Runway[], course: number, minLength: number) {
  let best = options[0]
  let bestScore = Infinity
  for (const r of options) {
    const diff = Math.abs(angleDiff(course, r.headingDeg))
    const shortPenalty = r.lengthM < minLength ? 90 + (minLength - r.lengthM) / 20 : 0
    const score = diff + shortPenalty - Math.min(r.lengthM, 4000) / 400
    if (score < bestScore) {
      bestScore = score
      best = r
    }
  }
  return best
}

/** Replaces sharp interior corners with quadratic Bézier arcs (in 3D, re-projected to the sphere). */
function roundCorner(prev: Vec3, corner: Vec3, next: Vec3, radiusM: number): Vec3[] {
  const r = radiusM / EARTH_RADIUS_M
  const a1 = angleBetween(prev, corner)
  const a2 = angleBetween(corner, next)
  const ra = Math.min(r, a1 * 0.45, a2 * 0.45)
  if (ra <= 0) return [corner]
  const p0 = slerp(corner, prev, ra / a1)
  const p2 = slerp(corner, next, ra / a2)
  const out: Vec3[] = []
  const n = 14
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const k0 = (1 - t) * (1 - t)
    const k1 = 2 * (1 - t) * t
    const k2 = t * t
    out.push(normalize(add(add(scale(p0, k0), scale(corner, k1)), scale(p2, k2))))
  }
  return out
}

export function calculateRoute(origin: Airport, destination: Airport, takeoffRollM: number, landingRollM: number): FlightRoute {
  const initialCourse = bearing(origin, destination)
  const finalCourse = (bearing(destination, origin) + 180) % 360
  const depRunway = pickRunway(AirportDatabase.runwayOptions(origin, initialCourse), initialCourse, takeoffRollM * 1.25)
  const arrRunway = pickRunway(AirportDatabase.runwayOptions(destination, finalCourse), finalCourse, landingRollM * 1.4)

  const depHdg = depRunway.headingDeg
  const arrHdg = arrRunway.headingDeg
  const climbFix = destinationPoint(depRunway.end, depHdg, CLIMB_OUT_M)
  const finalFix = destinationPoint(arrRunway.start, arrHdg + 180, FINAL_APPROACH_M)
  const turnOff = destinationPoint(arrRunway.start, arrHdg, Math.min(arrRunway.lengthM - 150, landingRollM + 450))

  // Coarse nodes. The airborne corners (climb fix, final fix) get rounded into smooth turns.
  const gate = (a: Airport): LatLon => a
  const nodes: Node[] = [
    { v: toVec(gate(origin)) },
    { v: toVec(depRunway.start), key: 'depThreshold' },
    { v: toVec(depRunway.end), key: 'depRunwayEnd' },
  ]
  const enroute: Vec3[] = [toVec(depRunway.end), toVec(climbFix), toVec(finalFix), toVec(arrRunway.start)]
  // Turn radius grows with the course change so long-haul turns look like real standard-rate turns.
  const turnRadius = (a: Vec3, b: Vec3, c: Vec3) => {
    const h1 = bearing(fromVec(a), fromVec(b))
    const h2 = bearing(fromVec(b), fromVec(c))
    return 3000 + Math.abs(angleDiff(h1, h2)) * 60
  }
  const climbArc = roundCorner(enroute[0], enroute[1], enroute[2], turnRadius(enroute[0], enroute[1], enroute[2]))
  const finalArc = roundCorner(enroute[1], enroute[2], enroute[3], turnRadius(enroute[1], enroute[2], enroute[3]))
  for (const v of climbArc) nodes.push({ v })
  for (const v of finalArc) nodes.push({ v })
  nodes.push({ v: toVec(arrRunway.start), key: 'arrThreshold' })
  nodes.push({ v: toVec(turnOff), key: 'arrRunwayEnd' })
  nodes.push({ v: toVec(gate(destination)) })

  // Densify along great circles (max ~15 km per segment) and accumulate distances.
  const vecs: Vec3[] = [nodes[0].v]
  const cum: number[] = [0]
  const markers: RouteMarkers = { depThreshold: 0, depRunwayEnd: 0, arrThreshold: 0, arrRunwayEnd: 0, total: 0 }
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1].v
    const b = nodes[i].v
    const ang = angleBetween(a, b)
    const segM = ang * EARTH_RADIUS_M
    if (segM < 0.5) {
      if (nodes[i].key) markers[nodes[i].key!] = cum[cum.length - 1]
      continue
    }
    const steps = Math.max(1, Math.ceil(segM / 15_000))
    for (let s = 1; s <= steps; s++) {
      vecs.push(s === steps ? b : slerp(a, b, s / steps))
      cum.push(cum[cum.length - 1] + segM / steps)
    }
    if (nodes[i].key) markers[nodes[i].key!] = cum[cum.length - 1]
  }
  markers.total = cum[cum.length - 1]

  return {
    origin,
    destination,
    depRunway,
    arrRunway,
    vecs,
    cum,
    markers,
    greatCircleM: distance(origin, destination),
    initialCourse,
    finalCourse,
  }
}

/** Binary search for the segment containing path distance s. */
function segmentAt(route: FlightRoute, s: number) {
  const { cum } = route
  if (s <= 0) return 0
  if (s >= cum[cum.length - 1]) return cum.length - 2
  let lo = 0
  let hi = cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (cum[mid] <= s) lo = mid
    else hi = mid
  }
  return lo
}

/** Unit vector of the position at path distance s (continuous great-circle interpolation). */
export function vecAt(route: FlightRoute, s: number): Vec3 {
  const i = segmentAt(route, s)
  const a = route.vecs[i]
  const b = route.vecs[i + 1] ?? a
  const segLen = route.cum[i + 1] - route.cum[i] || 1
  const t = Math.max(0, Math.min(1, (s - route.cum[i]) / segLen))
  return slerp(a, b, t)
}

export function positionAt(route: FlightRoute, s: number): LatLon {
  return fromVec(vecAt(route, s))
}

/** Smoothed true track at path distance s, measured over a window of ±w metres. */
export function trackAt(route: FlightRoute, s: number, w = 800): number {
  const total = route.markers.total
  const a = Math.max(0, Math.min(total - 1, s - w))
  const b = Math.min(total, Math.max(a + 1, s + w))
  return bearing(positionAt(route, a), positionAt(route, b))
}
