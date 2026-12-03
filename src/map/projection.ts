// Web-Mercator world coordinates in "degrees": x = longitude, y = Mercator y scaled to degrees.
// Mercator is conformal, so headings drawn on the map match true headings.
export const MAX_LAT = 85

export function mercY(lat: number) {
  const l = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat))
  return (Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360)) * 180) / Math.PI
}

export function invMercY(y: number) {
  return (Math.atan(Math.sinh((y * Math.PI) / 180)) * 180) / Math.PI
}

/** Metres → world units at a given latitude (Mercator scale factor). */
export function metresToWorld(m: number, lat: number) {
  return m / (111_320 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)))
}

/** Unwraps a longitude so it is closest to a reference x (handles the antimeridian). */
export function unwrapLon(lon: number, ref: number) {
  return lon + 360 * Math.round((ref - lon) / 360)
}
