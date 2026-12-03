// Scene-space helpers. The Earth is a unit sphere; altitudes are exaggerated for legibility.
import * as THREE from 'three'
import { EARTH_RADIUS_M, type Vec3 } from '../lib/geo'

export const SPHERE_W = 256
export const SPHERE_H = 128
/** Vertical exaggeration of flight altitudes on the globe (11 km cruise → ~2% of the radius). */
export const ALT_EXAGGERATION = 12

export const metresToUnits = (m: number) => m / EARTH_RADIUS_M

export function v3(v: Vec3, out = new THREE.Vector3()) {
  return out.set(v[0], v[1], v[2])
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _n = new THREE.Vector3()
const _e1 = new THREE.Vector3()
const _e2 = new THREE.Vector3()

function gridVertex(ix: number, iy: number, out: THREE.Vector3) {
  const u = ix / SPHERE_W
  const v = iy / SPHERE_H
  const st = Math.sin(v * Math.PI)
  return out.set(-Math.cos(u * Math.PI * 2) * st, Math.cos(v * Math.PI), Math.sin(u * Math.PI * 2) * st)
}

function planeT(dir: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
  _e1.subVectors(b, a)
  _e2.subVectors(c, a)
  _n.crossVectors(_e1, _e2)
  const den = _n.dot(dir)
  if (Math.abs(den) < 1e-12) return Infinity
  const t = _n.dot(a) / den
  return t > 0 ? t : Infinity
}

/**
 * Exact radius of the *tessellated* globe mesh along a direction. A sphere made of flat
 * triangles sits up to a few hundred metres below the true sphere – ground objects (runways,
 * a taxiing aircraft) use this so they rest exactly on the rendered surface.
 */
export function surfaceRadius(dir: THREE.Vector3): number {
  const theta = Math.acos(Math.max(-1, Math.min(1, dir.y)))
  let phi = Math.atan2(dir.z, -dir.x)
  if (phi < 0) phi += Math.PI * 2
  const ix = Math.min(SPHERE_W - 1, Math.floor((phi / (Math.PI * 2)) * SPHERE_W))
  const iy = Math.min(SPHERE_H - 1, Math.floor((theta / Math.PI) * SPHERE_H))
  // Ray exit of a convex polyhedron = nearest face plane along the ray.
  // three.js splits each quad along the b–d diagonal: faces (a, b, d) and (b, c, d).
  gridVertex(ix + 1, iy, _a) // a
  gridVertex(ix, iy, _b) // b
  gridVertex(ix + 1, iy + 1, _c) // d
  const t1 = planeT(dir, _a, _b, _c)
  gridVertex(ix, iy + 1, _a) // c
  const t2 = planeT(dir, _b, _a, _c)
  const t = Math.min(t1, t2)
  return Number.isFinite(t) ? Math.min(1, t) : 1
}

/** Scene position for a unit direction and visual altitude in metres. */
export function placeOnGlobe(dir: THREE.Vector3, altM: number, out = new THREE.Vector3(), lift = 0) {
  const r = surfaceRadius(dir) + metresToUnits(Math.max(0, altM)) * ALT_EXAGGERATION + lift
  return out.copy(dir).multiplyScalar(r)
}

/** Local east / north / up frame at a unit direction. */
export function localFrame(up: THREE.Vector3, east = new THREE.Vector3(), north = new THREE.Vector3()) {
  east.set(0, 1, 0).cross(up)
  if (east.lengthSq() < 1e-10) east.set(1, 0, 0)
  east.normalize()
  north.crossVectors(up, east).normalize()
  return { east, north }
}
