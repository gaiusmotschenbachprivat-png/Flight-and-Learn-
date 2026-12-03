// GlobeVisualization core (imperative three.js). Reads all flight state from the
// FlightSimulationEngine each frame – it never computes flight state on its own.
import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import type { FlightSimulationEngine } from '../sim/FlightSimulationEngine'
import { vecAt } from '../sim/FlightRouteCalculator'
import { FT, subSolarPoint, toVec, angleBetween, fromVec } from '../lib/geo'
import type { Airport, Runway } from '../types'
import { AirportDatabase } from '../data/airportDatabase'
import { createAircraftModel, type AircraftModelHandle } from './AircraftModel'
import { CameraController, type CameraMode } from './CameraController'
import { atmosphereFragment, atmosphereVertex, earthFragment, earthVertex } from './earthShaders'
import { SPHERE_H, SPHERE_W, localFrame, metresToUnits, placeOnGlobe, surfaceRadius, v3 } from './sphere'

export type Stage = 'ambient' | 'preview' | 'flight'

const ACCENT = new THREE.Color('#5ea8ff')
const _q = new THREE.Quaternion()
const _m = new THREE.Matrix4()
const _v = new THREE.Vector3()

export class GlobeRenderer {
  private renderer: THREE.WebGLRenderer
  private labelRenderer: CSS2DRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  readonly controls: CameraController
  private earthMat: THREE.ShaderMaterial
  private atmoMat: THREE.ShaderMaterial
  private sunLight = new THREE.DirectionalLight('#fff6e8', 2.4)
  private routeGroup = new THREE.Group()
  private engine: FlightSimulationEngine | null = null
  private aircraft: AircraftModelHandle | null = null
  private flownLine: Line2 | null = null
  private headLine: Line2 | null = null
  private routeLine: Line2 | null = null
  private routeS: number[] = []
  private routePts: THREE.Vector3[] = []
  private lineMats: LineMaterial[] = []
  private labels: { obj: CSS2DObject; pos: THREE.Vector3 }[] = []
  private planeLabel: CSS2DObject | null = null
  private pulses: THREE.Sprite[] = []
  private stage: Stage = 'ambient'
  private container: HTMLElement
  private raf = 0
  private last = performance.now()
  private drawIn = 1
  private dimTarget = 1
  private dim = 1
  private viewShift = 0
  private viewShiftTarget = 0
  private textures: THREE.Texture[] = []
  private disposed = false
  private planeQuat = new THREE.Quaternion()
  private resizeObs: ResizeObserver
  onCameraModeChange?: (m: CameraMode) => void
  onError?: (msg: string) => void

  constructor(container: HTMLElement) {
    this.container = container
    this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.domElement.className = 'globe-canvas'
    container.appendChild(this.renderer.domElement)

    this.labelRenderer = new CSS2DRenderer()
    this.labelRenderer.domElement.className = 'globe-labels'
    container.appendChild(this.labelRenderer.domElement)

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.00001, 200)
    this.camera.position.set(0, 0, 3.2)
    this.controls = new CameraController(this.camera, this.renderer.domElement)
    this.controls.autoRotate = 2.2
    this.controls.onUserInteract = () => this.onCameraModeChange?.(this.controls.mode)

    // ---- Earth ----
    const loader = new THREE.TextureLoader()
    const base = import.meta.env.BASE_URL
    const tex = (file: string, srgb: boolean) => {
      const t = loader.load(`${base}textures/${file}`, undefined, undefined, () => this.onError?.(`Textur ${file} konnte nicht geladen werden.`))
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
      t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
      this.textures.push(t)
      return t
    }
    this.earthMat = new THREE.ShaderMaterial({
      uniforms: {
        dayMap: { value: tex('earth-day.jpg', true) },
        nightMap: { value: tex('earth-night.jpg', true) },
        waterMap: { value: tex('earth-water.png', false) },
        bumpMap: { value: tex('earth-bump.png', false) },
        sunDir: { value: new THREE.Vector3(1, 0, 0) },
        bumpScale: { value: 1.6 },
        dim: { value: 1 },
      },
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
    })
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, SPHERE_W, SPHERE_H), this.earthMat)
    earth.name = 'earth'
    this.scene.add(earth)

    this.atmoMat = new THREE.ShaderMaterial({
      uniforms: { sunDir: { value: new THREE.Vector3(1, 0, 0) }, dim: { value: 1 } },
      vertexShader: atmosphereVertex,
      fragmentShader: atmosphereFragment,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.065, 96, 48), this.atmoMat))

    this.scene.add(this.makeStars())
    this.scene.add(this.sunLight)
    this.scene.add(new THREE.AmbientLight('#7f94c4', 0.55))
    this.scene.add(new THREE.HemisphereLight('#9fc4ff', '#141a2a', 0.4))
    this.scene.add(this.routeGroup)

    this.resizeObs = new ResizeObserver(() => this.resize())
    this.resizeObs.observe(container)
    this.resize()
    this.loop()
  }

  // ------------------------------------------------------------------------------------------
  private makeStars() {
    const n = 4500
    const pos = new Float32Array(n * 3)
    const col = new Float32Array(n * 3)
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < n; i++) {
      const u = rnd() * 2 - 1
      const t = rnd() * Math.PI * 2
      const r = Math.sqrt(1 - u * u)
      pos.set([r * Math.cos(t) * 80, u * 80, r * Math.sin(t) * 80], i * 3)
      const b = 0.35 + rnd() * 0.65
      const warm = rnd()
      col.set([b * (0.85 + warm * 0.15), b * 0.9, b * (1.05 - warm * 0.2)], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const m = new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })
    return new THREE.Points(g, m)
  }

  private resize() {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    this.renderer.setSize(w, h, false)
    this.labelRenderer.setSize(w, h)
    this.camera.aspect = w / h
    this.applyViewShift()
    for (const m of this.lineMats) m.resolution.set(w, h)
  }

  private applyViewShift() {
    const w = this.container.clientWidth || 1
    const h = this.container.clientHeight || 1
    if (Math.abs(this.viewShift) > 0.001) this.camera.setViewOffset(w, h, -this.viewShift * w, 0, w, h)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
  }

  // ---- public API ------------------------------------------------------------------------
  setStage(stage: Stage, opts: { viewShift?: number; dim?: number } = {}) {
    const prev = this.stage
    this.stage = stage
    this.viewShiftTarget = opts.viewShift ?? 0
    this.dimTarget = opts.dim ?? 1
    this.controls.autoRotate = stage === 'flight' ? 0 : this.engine ? 0.6 : 2.2
    if (stage === 'flight' && prev !== 'flight') {
      this.setCameraMode('follow')
    } else if (stage !== 'flight' && prev === 'flight') {
      this.frameRoute()
    }
    if (this.aircraft) this.aircraft.group.visible = stage === 'flight'
    if (this.planeLabel) this.planeLabel.visible = stage === 'flight'
  }

  setCameraMode(mode: CameraMode) {
    if (mode === 'globe') this.controls.setMode('globe', { dist: 2.9 })
    else if (mode === 'free') {
      this.controls.setMode('free', { dist: this.controls.dist })
    } else this.controls.setMode(mode)
    this.onCameraModeChange?.(mode)
  }

  zoom(factor: number) {
    this.controls.zoom(factor)
  }

  setEngine(engine: FlightSimulationEngine | null) {
    if (engine === this.engine) return
    this.clearRoute()
    this.engine = engine
    if (!engine) {
      this.controls.autoRotate = 2.2
      return
    }
    this.buildRoute(engine)
    this.frameRoute()
    this.controls.autoRotate = this.stage === 'flight' ? 0 : 0.6
    if (this.stage === 'flight') this.setCameraMode('follow')
  }

  /** Frames the whole route (overview). */
  frameRoute(instant = false) {
    if (!this.engine) return
    const r = this.engine.route
    const mid = fromVec(vecAt(r, r.markers.total / 2))
    const ang = angleBetween(toVec(r.origin), toVec(r.destination))
    const dist = Math.min(4.8, 2.45 + ang * 1.45)
    this.controls.mode = 'free'
    this.controls.lookAtLatLon(mid.lat * 0.9, mid.lon, dist, instant)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.resizeObs.disconnect()
    this.controls.dispose()
    this.clearRoute()
    this.textures.forEach((t) => t.dispose())
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat?.dispose?.()
    })
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.labelRenderer.domElement.remove()
  }

  // ---- route construction -----------------------------------------------------------------
  private makeLine(points: THREE.Vector3[], color: THREE.ColorRepresentation, width: number, opacity: number, dashed = false) {
    const g = new LineGeometry()
    const arr: number[] = []
    for (const p of points) arr.push(p.x, p.y, p.z)
    g.setPositions(arr)
    const m = new LineMaterial({
      color: new THREE.Color(color).getHex(),
      linewidth: width,
      transparent: true,
      opacity,
      dashed,
      dashSize: 0.012,
      gapSize: 0.008,
      depthWrite: false,
    })
    m.resolution.set(this.container.clientWidth || 1, this.container.clientHeight || 1)
    this.lineMats.push(m)
    const l = new Line2(g, m)
    if (dashed) l.computeLineDistances()
    l.renderOrder = 2
    return l
  }

  private buildRoute(engine: FlightSimulationEngine) {
    const route = engine.route
    const total = route.markers.total
    const dep = engine.plan.origin.elevationFt
    const arr = engine.plan.destination.elevationFt

    // Sample s: route nodes + profile keyframes (captures climb / descent shape) – deduplicated.
    const sSet: number[] = [...route.cum]
    for (const f of engine.profile.frames) sSet.push(f.s)
    sSet.sort((a, b) => a - b)
    const ss: number[] = []
    for (const s of sSet) if (!ss.length || s - ss[ss.length - 1] > 60) ss.push(s)
    if (ss[ss.length - 1] < total) ss.push(total)
    this.routeS = ss
    const dir = new THREE.Vector3()
    this.routePts = ss.map((s) => {
      v3(vecAt(route, s), dir)
      const alt = engine.altitudeAtS(s)
      const ground = dep + (arr - dep) * (s / total)
      return placeOnGlobe(dir, (alt - ground) * FT, new THREE.Vector3(), metresToUnits(18))
    })
    const groundPts = ss.filter((_, i) => i % 2 === 0).map((s) => placeOnGlobe(v3(vecAt(route, s), dir), 0, new THREE.Vector3(), metresToUnits(30)))

    this.routeLine = this.makeLine(this.routePts, '#a9c6ff', 1.6, 0.55)
    this.routeGroup.add(this.routeLine)
    this.routeGroup.add(this.makeLine(groundPts, '#7aa2ff', 1, 0.16, true))
    this.flownLine = this.makeLine(this.routePts, ACCENT, 3.2, 1)
    this.flownLine.geometry.instanceCount = 0
    this.routeGroup.add(this.flownLine)
    this.headLine = this.makeLine([this.routePts[0], this.routePts[0].clone()], ACCENT, 3.2, 1)
    this.routeGroup.add(this.headLine)
    this.drawIn = 0

    // airports
    for (const [ap, runway, role] of [
      [engine.plan.origin, route.depRunway, 'dep'],
      [engine.plan.destination, route.arrRunway, 'arr'],
    ] as const) {
      this.addAirport(ap, runway, role)
    }

    // aircraft
    this.aircraft = createAircraftModel(engine.spec)
    this.aircraft.group.visible = this.stage === 'flight'
    this.routeGroup.add(this.aircraft.group)
    const el = document.createElement('div')
    el.className = 'globe-plane-label'
    el.textContent = engine.plan.flightNumber
    this.planeLabel = new CSS2DObject(el)
    this.planeLabel.visible = this.stage === 'flight'
    this.routeGroup.add(this.planeLabel)
  }

  private addAirport(ap: Airport, active: Runway, role: 'dep' | 'arr') {
    const dir = v3(toVec(ap))
    const pos = placeOnGlobe(dir, 0, new THREE.Vector3(), metresToUnits(25))

    // pulsing beacon (screen-space sprites)
    const tex = makeRingTexture()
    this.textures.push(tex)
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeDotTexture(), color: role === 'dep' ? '#8fc1ff' : '#ffffff', sizeAttenuation: false, depthWrite: false, transparent: true }))
    dot.scale.setScalar(0.018)
    dot.position.copy(pos)
    dot.renderOrder = 5
    this.routeGroup.add(dot)
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#5ea8ff', sizeAttenuation: false, depthWrite: false, transparent: true }))
    ring.position.copy(pos)
    ring.userData.phase = role === 'dep' ? 0 : 0.5
    ring.renderOrder = 5
    this.routeGroup.add(ring)
    this.pulses.push(ring)

    const el = document.createElement('div')
    el.className = 'globe-label'
    el.innerHTML = `<span class="code">${ap.iata}</span><span class="city">${escapeHtml(ap.city || ap.name)}</span>`
    const label = new CSS2DObject(el)
    label.position.copy(pos)
    label.center.set(-0.08, 1.1)
    this.routeGroup.add(label)
    this.labels.push({ obj: label, pos })

    // runways (all at the airport, active one highlighted)
    const all = AirportDatabase.runwayOptions(ap, active.headingDeg)
    const seen = new Set<string>()
    for (const r of all) {
      const key = [r.start, r.end].map((p) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).sort().join('|')
      if (seen.has(key)) continue
      seen.add(key)
      const isActive = Math.abs(r.start.lat - active.start.lat) + Math.abs(r.start.lon - active.start.lon) < 1e-6 ||
        Math.abs(r.end.lat - active.start.lat) + Math.abs(r.end.lon - active.start.lon) < 1e-6
      this.routeGroup.add(this.makeRunway(r, isActive))
    }
  }

  private makeRunway(r: Runway, active: boolean) {
    const a = v3(toVec(r.start))
    const b = v3(toVec(r.end))
    const mid = a.clone().add(b).normalize()
    const lenU = metresToUnits(r.lengthM)
    const widthU = metresToUnits(Math.max(r.widthM, 45) * 2.2)
    const g = new THREE.PlaneGeometry(widthU, lenU)
    const mat = new THREE.MeshBasicMaterial({ map: runwayTexture(active), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })
    const mesh = new THREE.Mesh(g, mat)
    const up = mid
    const fwd = b.clone().sub(a).normalize()
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    const x = new THREE.Vector3().crossVectors(fwd, up)
    _m.makeBasis(x, fwd, up)
    mesh.quaternion.setFromRotationMatrix(_m)
    mesh.position.copy(placeOnGlobe(mid, 0, new THREE.Vector3(), metresToUnits(4)))
    mesh.renderOrder = 1
    return mesh
  }

  private clearRoute() {
    this.aircraft?.dispose()
    this.aircraft = null
    for (const l of this.labels) l.obj.element.remove()
    this.planeLabel?.element.remove()
    this.planeLabel = null
    this.labels = []
    this.pulses = []
    this.routeGroup.traverse((o) => {
      const m = o as THREE.Mesh
      if (m === (this.routeGroup as unknown)) return
      m.geometry?.dispose?.()
      const mat = m.material as THREE.Material | undefined
      if (mat && !Array.isArray(mat)) {
        ;(mat as THREE.MeshBasicMaterial).map?.dispose?.()
        mat.dispose()
      }
    })
    this.routeGroup.clear()
    this.lineMats = []
    this.flownLine = this.headLine = this.routeLine = null
    this.routeS = []
    this.routePts = []
  }

  // ---- frame loop ---------------------------------------------------------------------------
  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const now = performance.now()
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    try {
      this.frame(dt, now / 1000)
    } catch (err) {
      console.error(err)
    }
  }

  private frame(dt: number, time: number) {
    const engine = this.engine
    const k = 1 - Math.exp(-dt * 3)
    this.dim += (this.dimTarget - this.dim) * k
    this.earthMat.uniforms.dim.value = this.dim
    this.atmoMat.uniforms.dim.value = this.dim
    if (Math.abs(this.viewShift - this.viewShiftTarget) > 0.0005) {
      this.viewShift += (this.viewShiftTarget - this.viewShift) * k
      this.applyViewShift()
    }

    // sun position from (simulated) UTC
    const snap = engine && this.stage === 'flight' ? engine.sample() : null
    const utc = snap ? snap.utc : engine ? engine.plan.departureUtc : Date.now()
    const sun = v3(toVec(subSolarPoint(utc)))
    this.earthMat.uniforms.sunDir.value.copy(sun)
    this.atmoMat.uniforms.sunDir.value.copy(sun)
    this.sunLight.position.copy(sun).multiplyScalar(10)

    if (engine && this.routeLine) {
      if (this.drawIn < 1) {
        this.drawIn = Math.min(1, this.drawIn + dt / 1.4)
        const n = Math.max(1, Math.floor(easeOut(this.drawIn) * (this.routePts.length - 1)))
        this.routeLine.geometry.instanceCount = n
      }
      for (const p of this.pulses) {
        const ph = (time * 0.6 + (p.userData.phase as number)) % 1
        p.scale.setScalar(0.02 + ph * 0.05)
        p.material.opacity = (1 - ph) * 0.8
      }
    }

    if (engine && snap && this.aircraft && this.flownLine && this.headLine) {
      const dir = v3(snap.vec)
      const ground = engine.plan.origin.elevationFt + (engine.plan.destination.elevationFt - engine.plan.origin.elevationFt) * (snap.s / engine.route.markers.total)
      const altM = Math.max(0, snap.altFt - ground) * FT
      const pos = placeOnGlobe(dir, altM, new THREE.Vector3())
      this.controls.setAircraft(pos, snap.headingDeg)

      // flown path
      let lo = 0
      let hi = this.routeS.length - 1
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1
        if (this.routeS[mid] <= snap.s) lo = mid
        else hi = mid
      }
      this.flownLine.geometry.instanceCount = lo
      const hp = this.routePts[lo]
      ;(this.headLine.geometry as LineGeometry).setPositions([hp.x, hp.y, hp.z, pos.x, pos.y, pos.z])

      // orientation: heading / pitch / bank in the local horizon frame
      const { east, north } = localFrame(dir)
      const hdg = (snap.headingDeg * Math.PI) / 180
      const fh = north.clone().multiplyScalar(Math.cos(hdg)).add(east.clone().multiplyScalar(Math.sin(hdg)))
      const pitch = (Math.max(-6, Math.min(18, snap.pitchDeg)) * Math.PI) / 180
      const fwd = fh.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(dir, Math.sin(pitch))
      const up = dir.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(fh, -Math.sin(pitch))
      const x = new THREE.Vector3().crossVectors(up, fwd)
      _m.makeBasis(x, up, fwd)
      _q.setFromRotationMatrix(_m)
      _q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (snap.bankDeg * Math.PI) / 180))
      if (this.planeQuat.angleTo(_q) > 1.2) this.planeQuat.copy(_q)
      else this.planeQuat.slerp(_q, 1 - Math.exp(-dt * 10))
      const g = this.aircraft.group
      g.quaternion.copy(this.planeQuat)
      g.position.copy(pos)

      const camDist = this.camera.position.distanceTo(pos)
      const realLen = metresToUnits(engine.spec.lengthM)
      const sc = Math.min(0.11, Math.max(realLen * 3, camDist * 0.055))
      g.scale.setScalar(sc)

      const onGround = snap.phase === 'PUSHBACK' || snap.phase === 'TAXI_OUT' || snap.phase === 'TAKEOFF_ROLL' || snap.phase === 'LANDING' || snap.phase === 'TAXI_IN' || snap.phase === 'ARRIVED'
      const gear = onGround || (snap.phase === 'LIFTOFF' && snap.aglFt < 400) || (snap.phase === 'APPROACH' && snap.aglFt < 2000) || (snap.phase === 'DESCENT' && snap.aglFt < 2000)
      this.aircraft.setGear(gear)
      const night = 1 - smooth(-0.1, 0.15, dir.dot(sun))
      this.aircraft.update(time, night)

      if (this.planeLabel) {
        this.planeLabel.position.copy(pos).addScaledVector(dir, sc * 0.4)
        const show = camDist > 0.25
        this.planeLabel.element.style.opacity = show ? '1' : '0'
        const fl = snap.altFt >= 18000 ? `FL${Math.round(snap.altFt / 100)}` : `${Math.round(snap.altFt).toLocaleString('de-DE')} ft`
        const txt = `${engine.plan.flightNumber} · ${fl}`
        if (this.planeLabel.element.textContent !== txt) this.planeLabel.element.textContent = txt
      }
    }

    this.controls.update(dt)

    // hide labels on the far side of the globe
    const camPos = this.camera.position
    const labelsOn = this.dimTarget > 0.8
    for (const l of this.labels) {
      _v.copy(camPos).sub(l.pos)
      const visible = labelsOn && _v.dot(l.pos) > 0 && _v.length() > 0.012
      l.obj.element.style.opacity = visible ? '1' : '0'
    }
    if (this.planeLabel && this.aircraft) {
      _v.copy(camPos).sub(this.aircraft.group.position)
      if (_v.dot(this.aircraft.group.position) < 0) this.planeLabel.element.style.opacity = '0'
    }

    // adaptive near plane for close-up views
    const altCam = camPos.length() - surfaceRadius(_v.copy(camPos).normalize())
    const near = Math.max(1e-6, Math.min(0.05, altCam * 0.05, this.controls.mode === 'follow' || this.controls.mode === 'chase' ? this.controls.near * 0.05 : 1))
    if (Math.abs(near - this.camera.near) / this.camera.near > 0.05) {
      this.camera.near = near
      this.camera.updateProjectionMatrix()
    }

    this.renderer.render(this.scene, this.camera)
    this.labelRenderer.render(this.scene, this.camera)
  }
}

// ---- small procedural textures --------------------------------------------------------------
function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function easeOut(t: number) {
  return 1 - Math.pow(1 - t, 3)
}
function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function makeRingTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.strokeStyle = 'white'
  g.lineWidth = 6
  g.beginPath()
  g.arc(64, 64, 56, 0, Math.PI * 2)
  g.stroke()
  return new THREE.CanvasTexture(c)
}

let dotTex: THREE.Texture | null = null
function makeDotTexture() {
  if (dotTex) return dotTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(0.35, 'rgba(255,255,255,1)')
  grd.addColorStop(0.45, 'rgba(94,168,255,0.7)')
  grd.addColorStop(1, 'rgba(94,168,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 64, 64)
  dotTex = new THREE.CanvasTexture(c)
  return dotTex
}

function runwayTexture(active: boolean) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 1024
  const g = c.getContext('2d')!
  g.fillStyle = active ? '#2a2f38' : '#22262d'
  g.fillRect(0, 0, 64, 1024)
  g.fillStyle = '#e8edf5'
  g.fillRect(3, 0, 2, 1024)
  g.fillRect(59, 0, 2, 1024)
  // threshold piano keys
  for (const y of [6, 1000]) for (let x = 8; x < 56; x += 6) g.fillRect(x, y, 3, 18)
  // touchdown zone
  for (const y of [60, 950]) {
    g.fillRect(14, y, 6, 22)
    g.fillRect(44, y, 6, 22)
  }
  // centreline
  for (let y = 40; y < 990; y += 28) g.fillRect(31, y, 2, 14)
  if (active) {
    g.fillStyle = 'rgba(94,168,255,0.9)'
    g.fillRect(0, 0, 2, 1024)
    g.fillRect(62, 0, 2, 1024)
  }
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 4
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export type { CameraMode }
// re-exported for convenience
export { surfaceRadius }
