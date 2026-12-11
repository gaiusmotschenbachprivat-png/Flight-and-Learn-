// German number, currency and date formatting.
import type { ISODate } from '../db/schema'

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const eur0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const num = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })
const pct = new Intl.NumberFormat('de-DE', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Avoids "-0,00 €". */
const clean = (v: number) => (Math.abs(v) < 0.005 ? 0 : v)

export const fmtEUR = (v: number) => eur.format(clean(v))
export const fmtEUR0 = (v: number) => eur0.format(clean(v))
/** Compact for chart axes: 12.500 € → "12,5 T€", 1.200.000 → "1,2 Mio. €" */
export function fmtEURShort(v: number): string {
  const a = Math.abs(v)
  if (a >= 1_000_000) return `${num.format(+(v / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1))} Mio. €`
  if (a >= 100_000) return `${num.format(Math.round(v / 1000))} T€`
  if (a >= 10_000) return `${num.format(+(v / 1000).toFixed(1))} T€`
  return `${num.format(Math.round(v))} €`
}
export const fmtSigned = (v: number) => (clean(v) > 0 ? '+' : '') + fmtEUR(v)
export const fmtNum = (v: number, digits = 2) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }).format(v)
export const fmtPct = (v: number) => pct.format(clean(v))
export const fmtPctSigned = (v: number) => (clean(v) > 0 ? '+' : '') + pct.format(clean(v))

/** ISO → DD.MM.YYYY */
export function fmtDate(s?: ISODate | null): string {
  if (!s) return '–'
  const [y, m, d] = s.slice(0, 10).split('-')
  return `${d}.${m}.${y}`
}
export function fmtDateTime(iso?: string): string {
  if (!iso) return '–'
  const d = new Date(iso)
  return new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d)
}
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
export const fmtMonth = (k: string) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`
export const fmtMonthShort = (k: string) => `${MONTHS_SHORT[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`

/** Parses German or plain numbers: "1.234,56", "1234.56", "-12,5 €" */
export function parseAmount(input: string): number | null {
  let s = input.trim().replace(/[€\s ]/g, '')
  if (!s) return null
  const neg = /^-|^\(.*\)$/.test(s) || /-$/.test(s)
  s = s.replace(/[()+-]/g, '')
  if (s.includes(',') && s.includes('.')) {
    // whichever comes last is the decimal separator
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.')
    else s = s.replace(/,/g, '')
  } else if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '')
  if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') return null
  const v = Number(s)
  return Number.isFinite(v) ? (neg ? -v : v) : null
}

/** DD.MM.YYYY / DD.MM.YY / YYYY-MM-DD / ISO timestamps → ISO day */
export function parseDate(input: string): ISODate | null {
  const s = input.trim()
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/)
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  return null
}

export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100
