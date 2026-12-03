// Flight map: real vector map (MapLibre GL + free OpenFreeMap tiles) in a light, Apple-Maps-like style,
// rendered as a globe when zoomed out. On top: route lines (map layers), airport pins (DOM) and a canvas
// overlay with the animated cartoon aircraft, its shadow, contrail puffs and drifting clouds.
import maplibregl, { type GeoJSONSource, type Map as MLMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Airport } from '../types'
import type { FlightSimulationEngine, FlightSnapshot } from '../sim/FlightSimulationEngine'
import { positionAt } from '../sim/FlightRouteCalculator'
import { appleStyle } from './appleStyle'
import { invMercY, mercY, unwrapLon } from './projection'
import { createCloudSprite, createPlaneSprite, createPuffSprite, silhouette } from './sprites'

export type MapStage = 'ambient' | 'preview' | 'flight'
export type MapView = 'follow' | 'route' | 'free'

const ROUTE_BLUE = '#0a84ff'
const MAX_ZOOM = 16.5

type GeoData = Parameters<GeoJSONSource['setData']>[0]
const line = (coords: number[][]): GeoData => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } })
const EMPTY: GeoData = { type: 'FeatureCollection', features: [] }

interface Cloud {
  x: number
  y: number
  size: number
  flip: boolean
}

export class MapRenderer {
  onError?: (msg: string) => void
  onViewChange?: (v: MapView) => void

  private container: HTMLElement
  private host: HTMLDivElement
  private map: MLMap
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private overlay: HTMLDivElement
  private raf = 0
  private disposed = false
  private loaded = false
  private lastFrame = performance.now()
  private time = 0
  private width = 1
  private height = 1
  private dpr = 1
  private errorShown = 0

  // camera state: x = lon (unwrapped), y = Mercator-y in degrees, span = degrees across the smaller screen side
  private center = { x: 10, y: mercY(48) }
  private span = 60
  private stage: MapStage = 'ambient'
  private view: MapView = 'follow'
  private viewShift = 0
  private userZoom = 1
  private focus: Airport | null = null
  private wpp = 0.01

  // flight
  private engine: FlightSimulationEngine | null = null
  private routePts: [number, number][] = []
  private routeS: number[] = []
  private planeX = 0
  private planeSprite: HTMLCanvasElement | null = null
  private planeShadow: HTMLCanvasElement | null = null
  private puffSprite = createPuffSprite()
  private cloudSprite = createCloudSprite()
  private cloudShadow = silhouette(this.cloudSprite, 'rgb(30,60,90)')
  private clouds: Cloud[] = []
  private puffs: { lon: number; lat: number; dx: number; dy: number; age: number }[] = []
  private puffTimer = 0
  private lastFlownUpdate = 0
  private pins: { el: HTMLDivElement; a: Airport }[] = []
  private cruiseSpan = 20
  private lastSnap: FlightSnapshot | null = null

  constructor(container: HTMLElement) {
    this.container = container
    this.host = document.createElement('div')
    // inline style: maplibre's stylesheet sets `position: relative` on the map container
    this.host.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
    container.appendChild(this.host)
    this.map = new maplibregl.Map({
      container: this.host,
      style: appleStyle(),
      center: [10, 48],
      zoom: 2.2,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      keyboard: false,
      maxZoom: MAX_ZOOM,
      renderWorldCopies: true,
      fadeDuration: 150,
    })
    this.map.touchZoomRotate.disableRotation()
    this.map.on('load', () => {
      this.loaded = true
      this.addRouteLayers()
      if (this.engine) this.updateRouteData()
    })
    this.map.on('error', (e) => {
      console.warn('map', e.error?.message ?? e)
      const now = Date.now()
      if (now - this.errorShown > 60_000 && !navigator.onLine) {
        this.errorShown = now
        this.onError?.('Kartendaten konnten nicht geladen werden (offline?). Der Lern-Timer läuft trotzdem weiter.')
      }
    })
    // the user taking over the camera switches to free view
    const takeOver = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent && this.view !== 'free') this.setView('free')
    }
    this.map.on('dragstart', takeOver)
    this.map.on('zoomstart', (e) => {
      const oe = e.originalEvent as Event | undefined
      if (oe && oe.type !== 'wheel') takeOver(e)
    })
    // mouse wheel in follow/route mode only scales the automatic zoom
    this.host.addEventListener(
      'wheel',
      (e) => {
        if (this.view === 'free') return
        e.preventDefault()
        e.stopPropagation()
        this.zoom(Math.exp(e.deltaY * 0.0022))
      },
      { capture: true, passive: false },
    )

    this.canvas = document.createElement('canvas')
    this.canvas.className = 'pointer-events-none absolute inset-0'
    this.ctx = this.canvas.getContext('2d')!
    container.appendChild(this.canvas)
    this.overlay = document.createElement('div')
    this.overlay.className = 'map-overlay'
    container.appendChild(this.overlay)

    this.makeClouds()
    this.resize()
    this.loop()
  }

  // ---- public API --------------------------------------------------------------------------
  setStage(stage: MapStage, opts: { viewShift?: number; focus?: Airport | null } = {}) {
    const changed = stage !== this.stage
    this.stage = stage
    this.viewShift = opts.viewShift ?? 0
    this.focus = opts.focus ?? null
    if (changed) {
      this.userZoom = 1
      this.setView(stage === 'flight' ? 'follow' : 'route')
    }
    this.updatePins()
  }

  setView(v: MapView) {
    if (v !== 'free' && this.view === 'free') this.syncFromMap()
    this.view = v
    if (v !== 'free') this.userZoom = 1
    this.onViewChange?.(v)
  }

  zoom(f: number) {
    if (this.view === 'free') {
      this.map.easeTo({ zoom: this.map.getZoom() - Math.log2(f), duration: 250 })
      return
    }
    this.userZoom = Math.max(0.15, Math.min(12, this.userZoom * f))
  }

  setEngine(engine: FlightSimulationEngine | null) {
    if (engine === this.engine) return
    this.engine = engine
    this.clearRoute()
    if (engine) this.buildRoute(engine)
    this.updatePins()
  }

  get currentView() {
    return this.view
  }

  resize() {
    const r = this.container.getBoundingClientRect()
    this.width = Math.max(1, r.width)
    this.height = Math.max(1, r.height)
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.canvas.width = Math.round(this.width * this.dpr)
    this.canvas.height = Math.round(this.height * this.dpr)
    this.canvas.style.width = `${this.width}px`
    this.canvas.style.height = `${this.height}px`
    this.map.resize()
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.map.remove()
    this.host.remove()
    this.canvas.remove()
    this.overlay.remove()
  }

  // ---- route ---------------------------------------------------------------------------------
  private clearRoute() {
    this.routePts = []
    this.routeS = []
    this.puffs = []
    this.lastSnap = null
    this.planeSprite = this.planeShadow = null
    if (this.loaded) {
      ;(this.map.getSource('route-rest') as GeoJSONSource | undefined)?.setData(EMPTY)
      ;(this.map.getSource('route-flown') as GeoJSONSource | undefined)?.setData(EMPTY)
    }
  }

  private buildRoute(engine: FlightSimulationEngine) {
    const route = engine.route
    const total = route.markers.total
    const n = Math.min(1500, Math.max(200, Math.round(total / 4000)))
    // the study flight starts on the runway: the taxi part before the takeoff roll is not drawn
    const s0 = engine.sample(engine.startT).s
    const near = Math.min(total / 4, 30_000)
    const sList: number[] = [s0]
    for (let s = Math.ceil(s0 / 250) * 250; s < near; s += 250) if (s > s0) sList.push(s)
    for (let i = 0; i <= n; i++) sList.push(Math.max(s0, near + ((total - 2 * near) * i) / n))
    for (let s = total - near; s <= total; s += 250) sList.push(s)
    sList.push(total)
    sList.sort((a, b) => a - b)
    let prevX = engine.plan.origin.lon
    for (const s of sList) {
      const p = positionAt(route, s)
      const x = unwrapLon(p.lon, prevX)
      prevX = x
      this.routePts.push([x, p.lat])
      this.routeS.push(s)
    }
    this.planeX = this.routePts[0][0]
    const spanDeg = route.greatCircleM / 111_320
    this.cruiseSpan = Math.max(7, Math.min(46, spanDeg * 0.55 + 4))
    this.planeSprite = createPlaneSprite(engine.plan.aircraftId)
    this.planeShadow = silhouette(this.planeSprite, 'rgb(20,40,60)')
    this.updateRouteData()
  }

  private addRouteLayers() {
    const m = this.map
    m.addSource('route-rest', { type: 'geojson', data: EMPTY })
    m.addSource('route-flown', { type: 'geojson', data: EMPTY })
    const layout = { 'line-cap': 'round', 'line-join': 'round' } as const
    m.addLayer({ id: 'route-rest-case', type: 'line', source: 'route-rest', layout, paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.9 } })
    m.addLayer({ id: 'route-rest', type: 'line', source: 'route-rest', layout: { 'line-join': 'round' }, paint: { 'line-color': ROUTE_BLUE, 'line-width': 3, 'line-dasharray': [1.6, 1.4], 'line-opacity': 0.9 } })
    m.addLayer({ id: 'route-flown-case', type: 'line', source: 'route-flown', layout, paint: { 'line-color': '#ffffff', 'line-width': 8 } })
    m.addLayer({ id: 'route-flown', type: 'line', source: 'route-flown', layout, paint: { 'line-color': ROUTE_BLUE, 'line-width': 5 } })
  }

  private updateRouteData() {
    if (!this.loaded) return
    ;(this.map.getSource('route-rest') as GeoJSONSource).setData(this.routePts.length ? line(this.routePts) : EMPTY)
    ;(this.map.getSource('route-flown') as GeoJSONSource).setData(EMPTY)
  }

  private updateFlown(snap: FlightSnapshot, now: number) {
    if (!this.loaded || now - this.lastFlownUpdate < 150) return
    this.lastFlownUpdate = now
    let i = 0
    while (i < this.routeS.length && this.routeS[i] <= snap.s) i++
    const pts = this.routePts.slice(0, Math.max(1, i))
    pts.push([this.planeX, snap.position.lat])
    ;(this.map.getSource('route-flown') as GeoJSONSource).setData(line(pts))
  }

  private updatePins() {
    for (const p of this.pins) p.el.remove()
    this.pins = []
    const list: Airport[] = this.engine ? [this.engine.plan.origin, this.engine.plan.destination] : this.focus ? [this.focus] : []
    list.forEach((a, i) => {
      const el = document.createElement('div')
      el.className = `map-pin ${i === 1 ? 'map-pin-dest' : ''}`
      el.innerHTML = `<span class="map-pin-dot"></span><span class="map-pin-label"><b>${a.iata}</b> ${(a.city || a.name).replace(/[<>&]/g, '')}</span>`
      this.overlay.appendChild(el)
      this.pins.push({ el, a })
    })
  }

  // ---- camera --------------------------------------------------------------------------------
  private altitudeSpan(aglFt: number) {
    const table: [number, number][] = [
      [0, 0.11],
      [800, 0.3],
      [3000, 1.1],
      [8000, 3.2],
      [16000, Math.min(this.cruiseSpan, 7.5)],
      [28000, this.cruiseSpan],
    ]
    if (aglFt <= 0) return table[0][1]
    for (let i = 1; i < table.length; i++) {
      if (aglFt <= table[i][0]) {
        const [a0, s0] = table[i - 1]
        const [a1, s1] = table[i]
        const k = (aglFt - a0) / (a1 - a0)
        return Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * k)
      }
    }
    return this.cruiseSpan
  }

  private targetView(snap: FlightSnapshot | null): { x: number; y: number; span: number } | null {
    if (this.view === 'free') return null
    const aspect = this.width / this.height
    if (this.engine && this.routePts.length && (this.view === 'route' || this.stage !== 'flight')) {
      let minX = Infinity
      let maxX = -Infinity
      let minY = Infinity
      let maxY = -Infinity
      for (const [x, lat] of this.routePts) {
        const y = mercY(lat)
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      }
      const w = (maxX - minX) * 1.35 + 1.5
      const h = (maxY - minY) * 1.5 + 1.5
      const span = aspect >= 1 ? Math.max(h, w / aspect) : Math.max(w, h * aspect)
      const sp = span / (1 - Math.abs(this.viewShift) * 1.6)
      return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, span: Math.max(2.5, sp) * this.userZoom }
    }
    if (this.engine && snap) return { x: this.planeX, y: mercY(snap.position.lat), span: this.altitudeSpan(snap.aglFt) * this.userZoom }
    if (this.focus) return { x: unwrapLon(this.focus.lon, this.center.x), y: mercY(this.focus.lat), span: 14 * this.userZoom }
    return { x: 12, y: mercY(42), span: 75 * this.userZoom }
  }

  private zoomForSpan(span: number) {
    const D = Math.min(this.width, this.height)
    return Math.max(0, Math.min(MAX_ZOOM, Math.log2((D * 360) / (512 * span))))
  }

  private syncFromMap() {
    const c = this.map.getCenter()
    this.center = { x: c.lng, y: mercY(c.lat) }
    const D = Math.min(this.width, this.height)
    this.span = (D * 360) / (512 * Math.pow(2, this.map.getZoom()))
  }

  // ---- frame loop ----------------------------------------------------------------------------
  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const now = performance.now()
    const dt = Math.min(0.25, (now - this.lastFrame) / 1000)
    this.lastFrame = now
    this.time += dt

    const snap = this.engine && this.routePts.length ? this.engine.sample() : null
    if (snap) {
      this.planeX = unwrapLon(snap.position.lon, this.planeX)
      this.lastSnap = snap
    }

    const target = this.targetView(snap)
    if (target) {
      const k = 1 - Math.exp(-dt * (this.stage === 'flight' && this.view === 'follow' ? 4 : 2.6))
      const tx = unwrapLon(target.x, this.center.x)
      this.center.x += (tx - this.center.x) * k
      this.center.y += (target.y - this.center.y) * k
      this.span = Math.exp(Math.log(this.span) + (Math.log(target.span) - Math.log(this.span)) * (1 - Math.exp(-dt * 2.2)))
      const shift = this.viewShift * this.width * 2
      this.map.jumpTo({
        center: [((((this.center.x + 180) % 360) + 360) % 360) - 180, invMercY(Math.max(-80, Math.min(80, this.center.y)))],
        zoom: this.zoomForSpan(this.span),
        padding: { left: Math.max(0, shift), right: Math.max(0, -shift), top: 0, bottom: 0 },
      })
    } else {
      this.syncFromMap()
    }
    this.wpp = this.span / Math.min(this.width, this.height)

    this.draw(dt, now)
  }

  private project(lon: number, lat: number) {
    return this.map.project([lon, lat])
  }

  private draw(dt: number, now: number) {
    const ctx = this.ctx
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, this.width, this.height)
    const lng = this.map.getCenter().lng

    this.drawClouds(ctx, lng)
    if (this.engine && this.lastSnap) {
      this.updateFlown(this.lastSnap, now)
      this.drawAircraft(ctx, this.lastSnap, dt, lng)
    }
    const closeUp = this.span < 0.5
    for (const p of this.pins) {
      const s = this.project(unwrapLon(p.a.lon, lng), p.a.lat)
      p.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`
      p.el.classList.toggle('map-pin-close', closeUp)
    }
  }

  // ---- clouds --------------------------------------------------------------------------------
  private makeClouds() {
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    for (let i = 0; i < 2000; i++) {
      const lat = Math.asin(rnd() * 2 - 1) * (180 / Math.PI) * 0.9
      this.clouds.push({ x: rnd() * 360 - 180, y: mercY(lat), size: 0.5 + rnd() * 0.9, flip: rnd() < 0.5 })
    }
  }

  private drawClouds(ctx: CanvasRenderingContext2D, lng: number) {
    const alpha = Math.min(1, Math.max(0, (this.span - 2.5) / 6))
    if (alpha <= 0.01 || this.span > 60) return
    const drift = this.time * 0.035
    const halfX = (this.span * Math.max(1, this.width / this.height)) / 2 + 3
    const halfY = (this.span * Math.max(1, this.height / this.width)) / 2 + 3
    const cy = mercY(this.map.getCenter().lat)
    const pxPerDeg = 1 / this.wpp
    for (const cl of this.clouds) {
      const x = unwrapLon(cl.x + drift, lng)
      if (Math.abs(x - lng) > halfX || Math.abs(cl.y - cy) > halfY) continue
      const p = this.project(x, invMercY(cl.y))
      const size = Math.min(220, cl.size * 1.25 * pxPerDeg)
      if (size < 10) continue
      ctx.globalAlpha = 0.12 * alpha
      ctx.drawImage(this.cloudShadow, p.x - size / 2 + size * 0.18, p.y - size / 2 + size * 0.22, size, size)
      ctx.globalAlpha = 0.92 * alpha
      if (cl.flip) {
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.scale(-1, 1)
        ctx.drawImage(this.cloudSprite, -size / 2, -size / 2, size, size)
        ctx.restore()
      } else ctx.drawImage(this.cloudSprite, p.x - size / 2, p.y - size / 2, size, size)
    }
    ctx.globalAlpha = 1
  }

  // ---- aircraft ------------------------------------------------------------------------------
  private drawAircraft(ctx: CanvasRenderingContext2D, snap: FlightSnapshot, dt: number, lng: number) {
    if (!this.planeSprite || !this.planeShadow) return
    const spec = this.engine!.spec
    const alt = Math.max(0, Math.min(1, snap.aglFt / 30000))
    const airborne = snap.aglFt > 20
    const bob = airborne ? 1 + 0.018 * Math.sin(this.time * 2.1) : 1
    const size = (spec.wingspanM > 60 ? 84 : 74) * (1 + 0.28 * Math.sqrt(alt)) * bob
    const bank = Math.max(-25, Math.min(25, snap.bankDeg))
    const squash = 1 - (Math.abs(bank) / 25) * 0.12
    const p = this.project(unwrapLon(snap.position.lon, lng), snap.position.lat)
    const hdg = (snap.headingDeg * Math.PI) / 180
    const fx = Math.sin(hdg)
    const fy = -Math.cos(hdg)

    // contrail puffs (stored geographically, drifting backwards on screen)
    this.puffTimer -= dt
    if (airborne && snap.aglFt > 1500 && !this.engine!.paused && this.puffTimer <= 0) {
      this.puffTimer = 0.09
      for (const side of [-1, 1]) {
        const ox = -fx * size * 0.18 - fy * size * 0.2 * side
        const oy = -fy * size * 0.18 + fx * size * 0.2 * side
        const ll = this.map.unproject([p.x + ox, p.y + oy])
        this.puffs.push({ lon: ll.lng, lat: ll.lat, dx: -fx, dy: -fy, age: 0 })
      }
      if (this.puffs.length > 46) this.puffs.splice(0, this.puffs.length - 46)
    }
    const LIFE = 1.6
    this.puffs = this.puffs.filter((q) => (q.age += dt) < LIFE)
    for (const q of this.puffs) {
      const k = q.age / LIFE
      const s = this.project(unwrapLon(q.lon, lng), q.lat)
      const r = 16 * (0.5 + k * 1.3)
      ctx.globalAlpha = (1 - k) * 0.85 * Math.min(1, alt * 4)
      ctx.drawImage(this.puffSprite, s.x + q.dx * k * 60 - r / 2, s.y + q.dy * k * 60 - r / 2, r, r)
    }

    // shadow, offset by altitude
    const off = 3 + 26 * Math.sqrt(alt)
    const ss = size * (1 - 0.18 * alt)
    ctx.globalAlpha = 0.3 - 0.12 * alt
    this.drawRotated(ctx, this.planeShadow, p.x + off * 0.8, p.y + off, hdg, ss * squash, ss)
    ctx.globalAlpha = 1
    this.drawRotated(ctx, this.planeSprite, p.x, p.y, hdg, size * squash, size)
  }

  private drawRotated(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, rot: number, w: number, h: number) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    ctx.drawImage(img, -w / 2, -h / 2, w, h)
    ctx.restore()
  }
}
