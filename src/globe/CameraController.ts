// Custom camera rig for a globe + moving aircraft.
//  - 'globe'  : orbit around the Earth, softly tracking the aircraft position
//  - 'free'   : orbit around the Earth, fully manual
//  - 'follow' : orbit around the aircraft in its local horizon frame (user can rotate / zoom)
//  - 'chase'  : locked behind the aircraft along its heading
// Mode changes blend smoothly in spherical space (never cutting through the globe).
import * as THREE from 'three'
import { localFrame } from './sphere'

export type CameraMode = 'globe' | 'free' | 'follow' | 'chase'

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const DEG = Math.PI / 180

export class CameraController {
  mode: CameraMode = 'free'
  /** Earth-orbit parameters */
  lat = 30
  lon = 0
  dist = 3.2
  /** Aircraft-orbit parameters (azimuth relative to north, elevation, distance in scene units) */
  az = 200
  el = 18
  near = 0.0016
  autoRotate = 0
  onUserInteract?: () => void

  private target = { lat: 30, lon: 0, dist: 3.2, az: 200, el: 18, near: 0.0016 }
  private blend = 1
  private fromPos = new THREE.Vector3()
  private fromLook = new THREE.Vector3()
  private fromUp = new THREE.Vector3(0, 1, 0)
  private pointers = new Map<number, { x: number; y: number }>()
  private pinchDist = 0
  private dom: HTMLElement
  private camera: THREE.PerspectiveCamera
  private lastLook = new THREE.Vector3()
  private lastUp = new THREE.Vector3(0, 1, 0)
  private aircraftPos = new THREE.Vector3(1, 0, 0)
  private aircraftHeading = 0
  enabled = true

  constructor(camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    this.camera = camera
    this.dom = dom
    dom.addEventListener('pointerdown', this.onDown)
    window.addEventListener('pointermove', this.onMove)
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onUp)
    dom.addEventListener('wheel', this.onWheel, { passive: false })
    dom.style.touchAction = 'none'
  }

  dispose() {
    this.dom.removeEventListener('pointerdown', this.onDown)
    window.removeEventListener('pointermove', this.onMove)
    window.removeEventListener('pointerup', this.onUp)
    window.removeEventListener('pointercancel', this.onUp)
    this.dom.removeEventListener('wheel', this.onWheel)
  }

  /** Switch mode with a smooth transition. */
  setMode(mode: CameraMode, opts: { dist?: number; near?: number; el?: number; az?: number } = {}) {
    this.fromPos.copy(this.camera.position)
    this.fromLook.copy(this.lastLook)
    this.fromUp.copy(this.lastUp)
    this.blend = 0
    this.mode = mode
    if (mode === 'follow' || mode === 'chase') {
      this.target.near = opts.near ?? (mode === 'chase' ? 0.0011 : 0.0028)
      this.target.el = opts.el ?? (mode === 'chase' ? 9 : 22)
      this.target.az = opts.az ?? this.aircraftHeading + 145
      this.near = this.target.near
      this.el = this.target.el
      this.az = this.target.az
    } else if (opts.dist) {
      this.target.dist = opts.dist
    }
  }

  /** Point the Earth-orbit camera at a location (used for route overview framing). */
  lookAtLatLon(lat: number, lon: number, dist: number, instant = false) {
    this.target.lat = clamp(lat, -80, 80)
    this.target.lon = lon
    this.target.dist = dist
    if (instant) {
      this.lat = this.target.lat
      this.lon = lon
      this.dist = dist
    }
  }

  setAircraft(pos: THREE.Vector3, headingDeg: number) {
    this.aircraftPos.copy(pos)
    this.aircraftHeading = headingDeg
  }

  get aircraftDistance() {
    return this.camera.position.distanceTo(this.aircraftPos)
  }

  // ---- input ----
  private onDown = (e: PointerEvent) => {
    if (!this.enabled) return
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
    }
  }

  private onMove = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId)
    if (!p || !this.enabled) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    p.x = e.clientX
    p.y = e.clientY
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (this.pinchDist > 0) this.zoom(this.pinchDist / d)
      this.pinchDist = d
      return
    }
    if (Math.abs(dx) + Math.abs(dy) < 0.5) return
    const h = this.dom.clientHeight || 800
    if (this.mode === 'globe' || this.mode === 'free') {
      if (this.mode === 'globe') {
        this.mode = 'free'
        this.onUserInteract?.()
      }
      const k = ((this.target.dist - 1) / h) * 70
      this.target.lon -= dx * k
      this.target.lat = clamp(this.target.lat + dy * k, -80, 80)
    } else {
      if (this.mode === 'chase') {
        this.mode = 'follow'
        this.onUserInteract?.()
      }
      this.target.az -= (dx / h) * 180
      this.target.el = clamp(this.target.el + (dy / h) * 120, -5, 85)
    }
  }

  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId)
    if (this.pointers.size < 2) this.pinchDist = 0
  }

  private onWheel = (e: WheelEvent) => {
    if (!this.enabled) return
    e.preventDefault()
    this.zoom(Math.exp(e.deltaY * 0.0012))
  }

  zoom(factor: number) {
    if (this.mode === 'globe' || this.mode === 'free') {
      this.target.dist = clamp(1 + (this.target.dist - 1) * factor, 1.12, 9)
    } else {
      this.target.near = clamp(this.target.near * factor, 0.00025, 1.2)
    }
  }

  // ---- per-frame update ----
  update(dt: number) {
    const k = 1 - Math.exp(-dt * 7)
    if (this.mode === 'globe') {
      // softly keep the aircraft in view
      const lat = Math.asin(clamp(this.aircraftPos.y / (this.aircraftPos.length() || 1), -1, 1)) / DEG
      const lon = Math.atan2(-this.aircraftPos.z, this.aircraftPos.x) / DEG
      this.target.lat = lat * 0.85
      this.target.lon = this.lon + wrap(lon - this.lon) * Math.min(1, dt * 1.5)
    }
    if (this.autoRotate && this.mode === 'free' && this.pointers.size === 0) this.target.lon += this.autoRotate * dt

    this.lat += (this.target.lat - this.lat) * k
    this.lon += wrap(this.target.lon - this.lon) * k
    this.dist += (this.target.dist - this.dist) * k
    this.az += wrap(this.target.az - this.az) * k
    this.el += (this.target.el - this.el) * k
    this.near = Math.exp(Math.log(this.near) + (Math.log(this.target.near) - Math.log(this.near)) * k)
    if (this.mode === 'chase') this.target.az = this.aircraftHeading + 180

    const pos = new THREE.Vector3()
    const look = new THREE.Vector3()
    const up = new THREE.Vector3()
    if (this.mode === 'globe' || this.mode === 'free') {
      const la = this.lat * DEG
      const lo = this.lon * DEG
      pos.set(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)).multiplyScalar(this.dist)
      look.set(0, 0, 0)
      up.set(0, 1, 0)
    } else {
      const U = this.aircraftPos.clone().normalize()
      const { east, north } = localFrame(U)
      const a = this.az * DEG
      const e = this.el * DEG
      const off = north
        .clone()
        .multiplyScalar(Math.cos(a) * Math.cos(e))
        .add(east.clone().multiplyScalar(Math.sin(a) * Math.cos(e)))
        .add(U.clone().multiplyScalar(Math.sin(e)))
      pos.copy(this.aircraftPos).addScaledVector(off, this.near)
      // never below the surface
      const minR = 1.00002
      if (pos.length() < minR) pos.setLength(minR)
      look.copy(this.aircraftPos)
      up.copy(U)
    }

    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 1.6)
      const t = easeInOut(this.blend)
      // interpolate direction on the sphere and radius in log space → no clipping through the Earth
      const r0 = this.fromPos.length()
      const r1 = pos.length()
      const d0 = this.fromPos.clone().normalize()
      const d1 = pos.clone().normalize()
      const ang = d0.angleTo(d1)
      const dir = ang > 1e-6 ? slerpVec(d0, d1, t) : d1
      // lift the camera on long transitions for a cinematic arc
      const arc = Math.sin(Math.PI * t) * Math.min(1.2, ang * 0.6)
      const r = Math.exp(Math.log(r0) + (Math.log(r1) - Math.log(r0)) * t) + arc
      pos.copy(dir.multiplyScalar(r))
      look.lerpVectors(this.fromLook, look, t)
      up.lerpVectors(this.fromUp, up, t).normalize()
    }

    this.camera.position.copy(pos)
    this.camera.up.copy(up)
    this.camera.lookAt(look)
    this.lastLook.copy(look)
    this.lastUp.copy(up)
  }
}

function wrap(d: number) {
  return ((((d + 180) % 360) + 360) % 360) - 180
}
function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
function slerpVec(a: THREE.Vector3, b: THREE.Vector3, t: number) {
  const ang = a.angleTo(b)
  const s = Math.sin(ang)
  return a
    .clone()
    .multiplyScalar(Math.sin((1 - t) * ang) / s)
    .add(b.clone().multiplyScalar(Math.sin(t * ang) / s))
}
