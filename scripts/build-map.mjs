// Builds public/data/map.json – compact vector data for the stylised flight map.
// Source: Natural Earth 1:50m via world-atlas (public domain). German country names via i18n-iso-countries.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { feature, mesh } from 'topojson-client'
import countries from 'i18n-iso-countries'

const require = createRequire(import.meta.url)
countries.registerLocale(require('i18n-iso-countries/langs/de.json'))
const land50 = JSON.parse(fs.readFileSync('node_modules/world-atlas/land-50m.json', 'utf8'))
const c50 = JSON.parse(fs.readFileSync('node_modules/world-atlas/countries-50m.json', 'utf8'))

const Q = 100 // 0.01° resolution
/** Delta-encode a ring/line of [lon, lat] into a flat integer array. */
function enc(coords) {
  const out = []
  let px = 0
  let py = 0
  let lastX = null
  let lastY = null
  for (const [lon, lat] of coords) {
    const x = Math.round(lon * Q)
    const y = Math.round(lat * Q)
    if (x === lastX && y === lastY) continue
    out.push(x - px, y - py)
    px = x
    py = y
    lastX = x
    lastY = y
  }
  return out
}

// ---- land polygons (outer ring + holes) ----
const landGeo = feature(land50, land50.objects.land)
const land = []
for (const f of landGeo.features ?? [landGeo]) {
  const g = f.geometry
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  for (const p of polys) land.push(p.map(enc).filter((r) => r.length >= 6))
}

// ---- internal borders ----
const bordersGeo = mesh(c50, c50.objects.countries, (a, b) => a !== b)
const borders = bordersGeo.coordinates.map(enc).filter((l) => l.length >= 4)

// ---- country labels (pole of inaccessibility of the largest polygon, planar Mercator) ----
const merc = (lat) => (Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360)) * 180) / Math.PI
function ringArea(r) {
  let a = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1])
  return Math.abs(a / 2)
}
function inside(pt, rings) {
  let c = false
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i]
      const [xj, yj] = r[j]
      if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c
    }
  return c
}
function segDist(p, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l = dx * dx + dy * dy
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
function edgeDist(p, rings) {
  let d = Infinity
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) d = Math.min(d, segDist(p, r[i], r[j]))
  return d
}
function labelPoint(rings) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const [x, y] of rings[0]) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  }
  let best = [(minX + maxX) / 2, (minY + maxY) / 2]
  let bestD = inside(best, rings) ? edgeDist(best, rings) : -1
  let cx = best[0], cy = best[1], w = maxX - minX, h = maxY - minY
  for (let level = 0; level < 4; level++) {
    const n = 14
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const p = [cx - w / 2 + (w * i) / n, cy - h / 2 + (h * j) / n]
        if (!inside(p, rings)) continue
        const d = edgeDist(p, rings)
        if (d > bestD) { bestD = d; best = p }
      }
    cx = best[0]; cy = best[1]; w /= 3; h /= 3
  }
  return [best, bestD]
}

const labels = []
for (const f of feature(c50, c50.objects.countries).features) {
  const g = f.geometry
  if (!g) continue
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  // planar mercator rings
  let bestPoly = null
  let bestA = 0
  let total = 0
  for (const p of polys) {
    const rings = p.map((r) => r.map(([x, y]) => [x, merc(y)]))
    const a = ringArea(rings[0])
    total += a
    if (a > bestA) { bestA = a; bestPoly = rings }
  }
  if (!bestPoly || bestA < 0.05) continue
  const [[x, my], r] = labelPoint(bestPoly)
  const lat = (Math.atan(Math.sinh((my * Math.PI) / 180)) * 180) / Math.PI
  const a2 = countries.numericToAlpha2(f.id)
  const name = (a2 && countries.getName(a2, 'de', { select: 'alias' })) || (a2 && countries.getName(a2, 'de')) || f.properties.name
  if (lat < -70) continue // Antarctica label handled separately
  labels.push({ n: name, x: +x.toFixed(2), y: +lat.toFixed(2), a: +total.toFixed(1), r: +r.toFixed(2) })
}
labels.sort((a, b) => b.a - a.a)

const out = { source: 'Natural Earth 1:50m via world-atlas (public domain)', q: Q, land, borders, labels }
fs.writeFileSync('public/data/map.json', JSON.stringify(out))
console.log(`land polygons ${land.length}, border lines ${borders.length}, labels ${labels.length}, size ${(fs.statSync('public/data/map.json').size / 1024).toFixed(0)} KB`)
