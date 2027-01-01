// Date helpers. A "day" is the user's local calendar day (YYYY-MM-DD).
// The learning day starts at 04:00 so that a late-night session still counts for "today".

const DAY_START_HOUR = 4

export function dayKey(d: Date = new Date()): string {
  const shifted = new Date(d.getTime() - DAY_START_HOUR * 3600_000)
  const y = shifted.getFullYear()
  const m = String(shifted.getMonth() + 1).padStart(2, '0')
  const day = String(shifted.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseDayKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export function addDays(k: string, n: number): string {
  const d = parseDayKey(k)
  d.setDate(d.getDate() + n)
  return dayKey(new Date(d.getTime() + DAY_START_HOUR * 3600_000))
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseDayKey(a).getTime() - parseDayKey(b).getTime()) / 86_400_000)
}

/** End of the learning day `k` (next day 04:00 local) */
export function endOfDay(k: string): Date {
  const d = parseDayKey(k)
  d.setDate(d.getDate() + 1)
  d.setHours(DAY_START_HOUR, 0, 0, 0)
  return d
}

/** Monday-based start of the week containing `k` */
export function weekStart(k: string): string {
  const d = parseDayKey(k)
  const dow = (d.getDay() + 6) % 7
  return addDays(k, -dow)
}

export function monthKey(k: string): string {
  return k.slice(0, 7)
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.']
const MONTHS_LONG = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
]

export const weekdayShort = (k: string) => WD[parseDayKey(k).getDay()]
export const monthShort = (m: number) => MONTHS[m]
export const monthLong = (m: number) => MONTHS_LONG[m]

export function formatDay(k: string): string {
  const d = parseDayKey(k)
  return `${d.getDate()}. ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`
}

export function formatDayShort(k: string): string {
  const d = parseDayKey(k)
  return `${d.getDate()}. ${MONTHS[d.getMonth()]}`
}

export function relativeDue(dueIso: string, now = new Date()): string {
  const today = dayKey(now)
  const due = dayKey(new Date(dueIso))
  const n = diffDays(due, today)
  if (n < 0) return n === -1 ? 'seit gestern fällig' : `seit ${-n} Tagen fällig`
  if (n === 0) return 'heute'
  if (n === 1) return 'morgen'
  if (n < 30) return `in ${n} Tagen`
  if (n < 365) return `in ${Math.round(n / 30)} Monat${Math.round(n / 30) === 1 ? '' : 'en'}`
  return `in ${(n / 365).toFixed(1).replace('.', ',')} Jahren`
}
