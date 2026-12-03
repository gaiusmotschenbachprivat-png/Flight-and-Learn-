// Time-zone and formatting helpers built on the Intl API (IANA time zones, DST-aware).

const dtfCache = new Map<string, Intl.DateTimeFormat>()
function dtf(key: string, make: () => Intl.DateTimeFormat) {
  let f = dtfCache.get(key)
  if (!f) {
    f = make()
    dtfCache.set(key, f)
  }
  return f
}

function safeZone(tz: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return tz
  } catch {
    return 'UTC'
  }
}

/** UTC offset of a time zone at a given instant, in minutes. */
export function tzOffsetMinutes(tz: string, utcMs: number) {
  const zone = safeZone(tz)
  const parts = dtf(`off|${zone}`, () =>
    new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' }),
  ).formatToParts(new Date(utcMs))
  const name = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT'
  const m = /GMT([+-])(\d{1,2}):?(\d{2})?/.exec(name)
  if (!m) return 0
  const v = Number(m[2]) * 60 + Number(m[3] ?? 0)
  return m[1] === '-' ? -v : v
}

export function formatOffset(minutes: number) {
  const sign = minutes < 0 ? '−' : '+'
  const a = Math.abs(minutes)
  const h = Math.floor(a / 60)
  const m = a % 60
  return `UTC${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''}`
}

export function formatDiff(minutes: number) {
  if (minutes === 0) return '±0 h'
  const sign = minutes < 0 ? '−' : '+'
  const a = Math.abs(minutes)
  const h = Math.floor(a / 60)
  const m = a % 60
  return `${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''} h`
}

export function formatLocalTime(utcMs: number, tz: string, withSeconds = false) {
  const zone = safeZone(tz)
  return dtf(`t|${zone}|${withSeconds}`, () =>
    new Intl.DateTimeFormat('de-DE', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      second: withSeconds ? '2-digit' : undefined,
      hourCycle: 'h23',
    }),
  ).format(new Date(utcMs))
}

export function formatLocalDate(utcMs: number, tz: string, style: 'short' | 'long' = 'short') {
  const zone = safeZone(tz)
  return dtf(`d|${zone}|${style}`, () =>
    new Intl.DateTimeFormat('de-DE', {
      timeZone: zone,
      weekday: style === 'long' ? 'long' : 'short',
      day: '2-digit',
      month: style === 'long' ? 'long' : 'short',
      year: style === 'long' ? 'numeric' : undefined,
    }),
  ).format(new Date(utcMs))
}

/** Calendar day difference between the local dates of two instants in two zones (e.g. "+1"). */
export function dayShift(depUtc: number, depTz: string, arrUtc: number, arrTz: string) {
  const ymd = (ms: number, tz: string) => {
    const s = dtf(`ymd|${safeZone(tz)}`, () =>
      new Intl.DateTimeFormat('en-CA', { timeZone: safeZone(tz), year: 'numeric', month: '2-digit', day: '2-digit' }),
    ).format(new Date(ms))
    return Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))
  }
  return Math.round((ymd(arrUtc, arrTz) - ymd(depUtc, depTz)) / 86_400_000)
}

/** Converts a wall-clock time in a zone ("2026-12-03", "14:35") to a UTC epoch. */
export function zonedToUtc(date: string, time: string, tz: string) {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  let utc = guess - tzOffsetMinutes(tz, guess) * 60_000
  utc = guess - tzOffsetMinutes(tz, utc) * 60_000 // second pass settles DST edges
  return utc
}

/** Returns local date (yyyy-mm-dd) and time (HH:MM) strings of an instant in a zone. */
export function utcToZonedParts(utcMs: number, tz: string) {
  const local = new Date(utcMs + tzOffsetMinutes(tz, utcMs) * 60_000)
  const iso = local.toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) }
}

/** Duration formatting: 8 h 30 min */
export function formatDuration(seconds: number, compact = false) {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (compact) return `${h}:${String(m).padStart(2, '0')}`
  if (h === 0) return `${m} min`
  return `${h} h ${String(m).padStart(2, '0')} min`
}

/** Clock-style duration: 08:30:12 */
export function formatClock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export function formatUtc(utcMs: number) {
  return formatLocalTime(utcMs, 'UTC') + 'Z'
}
