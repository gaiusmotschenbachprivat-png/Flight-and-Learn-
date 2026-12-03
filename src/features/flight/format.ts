import { KT } from '../../lib/geo'

export const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 })
export const nf1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export const fmtAlt = (ft: number) => (ft >= 18000 ? `FL${String(Math.round(ft / 100)).padStart(3, '0')}` : `${nf0.format(Math.round(ft / 10) * 10)} ft`)
export const fmtKm = (m: number) => (m < 10_000 ? `${nf1.format(m / 1000)}` : nf0.format(m / 1000))
export const ktToKmh = (kt: number) => (kt * KT * 3.6)
export const fmtHdg = (deg: number) => String(Math.round(deg) % 360).padStart(3, '0')
