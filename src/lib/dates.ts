// Calendar-day helpers on ISO dates (YYYY-MM-DD). All arithmetic happens in UTC to avoid DST issues.
import type { ISODate } from '../db/schema'

const pad = (n: number) => String(n).padStart(2, '0')

export function toISO(d: Date): ISODate {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** Today in the user's local time zone. */
export function today(): ISODate {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function isValidISO(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = parseISO(s)
  return toISO(d) === s
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = parseISO(s)
  d.setUTCDate(d.getUTCDate() + n)
  return toISO(d)
}

/** Adds months, clamping the day (31.01. + 1 month = 28./29.02.). */
export function addMonths(s: ISODate, n: number): ISODate {
  const [y, m, d] = s.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = total - ny * 12
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate()
  return `${ny}-${pad(nm + 1)}-${pad(Math.min(d, last))}`
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86_400_000)
}

/** Whole months from a to b (by calendar month). */
export function diffMonths(a: ISODate, b: ISODate): number {
  const [ya, ma] = a.split('-').map(Number)
  const [yb, mb] = b.split('-').map(Number)
  return (yb - ya) * 12 + (mb - ma)
}

export type MonthKey = string // YYYY-MM

export const monthKey = (s: ISODate): MonthKey => s.slice(0, 7)
export const monthStart = (k: MonthKey): ISODate => `${k}-01`
export function monthEnd(k: MonthKey): ISODate {
  const [y, m] = k.split('-').map(Number)
  return toISO(new Date(Date.UTC(y, m, 0)))
}
export function addMonthKey(k: MonthKey, n: number): MonthKey {
  return addMonths(`${k}-01`, n).slice(0, 7)
}
export function monthRange(from: MonthKey, to: MonthKey): MonthKey[] {
  const out: MonthKey[] = []
  for (let k = from; k <= to; k = addMonthKey(k, 1)) out.push(k)
  return out
}

/** Monday-based ISO weekday 1..7 */
export function weekday(s: ISODate): number {
  const w = parseISO(s).getUTCDay()
  return w === 0 ? 7 : w
}

/** Most recent Sunday on or before `s`. */
export function lastSunday(s: ISODate): ISODate {
  return addDays(s, -(weekday(s) % 7))
}

export function yearOf(s: ISODate): number {
  return Number(s.slice(0, 4))
}
