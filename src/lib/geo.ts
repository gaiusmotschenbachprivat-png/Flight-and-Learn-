// Spherical geodesy on a mean-radius Earth. Pure math, no rendering dependencies.
import type { LatLon } from '../types'

export const EARTH_RADIUS_M = 6_371_008.8
export const FT = 0.3048
export const KT = 0.514444 // m/s per knot
export const NM = 1852

export type Vec3 = [number, number, number]

export const toRad = (d: number) => (d * Math.PI) / 180
export const toDeg = (r: number) => (r * 180) / Math.PI
export const normLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180
export const norm360 = (deg: number) => ((deg % 360) + 360) % 360

/** Unit vector for a geographic position (x towards 0°/0°, y north, z towards 90°W – matches three.js sphere UVs). */
export function toVec(p: LatLon): Vec3 {
  const la = toRad(p.lat)
  const lo = toRad(p.lon)
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)]
}

export function fromVec(v: Vec3): LatLon {
  const [x, y, z] = v
  const r = Math.hypot(x, y, z) || 1
  return { lat: toDeg(Math.asin(Math.max(-1, Math.min(1, y / r)))), lon: toDeg(Math.atan2(-z, x)) }
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s]
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2])
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (len(a) || 1))

/** Central angle between two unit vectors (numerically stable for tiny and antipodal angles). */
export function angleBetween(a: Vec3, b: Vec3) {
  return Math.atan2(len(cross(a, b)), dot(a, b))
}

/** Great-circle (haversine-equivalent) distance in metres. */
export function distance(a: LatLon, b: LatLon) {
  return angleBetween(toVec(a), toVec(b)) * EARTH_RADIUS_M
}

/** Initial true bearing from a to b in degrees. */
export function bearing(a: LatLon, b: LatLon) {
  const p1 = toRad(a.lat)
  const p2 = toRad(b.lat)
  const dl = toRad(b.lon - a.lon)
  const y = Math.sin(dl) * Math.cos(p2)
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)
  return norm360(toDeg(Math.atan2(y, x)))
}

/** Point reached from `p` travelling `distM` on initial bearing `brgDeg`. */
export function destinationPoint(p: LatLon, brgDeg: number, distM: number): LatLon {
  const d = distM / EARTH_RADIUS_M
  const b = toRad(brgDeg)
  const p1 = toRad(p.lat)
  const l1 = toRad(p.lon)
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b))
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2))
  return { lat: toDeg(p2), lon: normLon(toDeg(l2)) }
}

/** Spherical linear interpolation between unit vectors (great-circle interpolation). */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const omega = angleBetween(a, b)
  if (omega < 1e-12) return a
  const so = Math.sin(omega)
  const ka = Math.sin((1 - t) * omega) / so
  const kb = Math.sin(t * omega) / so
  return normalize([a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb])
}

/** Intermediate point on the great circle between a and b at fraction f. */
export function interpolateGreatCircle(a: LatLon, b: LatLon, f: number): LatLon {
  return fromVec(slerp(toVec(a), toVec(b), f))
}

/** Signed smallest difference b - a in degrees, range (-180, 180]. */
export function angleDiff(a: number, b: number) {
  const d = norm360(b - a)
  return d > 180 ? d - 360 : d
}

/** Formats a coordinate as e.g. 50°01.6′N 008°33.5′E */
export function formatLatLon(p: LatLon) {
  const f = (v: number, pos: string, neg: string, padDeg: number) => {
    const a = Math.abs(v)
    const deg = Math.floor(a)
    const min = (a - deg) * 60
    return `${String(deg).padStart(padDeg, '0')}°${min.toFixed(1).padStart(4, '0')}′${v >= 0 ? pos : neg}`
  }
  return `${f(p.lat, 'N', 'S', 2)} ${f(p.lon, 'E', 'W', 3)}`
}

export function formatDecimal(p: LatLon) {
  return `${p.lat.toFixed(4)}°, ${p.lon.toFixed(4)}°`
}

/** Approximate sub-solar point for a UTC timestamp (NOAA simplified algorithm). */
export function subSolarPoint(utcMs: number): LatLon {
  const d = utcMs / 86_400_000 + 2440587.5 - 2451545.0 // days since J2000
  const g = toRad(norm360(357.529 + 0.98560028 * d))
  const q = norm360(280.459 + 0.98564736 * d)
  const L = toRad(norm360(q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)))
  const e = toRad(23.439 - 0.00000036 * d)
  const decl = Math.asin(Math.sin(e) * Math.sin(L))
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L))
  const eqTimeDeg = q - norm360(toDeg(ra)) // equation of time in degrees
  const utcHours = ((utcMs / 3_600_000) % 24 + 24) % 24
  const lon = normLon(-15 * (utcHours - 12) - (((eqTimeDeg + 540) % 360) - 180))
  return { lat: toDeg(decl), lon }
}
