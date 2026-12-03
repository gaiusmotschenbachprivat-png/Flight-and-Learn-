// Loads the compact vector map (land, borders, labels) produced by scripts/build-map.mjs.
import { mercY } from './projection'

export interface MapLabel {
  n: string
  x: number
  y: number // latitude
  a: number // area (planar Mercator deg²)
  r: number // inradius (deg)
}

export interface MapData {
  /** Polygons → rings → flat [x, y, …] in world coordinates. */
  land: Float32Array[][]
  borders: Float32Array[]
  labels: MapLabel[]
}

function decode(d: number[], q: number) {
  const out = new Float32Array(d.length)
  let x = 0
  let y = 0
  for (let i = 0; i < d.length; i += 2) {
    x += d[i]
    y += d[i + 1]
    out[i] = x / q
    out[i + 1] = mercY(y / q)
  }
  return out
}

let cache: Promise<MapData> | null = null

export function loadMapData(): Promise<MapData> {
  if (!cache) {
    cache = fetch(`${import.meta.env.BASE_URL}data/map.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`Kartendaten: HTTP ${r.status}`)
        return r.json()
      })
      .then((raw: { q: number; land: number[][][]; borders: number[][]; labels: MapLabel[] }) => ({
        land: raw.land.map((p) => p.map((r) => decode(r, raw.q))),
        borders: raw.borders.map((l) => decode(l, raw.q)),
        labels: raw.labels,
      }))
    cache.catch(() => (cache = null))
  }
  return cache
}
