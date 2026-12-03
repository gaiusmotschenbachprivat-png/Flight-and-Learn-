// Stylised, animated 2D flight map (WebGL via three.js, orthographic Web-Mercator).
// Layers: ocean (waves, coastal foam) → land (toon "nature" colours from satellite + relief) → coast & borders →
// trees/mountains → route → runways → clouds → aircraft + contrail. Labels and pins are DOM overlays.
import * as THREE from 'three'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import type { Airport, Runway } from '../types'
import type { FlightSimulationEngine, FlightSnapshot } from '../sim/FlightSimulationEngine'
import { positionAt } from '../sim/FlightRouteCalculator'
import { loadMapData, type MapData } from './mapData'
import { MAX_LAT, mercY, metresToWorld, unwrapLon } from './projection'
import { ATLAS_COLS, ATLAS_ROWS, SPRITE, createAtlas, createPlaneSprite } from './sprites'

export type MapStage = 'ambient' | 'preview' | 'flight'
export type MapView = 'follow' | 'route' | 'free'

const COPIES = [-360, 0, 360]
const Y_LIMIT = mercY(MAX_LAT)

// ---------------------------------------------------------------------------------------------
// Shaders
const COMMON = /* glsl */ `
  varying vec2 vW;
  vec2 uvOf(vec2 w) {
    float lat = degrees(2.0 * atan(exp(radians(w.y))) - 1.5707963);
    return vec2(fract((w.x + 180.0) / 360.0), (lat + 90.0) / 180.0);
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`
const WORLD_VERT = /* glsl */ `
  varying vec2 vW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xy;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`
const OCEAN_FRAG = /* glsl */ `
  uniform sampler2D uCoast;
  uniform float uTime;
  uniform float uSpan;
  ${COMMON}
  float waves(vec2 w, float cell) {
    vec2 g = w / vec2(cell * 1.6, cell);
    vec2 id = floor(g);
    vec2 f = fract(g);
    float h = hash(id);
    if (h < 0.5) return 0.0;
    vec2 c = vec2(0.25 + 0.5 * hash(id + 3.1), 0.3 + 0.4 * hash(id + 7.7));
    vec2 p = f - c;
    float len = 0.15;
    if (abs(p.x) > len) return 0.0;
    float y = 0.045 * sin(p.x / len * 6.2831 + uTime * 1.3 + h * 20.0);
    float d = abs(p.y - y);
    float fade = 1.0 - smoothstep(len * 0.55, len, abs(p.x));
    float bob = 0.55 + 0.45 * sin(uTime * 0.9 + h * 30.0);
    return smoothstep(0.024, 0.01, d) * fade * bob;
  }
  void main() {
    vec4 cst = texture2D(uCoast, uvOf(vW));
    float near = cst.r, mid = cst.g, far = cst.b;
    vec3 deep = vec3(0.27, 0.60, 0.88);
    vec3 midc = vec3(0.38, 0.73, 0.94);
    vec3 shallow = vec3(0.58, 0.87, 0.97);
    vec3 c = mix(deep, midc, smoothstep(0.0, 0.3, far));
    c = mix(c, shallow, smoothstep(0.06, 0.55, mid));
    c *= 0.97 + 0.05 * noise(vW * 0.35 + uTime * 0.03);
    float r = sin(mid * 24.0 - uTime * 1.2);
    float ring = smoothstep(0.7, 0.95, r) * smoothstep(0.05, 0.2, mid) * (1.0 - smoothstep(0.42, 0.6, mid));
    c = mix(c, vec3(1.0), ring * 0.32);
    c = mix(c, vec3(0.94, 0.99, 1.0), smoothstep(0.28, 0.48, near) * 0.85);
    float lv = log2(max(uSpan, 0.05) / 5.0);
    float l0 = floor(lv);
    float m = mix(waves(vW, exp2(l0)), waves(vW + 17.0, exp2(l0 + 1.0)), lv - l0);
    c = mix(c, vec3(0.88, 0.96, 1.0), m * 0.6 * (1.0 - smoothstep(0.03, 0.3, mid)));
    gl_FragColor = vec4(c, 1.0);
  }
`
const LAND_FRAG = /* glsl */ `
  uniform sampler2D uDay;
  uniform sampler2D uBump;
  uniform sampler2D uCoast;
  uniform float uSpan;
  ${COMMON}
  // close-up patchwork of fields (only visible when zoomed in near airports)
  float fields(vec2 w, float cell) {
    vec2 g = w / cell;
    vec2 id = floor(g + 0.3 * vec2(noise(g * 0.5), noise(g * 0.5 + 9.0)));
    return hash(id);
  }
  void main() {
    vec2 uv = uvOf(vW);
    float lat = uv.y * 180.0 - 90.0;
    vec3 t = texture2D(uDay, uv).rgb;
    float lum = dot(t, vec3(0.299, 0.587, 0.114));
    float rg = t.r / (t.g + 1e-3);
    float veg = 1.0 - smoothstep(0.98, 1.1, rg);
    float dense = (1.0 - smoothstep(0.72, 0.88, rg)) * (1.0 - smoothstep(0.12, 0.2, lum));
    vec3 forest = vec3(0.40, 0.74, 0.45);
    vec3 meadow = vec3(0.62, 0.85, 0.50);
    vec3 steppe = vec3(0.86, 0.86, 0.58);
    vec3 sand = vec3(0.97, 0.89, 0.66);
    vec3 green = mix(meadow, forest, smoothstep(0.35, 0.65, dense));
    vec3 dry = mix(steppe, sand, smoothstep(0.3, 0.42, lum));
    vec3 c = mix(dry, green, smoothstep(0.3, 0.7, veg));
    float snow = smoothstep(0.55, 0.7, min(t.r, min(t.g, t.b)));
    snow = max(snow, smoothstep(68.0, 76.0, abs(lat)));
    // relief: soft toon hill-shading from the elevation map
    vec2 tx = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float h = texture2D(uBump, uv).r;
    float hx = texture2D(uBump, uv + vec2(tx.x, 0.0)).r;
    float hy = texture2D(uBump, uv + vec2(0.0, tx.y)).r;
    vec3 n = normalize(vec3((h - hx) * 12.0, (h - hy) * 12.0, 1.0));
    float d = dot(n, normalize(vec3(-0.55, 0.6, 0.6)));
    float toon = mix(0.92, 1.0, smoothstep(0.5, 0.6, d));
    toon = mix(toon, 1.05, smoothstep(0.84, 0.9, d));
    c = mix(c, vec3(0.86, 0.80, 0.70), smoothstep(0.4, 0.62, h) * 0.35 * (1.0 - snow));
    // fields & meadows when zoomed in
    float close = 1.0 - smoothstep(0.6, 2.2, uSpan);
    if (close > 0.0) {
      float f = fields(vW, 0.012);
      vec3 fc = f < 0.33 ? vec3(0.70, 0.88, 0.52) : f < 0.6 ? vec3(0.56, 0.80, 0.46) : f < 0.8 ? vec3(0.90, 0.86, 0.58) : vec3(0.47, 0.74, 0.44);
      float edge = fields(vW + 0.0009, 0.012) == f ? 0.0 : 1.0;
      fc = mix(fc, fc * 0.9, edge);
      c = mix(c, mix(c, fc, 0.42), close * smoothstep(0.3, 0.7, veg) * (1.0 - snow));
    }
    c = mix(c, vec3(0.97, 0.98, 1.0), snow);
    c *= toon;
    // lakes (inland water from the water mask)
    float lake = (1.0 - smoothstep(0.35, 0.6, texture2D(uCoast, uv).a)) * smoothstep(0.6, 0.72, texture2D(uCoast, uv).b);
    c = mix(c, vec3(0.5, 0.8, 0.96), lake);
    c *= 0.985 + 0.03 * noise(vW * 1.7);
    gl_FragColor = vec4(c, 1.0);
  }
`
const SPRITE_VERT = /* glsl */ `
  attribute vec4 iA; // x, y, atlas cell, size factor
  attribute vec3 iB; // rank, phase, alpha
  uniform float uWpp;
  uniform float uPx;
  uniform float uWorld;
  uniform float uDensity;
  uniform float uOffsetX;
  uniform float uTime;
  uniform float uSway;
  uniform float uDrift;
  uniform vec2 uShift;
  uniform float uWrap;
  varying vec2 vUv;
  varying float vCell;
  varying float vAlpha;
  void main() {
    float vis = step(iB.x, uDensity);
    float size = (uWorld > 0.0 ? uWorld : uPx * uWpp) * iA.w;
    vec2 local = vec2(position.x, position.y + 0.5) * size;
    local.x += uSway * sin(uTime * 1.4 + iB.y) * (position.y + 0.5) * size * 0.07;
    float x = uWrap > 0.5 ? mod(iA.x + uDrift + 180.0, 360.0) - 180.0 : iA.x;
    vec2 p = vec2(x + uOffsetX, iA.y) + uShift * size + local * vis;
    vUv = uv;
    vCell = iA.z;
    vAlpha = iB.z;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 0.0, 1.0);
  }
`
const SPRITE_FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uTint;
  uniform float uTintMix;
  uniform float uAlpha;
  varying vec2 vUv;
  varying float vCell;
  varying float vAlpha;
  void main() {
    vec2 cell = vec2(mod(vCell, ${ATLAS_COLS}.0), floor(vCell / ${ATLAS_COLS}.0));
    vec2 uv = vec2((vUv.x + cell.x) / ${ATLAS_COLS}.0, (vUv.y + ${ATLAS_ROWS - 1}.0 - cell.y) / ${ATLAS_ROWS}.0);
    vec4 t = texture2D(uAtlas, uv);
    float a = t.a * uAlpha * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(t.rgb, uTint, uTintMix), a);
  }
`

// ---------------------------------------------------------------------------------------------
function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => res(img)
    img.onerror = () => rej(new Error(`Bild ${src} konnte nicht geladen werden.`))
    img.src = src
  })
}

function pixels(img: HTMLImageElement, w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h).data
}

/** Separable box blur (3 passes ≈ gaussian) on a single channel, wrapping horizontally. */
function blur(src: Float32Array, w: number, h: number, r: number) {
  let a = src.slice()
  let b = new Float32Array(src.length)
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      let acc = 0
      for (let k = -r; k <= r; k++) acc += a[y * w + ((k + w) % w)]
      for (let x = 0; x < w; x++) {
        b[y * w + x] = acc / (2 * r + 1)
        acc += a[y * w + ((x + r + 1) % w)] - a[y * w + ((x - r + w) % w)]
      }
    }
    ;[a, b] = [b, a]
    for (let x = 0; x < w; x++) {
      let acc = 0
      for (let k = -r; k <= r; k++) acc += a[Math.min(h - 1, Math.max(0, k)) * w + x]
      for (let y = 0; y < h; y++) {
        b[y * w + x] = acc / (2 * r + 1)
        acc += a[Math.min(h - 1, y + r + 1) * w + x] - a[Math.max(0, y - r) * w + x]
      }
    }
    ;[a, b] = [b, a]
  }
  return a
}

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function roundedRectTexture(color: string, radius = 0.45) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(4, 4, 248, 120, 120 * radius)
  ctx.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  return t
}

function runwayTexture() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 64
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#5b6474'
  ctx.beginPath()
  ctx.roundRect(0, 0, 1024, 64, 14)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  for (let x = 70; x < 960; x += 64) ctx.fillRect(x, 29, 34, 6)
  // threshold bars
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(16, 8 + i * 9, 30, 5)
    ctx.fillRect(1024 - 46, 8 + i * 9, 30, 5)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = 4
  return t
}

const OCEANS: { n: string; lon: number; lat: number; min: number; max: number }[] = [
  { n: 'Atlantischer Ozean', lon: -38, lat: 28, min: 22, max: 400 },
  { n: 'Atlantischer Ozean', lon: -18, lat: -20, min: 22, max: 400 },
  { n: 'Pazifischer Ozean', lon: -140, lat: 10, min: 22, max: 400 },
  { n: 'Pazifischer Ozean', lon: 170, lat: 20, min: 22, max: 400 },
  { n: 'Indischer Ozean', lon: 78, lat: -18, min: 22, max: 400 },
  { n: 'Nordpolarmeer', lon: 20, lat: 79, min: 22, max: 400 },
  { n: 'Mittelmeer', lon: 18, lat: 35.2, min: 5, max: 70 },
  { n: 'Nordsee', lon: 3, lat: 56, min: 3, max: 45 },
  { n: 'Ostsee', lon: 19.4, lat: 57.4, min: 3, max: 45 },
  { n: 'Schwarzes Meer', lon: 34, lat: 43.3, min: 4, max: 60 },
  { n: 'Rotes Meer', lon: 38.6, lat: 20.5, min: 4, max: 60 },
  { n: 'Arabisches Meer', lon: 63, lat: 15, min: 8, max: 90 },
  { n: 'Golf von Mexiko', lon: -90, lat: 25, min: 6, max: 90 },
  { n: 'Karibisches Meer', lon: -75, lat: 15, min: 6, max: 90 },
  { n: 'Südchinesisches Meer', lon: 114, lat: 13, min: 6, max: 90 },
  { n: 'Japanisches Meer', lon: 135, lat: 40, min: 5, max: 70 },
  { n: 'Tasmansee', lon: 160, lat: -38, min: 8, max: 90 },
  { n: 'Golf von Biskaya', lon: -5, lat: 45.5, min: 3, max: 30 },
  { n: 'Adria', lon: 15.5, lat: 43, min: 2.5, max: 25 },
  { n: 'Ärmelkanal', lon: -2.2, lat: 50.2, min: 1.5, max: 14 },
  { n: 'Persischer Golf', lon: 51.5, lat: 27, min: 3, max: 40 },
  { n: 'Hudson Bay', lon: -85, lat: 59, min: 8, max: 90 },
  { n: 'Beringmeer', lon: -178, lat: 58, min: 8, max: 90 },
]

interface LabelEl {
  el: HTMLDivElement
  x: number
  y: number
  shown: boolean
}

// ---------------------------------------------------------------------------------------------
export class MapRenderer {
  onError?: (msg: string) => void
  onViewChange?: (v: MapView) => void

  private container: HTMLElement
  private overlay: HTMLDivElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10)
  private raf = 0
  private disposed = false
  private lastFrame = performance.now()
  private time = 0
  private width = 1
  private height = 1

  // view state
  private center = new THREE.Vector2(10, mercY(48))
  private span = 40
  private stage: MapStage = 'ambient'
  private view: MapView = 'follow'
  private viewShift = 0
  private userZoom = 1
  private focus: Airport | null = null
  private wpp = 0.01

  // content
  private uniforms = { uTime: { value: 0 }, uSpan: { value: 40 } }
  private lineMaterials: LineMaterial[] = []
  private spriteMats: THREE.ShaderMaterial[] = []
  private decoMat: THREE.ShaderMaterial | null = null
  private cloudMat: THREE.ShaderMaterial | null = null
  private cloudShadowMat: THREE.ShaderMaterial | null = null
  private countryLabels: (LabelEl & { r: number; len: number })[] = []
  private oceanLabels: (LabelEl & { min: number; max: number })[] = []
  private atlas: THREE.CanvasTexture

  // flight
  private engine: FlightSimulationEngine | null = null
  private routeGroup = new THREE.Group()
  private routePts: number[] = []
  private routeS: number[] = []
  private flownLine: Line2 | null = null
  private flownMat: LineMaterial | null = null
  private restLine: Line2 | null = null
  private restMat: LineMaterial | null = null
  private plane: THREE.Mesh | null = null
  private planeShadow: THREE.Mesh | null = null
  private planeX = 0
  private puffs: THREE.Mesh | null = null
  private puffState: { x: number; y: number; dx: number; dy: number; age: number }[] = []
  private puffTimer = 0
  private lastFlownUpdate = 0
  private airports: { apron: THREE.Mesh; strip: THREE.Mesh; len: number; w: number }[] = []
  private pins: { el: HTMLDivElement; a: Airport }[] = []
  private cruiseSpan = 20
  private lastSnap: FlightSnapshot | null = null

  // input
  private drag: { x: number; y: number; cx: number; cy: number } | null = null
  private pointers = new Map<number, { x: number; y: number }>()
  private pinchDist = 0

  constructor(container: HTMLElement) {
    this.container = container
    THREE.ColorManagement.enabled = false
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setClearColor(0x4c9de0)
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.touchAction = 'none'
    container.appendChild(this.renderer.domElement)

    this.overlay = document.createElement('div')
    this.overlay.className = 'map-overlay'
    container.appendChild(this.overlay)

    this.atlas = new THREE.CanvasTexture(createAtlas())
    this.atlas.colorSpace = THREE.NoColorSpace
    this.atlas.anisotropy = 4
    this.scene.add(this.routeGroup)
    this.routeGroup.renderOrder = 5

    this.resize()
    this.bindInput()
    this.init().catch((e: Error) => this.onError?.(e.message))
    this.loop()
  }

  // ---- setup ----------------------------------------------------------------------------------
  private async init() {
    const base = import.meta.env.BASE_URL
    const [day, bump, water, map] = await Promise.all([
      loadImage(`${base}textures/earth-day.jpg`),
      loadImage(`${base}textures/earth-bump.png`),
      loadImage(`${base}textures/earth-water.png`),
      loadMapData(),
    ])
    if (this.disposed) return
    const tex = (img: HTMLImageElement) => {
      const t = new THREE.Texture(img)
      t.colorSpace = THREE.NoColorSpace
      t.wrapS = THREE.RepeatWrapping
      t.anisotropy = 4
      t.needsUpdate = true
      return t
    }
    const coast = this.buildCoastTexture(water)
    this.buildOcean(coast)
    this.buildLand(map, tex(day), tex(bump), coast)
    this.buildLines(map)
    this.buildDecorations(day, bump, water)
    this.buildClouds()
    this.buildLabels(map)
  }

  private buildCoastTexture(water: HTMLImageElement) {
    const W = 1024
    const H = 512
    const px = pixels(water, W, H)
    const land = new Float32Array(W * H)
    for (let i = 0; i < W * H; i++) land[i] = px[i * 4] > 128 ? 0 : 1
    const r = blur(land, W, H, 1)
    const g = blur(land, W, H, 4)
    const b = blur(land, W, H, 12)
    const data = new Uint8Array(W * H * 4)
    for (let i = 0; i < W * H; i++) {
      data[i * 4] = r[i] * 255
      data[i * 4 + 1] = g[i] * 255
      data[i * 4 + 2] = b[i] * 255
      data[i * 4 + 3] = land[i] * 255
    }
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat)
    t.flipY = true
    t.wrapS = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearFilter
    t.colorSpace = THREE.NoColorSpace
    t.needsUpdate = true
    return t
  }

  private buildOcean(coast: THREE.Texture) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: WORLD_VERT,
      fragmentShader: OCEAN_FRAG,
      uniforms: { uCoast: { value: coast }, uTime: this.uniforms.uTime, uSpan: this.uniforms.uSpan },
      depthTest: false,
      depthWrite: false,
    })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(360 * 4, Y_LIMIT * 2.4), mat)
    m.renderOrder = 0
    this.scene.add(m)
  }

  private buildLand(map: MapData, day: THREE.Texture, bump: THREE.Texture, coast: THREE.Texture) {
    const pos: number[] = []
    const idx: number[] = []
    for (const poly of map.land) {
      const rings = poly.map((r) => {
        const pts: THREE.Vector2[] = []
        for (let i = 0; i < r.length; i += 2) pts.push(new THREE.Vector2(r[i], r[i + 1]))
        if (pts.length > 2 && pts[0].equals(pts[pts.length - 1])) pts.pop()
        return pts
      })
      if (rings[0].length < 3) continue
      const tris = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))
      const base = pos.length / 3
      for (const ring of rings) for (const p of ring) pos.push(p.x, p.y, 0)
      for (const t of tris) idx.push(base + t[0], base + t[1], base + t[2])
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setIndex(idx)
    const mat = new THREE.ShaderMaterial({
      vertexShader: WORLD_VERT,
      fragmentShader: LAND_FRAG,
      uniforms: { uDay: { value: day }, uBump: { value: bump }, uCoast: { value: coast }, uSpan: this.uniforms.uSpan },
      depthTest: false,
      depthWrite: false,
    })
    for (const dx of COPIES) {
      const m = new THREE.Mesh(geo, mat)
      m.position.x = dx
      m.renderOrder = 1
      m.frustumCulled = false
      this.scene.add(m)
    }
  }

  private lineMat(color: number, width: number, opacity = 1, dashed = false) {
    const m = new LineMaterial({ color, linewidth: width, transparent: opacity < 1 || dashed, opacity, dashed, depthTest: false, depthWrite: false })
    m.resolution.set(this.width, this.height)
    this.lineMaterials.push(m)
    return m
  }

  private buildLines(map: MapData) {
    const segs = (lines: Float32Array[]) => {
      const out: number[] = []
      for (const l of lines) for (let i = 0; i + 3 < l.length; i += 2) out.push(l[i], l[i + 1], 0, l[i + 2], l[i + 3], 0)
      return out
    }
    const coastPos = segs(map.land.flatMap((p) => p.map((r) => (r.length >= 4 ? Float32Array.from([...r, r[0], r[1]]) : r))))
    const borderPos = segs(map.borders)
    const coastGeo = new LineSegmentsGeometry().setPositions(coastPos)
    const borderGeo = new LineSegmentsGeometry().setPositions(borderPos)
    const layers: [LineSegmentsGeometry, LineMaterial, number][] = [
      [coastGeo, this.lineMat(0xffffff, 4.5, 0.45), 2],
      [coastGeo, this.lineMat(0x3b7f8f, 1.6, 0.9), 2],
      [borderGeo, this.lineMat(0x4d6b4f, 3, 0.18), 3],
      [borderGeo, this.lineMat(0xffffff, 1.4, 0.9), 3],
    ]
    for (const [geo, mat, order] of layers)
      for (const dx of COPIES) {
        const l = new LineSegments2(geo, mat)
        l.position.x = dx
        l.renderOrder = order
        l.frustumCulled = false
        this.scene.add(l)
      }
  }

  private spriteMaterial(opts: { px?: number; world?: number; sway?: number; tint?: number; tintMix?: number; alpha?: number; shift?: [number, number] }) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: SPRITE_VERT,
      fragmentShader: SPRITE_FRAG,
      uniforms: {
        uAtlas: { value: this.atlas },
        uWpp: { value: this.wpp },
        uPx: { value: opts.px ?? 24 },
        uWorld: { value: opts.world ?? 0 },
        uDensity: { value: 1 },
        uOffsetX: { value: 0 },
        uTime: this.uniforms.uTime,
        uSway: { value: opts.sway ?? 0 },
        uDrift: { value: 0 },
        uShift: { value: new THREE.Vector2(...(opts.shift ?? [0, 0])) },
        uWrap: { value: 1 },
        uTint: { value: new THREE.Color(opts.tint ?? 0xffffff) },
        uTintMix: { value: opts.tintMix ?? 0 },
        uAlpha: { value: opts.alpha ?? 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
    this.spriteMats.push(mat)
    return mat
  }

  private instanced(data: { a: number[]; b: number[]; count: number }, mat: THREE.ShaderMaterial, order: number, copies = COPIES) {
    const geo = new THREE.InstancedBufferGeometry()
    const quad = new THREE.PlaneGeometry(1, 1)
    geo.index = quad.index
    geo.setAttribute('position', quad.getAttribute('position'))
    geo.setAttribute('uv', quad.getAttribute('uv'))
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(data.a), 4))
    geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(data.b), 3))
    geo.instanceCount = data.count
    const meshes: THREE.Mesh[] = []
    // `mat` acts as a template: every copy shares its uniform objects except the x offset
    for (const dx of copies) {
      const copy = mat.clone()
      copy.uniforms = { ...mat.uniforms, uOffsetX: { value: dx } }
      const mesh = new THREE.Mesh(geo, copy)
      mesh.renderOrder = order
      mesh.frustumCulled = false
      this.scene.add(mesh)
      meshes.push(mesh)
    }
    return meshes
  }

  private buildDecorations(day: HTMLImageElement, bump: HTMLImageElement, water: HTMLImageElement) {
    const W = 720
    const H = 360
    const dp = pixels(day, W, H)
    const bp = pixels(bump, W, H)
    const wp = pixels(water, W, H)
    const rnd = seeded(42)
    const a: number[] = []
    const b: number[] = []
    const at = (x: number, y: number) => Math.min(H - 1, Math.max(0, y)) * W + ((x + W) % W)
    for (let y = 0; y < H; y++) {
      const lat = 90 - (y + 0.5) / 2
      if (lat > 72 || lat < -56) continue
      for (let x = 0; x < W; x++) {
        const i = at(x, y)
        if (wp[i * 4] > 110) continue
        // keep away from coasts so sprites don't sit in the sea
        if (wp[at(x + 1, y) * 4] > 110 || wp[at(x - 1, y) * 4] > 110 || wp[at(x, y + 1) * 4] > 110 || wp[at(x, y - 1) * 4] > 110) continue
        const r = dp[i * 4] / 255
        const g = dp[i * 4 + 1] / 255
        const bl = dp[i * 4 + 2] / 255
        const lum = 0.299 * r + 0.587 * g + 0.114 * bl
        const h = bp[i * 4] / 255
        let relief = 0
        for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) relief = Math.max(relief, Math.abs(bp[at(x + dx, y + dy) * 4] / 255 - h))
        let type = -1
        let p = 0
        let size = 1
        if (h > 0.3 || relief > 0.13) {
          type = h > 0.55 || Math.abs(lat) > 50 ? SPRITE.snowMountain : SPRITE.mountain
          p = 0.55
          size = 1.25 + rnd() * 0.35
        } else if (Math.min(r, g, bl) > 0.55) {
          continue // ice
        } else if (g > r && lum < 0.24) {
          type = Math.abs(lat) > 47 ? SPRITE.pine : Math.abs(lat) < 18 && rnd() < 0.5 ? SPRITE.palm : SPRITE.tree
          p = lum < 0.15 ? 0.5 : 0.28
        } else if (g > r * 0.98 && lum < 0.36) {
          type = Math.abs(lat) > 50 ? SPRITE.pine : SPRITE.tree
          p = 0.12
        } else if (r > g && lum > 0.38 && Math.abs(lat) < 36) {
          type = SPRITE.cactus
          p = 0.05
          size = 0.8
        }
        if (type < 0 || rnd() > p) continue
        const lon = (x + 0.2 + rnd() * 0.6) / 2 - 180
        const la = 90 - (y + 0.2 + rnd() * 0.6) / 2
        a.push(lon, mercY(la), type, size * (0.85 + rnd() * 0.3))
        b.push(rnd(), rnd() * 6.28, 1)
      }
    }
    // sort by y (north first) so sprites further south overlap correctly
    const order = [...Array(a.length / 4).keys()].sort((i, j) => a[j * 4 + 1] - a[i * 4 + 1])
    const A: number[] = []
    const B: number[] = []
    for (const i of order) {
      A.push(a[i * 4], a[i * 4 + 1], a[i * 4 + 2], a[i * 4 + 3])
      B.push(b[i * 3], b[i * 3 + 1], b[i * 3 + 2])
    }
    this.decoMat = this.spriteMaterial({ px: 26, sway: 1 })
    this.instanced({ a: A, b: B, count: order.length }, this.decoMat, 4)
  }

  private buildClouds() {
    const rnd = seeded(7)
    const a: number[] = []
    const b: number[] = []
    for (let i = 0; i < 900; i++) {
      const lon = rnd() * 360 - 180
      const lat = -58 + Math.acos(1 - 2 * rnd()) * (128 / Math.PI)
      a.push(lon, mercY(lat), SPRITE.cloud, 0.6 + rnd() * 1.1)
      b.push(rnd(), rnd() * 6.28, 0.75 + rnd() * 0.25)
    }
    const data = { a, b, count: 900 }
    this.cloudShadowMat = this.spriteMaterial({ world: 2.4, tint: 0x1d3b52, tintMix: 1, alpha: 0.13, shift: [0.18, -0.32] })
    this.instanced(data, this.cloudShadowMat, 6)
    this.cloudMat = this.spriteMaterial({ world: 2.4, alpha: 0.95 })
    this.instanced(data, this.cloudMat, 7)
  }

  private buildLabels(map: MapData) {
    for (const l of map.labels) {
      const el = document.createElement('div')
      el.className = 'map-label map-label-country'
      el.textContent = l.n
      el.style.display = 'none'
      this.overlay.appendChild(el)
      this.countryLabels.push({ el, x: l.x, y: mercY(l.y), r: l.r, len: l.n.length, shown: false })
    }
    for (const o of OCEANS) {
      const el = document.createElement('div')
      el.className = 'map-label map-label-ocean'
      el.textContent = o.n
      el.style.display = 'none'
      this.overlay.appendChild(el)
      this.oceanLabels.push({ el, x: o.lon, y: mercY(o.lat), min: o.min, max: o.max, shown: false })
    }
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
    this.view = v
    if (v !== 'free') this.userZoom = 1
    this.onViewChange?.(v)
  }

  zoom(f: number) {
    this.userZoom = Math.max(0.15, Math.min(12, this.userZoom * f))
  }

  setEngine(engine: FlightSimulationEngine | null) {
    if (engine === this.engine) return
    this.engine = engine
    this.clearRoute()
    if (engine) this.buildRoute(engine)
    this.updatePins()
  }

  // ---- route & aircraft --------------------------------------------------------------------
  private clearRoute() {
    for (const c of [...this.routeGroup.children]) {
      this.routeGroup.remove(c)
      const m = c as THREE.Mesh
      m.geometry?.dispose()
      const mat = m.material as THREE.Material | undefined
      if (mat && !(mat instanceof LineMaterial)) mat.dispose()
    }
    this.lineMaterials = this.lineMaterials.filter((m) => m !== this.flownMat && m !== this.restMat)
    this.flownMat?.dispose()
    this.restMat?.dispose()
    this.flownLine = this.restLine = null
    this.flownMat = this.restMat = null
    this.plane = this.planeShadow = null
    this.puffs = null
    this.puffState = []
    this.airports = []
    this.routePts = []
    this.routeS = []
    this.lastSnap = null
  }

  private buildRoute(engine: FlightSimulationEngine) {
    const route = engine.route
    const total = route.markers.total
    const n = Math.min(1500, Math.max(200, Math.round(total / 4000)))
    let prevX = engine.plan.origin.lon
    // dense sampling near the runways for the ground roll / final approach
    const sList: number[] = []
    const near = Math.min(total / 4, 30_000)
    // the study flight starts on the runway: skip the taxi part before the takeoff roll
    const s0 = engine.sample(engine.startT).s
    sList.push(s0)
    for (let s = Math.ceil(s0 / 250) * 250; s < near; s += 250) if (s > s0) sList.push(s)
    for (let i = 0; i <= n; i++) sList.push(Math.max(s0, near + ((total - 2 * near) * i) / n))
    for (let s = total - near; s <= total; s += 250) sList.push(s)
    sList.push(total)
    sList.sort((a, b) => a - b)
    for (const s of sList) {
      const p = positionAt(route, s)
      const x = unwrapLon(p.lon, prevX)
      prevX = x
      this.routePts.push(x, mercY(p.lat), 0)
      this.routeS.push(s)
    }
    this.planeX = this.routePts[0]

    // route lines
    this.restMat = this.lineMat(0xffffff, 3, 0.95, true)
    this.restMat.dashSize = 1
    this.restMat.gapSize = 1
    const rg = new LineGeometry().setPositions(this.routePts)
    this.restLine = new Line2(rg, this.restMat)
    this.restLine.computeLineDistances()
    this.restLine.renderOrder = 5
    this.restLine.frustumCulled = false
    this.routeGroup.add(this.restLine)
    this.flownMat = this.lineMat(0xff7a59, 4.5, 1)
    this.flownLine = new Line2(new LineGeometry().setPositions(this.routePts.slice(0, 6)), this.flownMat)
    this.flownLine.renderOrder = 5
    this.flownLine.frustumCulled = false
    this.routeGroup.add(this.flownLine)

    // airports & runways
    this.addAirport(engine.plan.origin, route.depRunway, this.routePts[0])
    this.addAirport(engine.plan.destination, route.arrRunway, this.routePts[this.routePts.length - 3])

    // aircraft
    const tex = new THREE.CanvasTexture(createPlaneSprite(engine.plan.aircraftId))
    tex.colorSpace = THREE.NoColorSpace
    tex.anisotropy = 4
    const geo = new THREE.PlaneGeometry(1, 1)
    this.planeShadow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: 0x0d2233, transparent: true, opacity: 0.25, depthTest: false }))
    this.planeShadow.renderOrder = 8
    this.plane = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }))
    this.plane.renderOrder = 10
    this.routeGroup.add(this.planeShadow, this.plane)

    // contrail puffs
    const PUFFS = 46
    const pm = this.spriteMaterial({ px: 15, alpha: 0.85 })
    const pg = new THREE.InstancedBufferGeometry()
    const quad = new THREE.PlaneGeometry(1, 1)
    pg.index = quad.index
    pg.setAttribute('position', quad.getAttribute('position'))
    pg.setAttribute('uv', quad.getAttribute('uv'))
    pg.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4))
    pg.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 3), 3))
    pg.instanceCount = PUFFS
    pm.uniforms.uShift.value.set(0, -0.5)
    pm.uniforms.uWrap.value = 0
    this.puffs = new THREE.Mesh(pg, pm)
    this.puffs.renderOrder = 9
    this.puffs.frustumCulled = false
    this.routeGroup.add(this.puffs)

    // cruise zoom: show a good share of the route around the aircraft
    const spanDeg = route.greatCircleM / 111_320
    this.cruiseSpan = Math.max(7, Math.min(46, spanDeg * 0.55 + 4))
  }

  private addAirport(a: Airport, rw: Runway, x: number) {
    const sx = unwrapLon(rw.start.lon, x)
    const ex = unwrapLon(rw.end.lon, sx)
    const s = new THREE.Vector2(sx, mercY(rw.start.lat))
    const e = new THREE.Vector2(ex, mercY(rw.end.lat))
    const mid = s.clone().add(e).multiplyScalar(0.5)
    const len = s.distanceTo(e)
    const ang = Math.atan2(e.y - s.y, e.x - s.x)
    const w = metresToWorld(Math.max(60, rw.widthM * 1.6), a.lat)
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: roundedRectTexture('#eef1f4'), transparent: true, opacity: 0.92, depthTest: false }))
    apron.scale.set(len * 1.25, Math.max(w * 9, len * 0.3), 1)
    apron.position.set(mid.x, mid.y, 0)
    apron.rotation.z = ang
    apron.renderOrder = 4
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: runwayTexture(), transparent: true, depthTest: false }))
    strip.scale.set(len, w, 1)
    strip.position.set(mid.x, mid.y, 0)
    strip.rotation.z = ang
    strip.renderOrder = 4
    this.airports.push({ apron, strip, len, w })
    this.routeGroup.add(apron, strip)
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

  // ---- input ---------------------------------------------------------------------------------
  private bindInput() {
    const el = this.renderer.domElement
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pointers.size === 1) this.drag = { x: e.clientX, y: e.clientY, cx: this.center.x, cy: this.center.y }
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()]
        this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
        this.drag = null
      }
    })
    el.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (this.pinchDist > 0) this.zoom(this.pinchDist / d)
        this.pinchDist = d
        return
      }
      if (!this.drag) return
      const dx = e.clientX - this.drag.x
      const dy = e.clientY - this.drag.y
      if (this.view !== 'free' && Math.hypot(dx, dy) < 6) return
      if (this.view !== 'free') {
        this.drag.cx = this.center.x
        this.drag.cy = this.center.y
        this.drag.x = e.clientX
        this.drag.y = e.clientY
        this.setView('free')
        return
      }
      this.center.set(this.drag.cx - dx * this.wpp, Math.max(-Y_LIMIT, Math.min(Y_LIMIT, this.drag.cy + dy * this.wpp)))
    })
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId)
      if (this.pointers.size < 2) this.pinchDist = 0
      if (this.pointers.size === 0) this.drag = null
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.zoom(Math.exp(e.deltaY * 0.0015))
      },
      { passive: false },
    )
  }

  // ---- frame loop -------------------------------------------------------------------------------
  resize() {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.width = w
    this.height = h
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = `${w}px`
    this.renderer.domElement.style.height = `${h}px`
    for (const m of this.lineMaterials) m.resolution.set(w, h)
  }

  private altitudeSpan(aglFt: number) {
    const table: [number, number][] = [
      [0, 0.32],
      [800, 0.6],
      [3000, 1.5],
      [8000, 3.6],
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

  private routeBounds() {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i < this.routePts.length; i += 3) {
      minX = Math.min(minX, this.routePts[i])
      maxX = Math.max(maxX, this.routePts[i])
      minY = Math.min(minY, this.routePts[i + 1])
      maxY = Math.max(maxY, this.routePts[i + 1])
    }
    return { minX, maxX, minY, maxY }
  }

  private targetView(snap: FlightSnapshot | null): { x: number; y: number; span: number } | null {
    if (this.view === 'free') return null
    const aspect = this.width / this.height
    if (this.engine && (this.view === 'route' || this.stage !== 'flight')) {
      const b = this.routeBounds()
      const w = (b.maxX - b.minX) * 1.35 + 1.5
      const h = (b.maxY - b.minY) * 1.5 + 1.5
      // span refers to the smaller screen dimension
      const span = aspect >= 1 ? Math.max(h, w / aspect) : Math.max(w, h * aspect)
      const sp = span / (1 - Math.abs(this.viewShift) * 1.6)
      return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, span: Math.max(2.5, sp) * this.userZoom }
    }
    if (this.engine && snap) return { x: this.planeX, y: mercY(snap.position.lat), span: this.altitudeSpan(snap.aglFt) * this.userZoom }
    if (this.focus) return { x: unwrapLon(this.focus.lon, this.center.x), y: mercY(this.focus.lat), span: 14 * this.userZoom }
    return { x: 12, y: mercY(46), span: 42 * this.userZoom }
  }

  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const now = performance.now()
    const dt = Math.min(0.25, (now - this.lastFrame) / 1000)
    this.lastFrame = now
    this.time += dt
    this.uniforms.uTime.value = this.time

    const snap = this.engine ? this.engine.sample() : null
    if (snap && this.routePts.length) {
      this.planeX = unwrapLon(snap.position.lon, this.planeX)
      this.lastSnap = snap
    }

    // camera
    const target = this.targetView(snap)
    if (target) {
      const k = 1 - Math.exp(-dt * (this.stage === 'flight' && this.view === 'follow' ? 4 : 2.6))
      const tx = unwrapLon(target.x, this.center.x)
      this.center.x += (tx - this.center.x) * k
      this.center.y += (target.y - this.center.y) * k
      this.span = Math.exp(Math.log(this.span) + (Math.log(target.span) - Math.log(this.span)) * (1 - Math.exp(-dt * 2.2)))
    } else {
      // free view: zoom is applied directly
      this.span = Math.max(0.15, Math.min(140, this.span * this.userZoom))
      this.userZoom = 1
    }
    // world content is mirrored at ±360°, so the camera may roam within ±540°
    this.center.x = Math.max(-540, Math.min(540, this.center.x))
    const aspect = this.width / this.height
    const halfW = aspect >= 1 ? (this.span / 2) * aspect : this.span / 2
    const halfH = aspect >= 1 ? this.span / 2 : this.span / 2 / aspect
    const cx = this.center.x - this.viewShift * halfW * 2
    const cy = Math.max(-Y_LIMIT + halfH * 0.2, Math.min(Y_LIMIT - halfH * 0.2, this.center.y))
    this.camera.left = cx - halfW
    this.camera.right = cx + halfW
    this.camera.top = cy + halfH
    this.camera.bottom = cy - halfH
    this.camera.updateProjectionMatrix()
    this.wpp = (halfW * 2) / this.width
    this.uniforms.uSpan.value = this.span

    // sprites
    for (const m of this.spriteMats) m.uniforms.uWpp.value = this.wpp
    if (this.decoMat) this.decoMat.uniforms.uDensity.value = Math.min(1, Math.pow(7 / this.span, 1.25))
    const cloudAlpha = Math.min(1, Math.max(0, (this.span - 2.5) / 6))
    const drift = (this.time * 0.035) % 360
    for (const m of [this.cloudMat, this.cloudShadowMat]) if (m) m.uniforms.uDrift.value = drift
    if (this.cloudMat) this.cloudMat.uniforms.uAlpha.value = 0.95 * cloudAlpha
    if (this.cloudShadowMat) this.cloudShadowMat.uniforms.uAlpha.value = 0.13 * cloudAlpha

    // airports: cartoon-scaled so the runway reads next to the (oversized) aircraft, faded out when far away
    const apOpacity = 1 - Math.min(1, Math.max(0, (this.span - 1.2) / 2))
    for (const a of this.airports) {
      const w = Math.max(a.w, 26 * this.wpp)
      const len = Math.max(a.len, 150 * this.wpp)
      a.strip.scale.set(len, w, 1)
      a.apron.scale.set(len * 1.2 + 40 * this.wpp, Math.max(w * 4, len * 0.3), 1)
      a.strip.visible = a.apron.visible = apOpacity > 0.01
      ;(a.strip.material as THREE.MeshBasicMaterial).opacity = apOpacity
      ;(a.apron.material as THREE.MeshBasicMaterial).opacity = 0.85 * apOpacity
    }

    if (this.engine && this.lastSnap) this.updateAircraft(this.lastSnap, dt, now)
    for (const m of [this.restMat]) if (m) {
      m.dashSize = 10 * this.wpp
      m.gapSize = 9 * this.wpp
    }
    this.renderer.render(this.scene, this.camera)
    this.updateOverlay(cx, cy, halfW, halfH)
  }

  private updateAircraft(snap: FlightSnapshot, dt: number, now: number) {
    if (!this.plane || !this.planeShadow || !this.puffs) return
    const x = this.planeX
    const y = mercY(snap.position.lat)
    const spec = this.engine!.spec
    const alt = Math.max(0, Math.min(1, snap.aglFt / 30000))
    const airborne = snap.aglFt > 20
    const bob = airborne ? 1 + 0.018 * Math.sin(this.time * 2.1) : 1
    const px = (spec.wingspanM > 60 ? 84 : 74) * (1 + 0.28 * Math.sqrt(alt)) * bob
    const size = px * this.wpp
    const bank = Math.max(-25, Math.min(25, snap.bankDeg))
    this.plane.position.set(x, y, 0)
    this.plane.rotation.z = (-snap.headingDeg * Math.PI) / 180
    this.plane.scale.set(size * (1 - (Math.abs(bank) / 25) * 0.12), size, 1)
    const off = (3 + 26 * Math.sqrt(alt)) * this.wpp
    this.planeShadow.position.set(x + off * 0.8, y - off, 0)
    this.planeShadow.rotation.z = this.plane.rotation.z
    const ss = size * (1 - 0.18 * alt)
    this.planeShadow.scale.set(ss * (1 - (Math.abs(bank) / 25) * 0.12), ss, 1)
    ;(this.planeShadow.material as THREE.MeshBasicMaterial).opacity = 0.3 - 0.12 * alt

    // contrail puffs from the engines, drifting backwards relative to the aircraft
    const hdg = (snap.headingDeg * Math.PI) / 180
    const fx = Math.sin(hdg)
    const fy = Math.cos(hdg)
    this.puffTimer -= dt
    if (airborne && snap.aglFt > 1500 && !this.engine!.paused && this.puffTimer <= 0) {
      this.puffTimer = 0.09
      const wing = size * 0.2
      for (const side of [-1, 1]) {
        this.puffState.push({ x: x - fx * size * 0.18 + fy * wing * side, y: y - fy * size * 0.18 - fx * wing * side, dx: -fx, dy: -fy, age: 0 })
      }
      if (this.puffState.length > 46) this.puffState.splice(0, this.puffState.length - 46)
    }
    const A = this.puffs.geometry.getAttribute('iA') as THREE.InstancedBufferAttribute
    const B = this.puffs.geometry.getAttribute('iB') as THREE.InstancedBufferAttribute
    const LIFE = 1.6
    this.puffState = this.puffState.filter((p) => (p.age += dt) < LIFE)
    for (let i = 0; i < 46; i++) {
      const p = this.puffState[i]
      if (!p) {
        A.setXYZW(i, 0, 0, SPRITE.puff, 0)
        B.setXYZ(i, 2, 0, 0)
        continue
      }
      const k = p.age / LIFE
      const back = k * 60 * this.wpp
      A.setXYZW(i, p.x + p.dx * back, p.y + p.dy * back, SPRITE.puff, 0.5 + k * 1.3)
      B.setXYZ(i, 0, 0, (1 - k) * 0.8 * Math.min(1, alt * 4))
    }
    A.needsUpdate = true
    B.needsUpdate = true

    // flown part of the route
    if (now - this.lastFlownUpdate > 150 && this.flownLine) {
      this.lastFlownUpdate = now
      let i = 0
      while (i < this.routeS.length && this.routeS[i] <= snap.s) i++
      const pts = this.routePts.slice(0, Math.max(1, i) * 3)
      pts.push(x, y, 0)
      if (pts.length < 6) pts.push(x, y, 0)
      this.flownLine.geometry.dispose()
      this.flownLine.geometry = new LineGeometry().setPositions(pts)
    }
  }

  private toScreen(x: number, y: number, cx: number, cy: number, halfW: number, halfH: number) {
    const wx = unwrapLon(x, cx)
    return [((wx - (cx - halfW)) / (halfW * 2)) * this.width, ((cy + halfH - y) / (halfH * 2)) * this.height] as const
  }

  private updateOverlay(cx: number, cy: number, halfW: number, halfH: number) {
    const W = this.width
    const H = this.height
    const place = (l: LabelEl, show: boolean) => {
      if (show) {
        const [sx, sy] = this.toScreen(l.x, l.y, cx, cy, halfW, halfH)
        if (sx < -150 || sx > W + 150 || sy < -30 || sy > H + 30) show = false
        else l.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`
      }
      if (show !== l.shown) {
        l.el.style.display = show ? '' : 'none'
        l.shown = show
      }
    }
    let count = 0
    for (const l of this.countryLabels) {
      const textW = (l.len * 7.2 + 12) * this.wpp
      const show = count < 70 && l.r * 2.3 > textW * 0.7 && this.span < 130
      if (show) count++
      place(l, show)
    }
    for (const o of this.oceanLabels) place(o, this.span >= o.min && this.span <= o.max)
    for (const p of this.pins) {
      const [sx, sy] = this.toScreen(p.a.lon, mercY(p.a.lat), cx, cy, halfW, halfH)
      p.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`
      p.el.classList.toggle('map-pin-close', this.span < 1.2)
    }
  }

  get currentView() {
    return this.view
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.overlay.remove()
  }
}
