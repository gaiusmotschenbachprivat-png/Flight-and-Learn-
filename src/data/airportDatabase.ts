// AirportDatabase: loads the bundled OurAirports extract and provides fast, ranked search.
import type { Airport, Runway } from '../types'
import { bearing, destinationPoint, distance } from '../lib/geo'

type RawAirport = [string, string, string, string, string, number, number, number, string, 'L' | 'M' | 'S', string]
type RawRunway = [number, number, number, number, number, number, string, string]

interface SearchEntry {
  airport: Airport
  iata: string
  icao: string
  name: string
  city: string
  country: string
  words: string[]
  keywords: string[]
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .trim()

const SIZE_BONUS = { L: 40, M: 18, S: 0 }

class AirportDatabaseImpl {
  private airports: Airport[] = []
  private byIata = new Map<string, Airport>()
  private byIcao = new Map<string, Airport>()
  private index: SearchEntry[] = []
  private runways: Record<string, RawRunway[]> = {}
  private loading: Promise<void> | null = null
  source = ''
  ready = false

  load(): Promise<void> {
    if (this.loading) return this.loading
    const base = import.meta.env.BASE_URL
    this.loading = (async () => {
      const [aRes, rRes] = await Promise.all([fetch(`${base}data/airports.json`), fetch(`${base}data/runways.json`)])
      if (!aRes.ok) throw new Error(`Flughafendaten konnten nicht geladen werden (HTTP ${aRes.status}).`)
      const data = (await aRes.json()) as { source: string; countries: Record<string, string>; airports: RawAirport[] }
      this.source = data.source
      let regionNames: Intl.DisplayNames | null = null
      try {
        regionNames = new Intl.DisplayNames(['de'], { type: 'region' })
      } catch {
        regionNames = null
      }
      const countryName = (cc: string) => {
        try {
          return regionNames?.of(cc) ?? data.countries[cc] ?? cc
        } catch {
          return data.countries[cc] ?? cc
        }
      }
      for (const r of data.airports) {
        const a: Airport = {
          iata: r[0],
          icao: r[1],
          name: r[2],
          city: r[3],
          countryCode: r[4],
          country: countryName(r[4]),
          lat: r[5],
          lon: r[6],
          elevationFt: r[7],
          timezone: r[8],
          size: r[9],
        }
        this.airports.push(a)
        this.byIata.set(a.iata, a)
        if (a.icao) this.byIcao.set(a.icao, a)
        const enCountry = data.countries[a.countryCode] ?? ''
        const name = fold(a.name)
        const city = fold(a.city)
        const country = fold(`${a.country} ${enCountry}`)
        this.index.push({
          airport: a,
          iata: a.iata.toLowerCase(),
          icao: a.icao.toLowerCase(),
          name,
          city,
          country,
          words: `${name} ${city} ${country} ${fold(r[10] ?? '')}`.split(' ').filter(Boolean),
          keywords: fold(r[10] ?? '').split(' ').filter((w) => w.length >= 3),
        })
      }
      if (rRes.ok) {
        const rw = (await rRes.json()) as { runways: Record<string, RawRunway[]> }
        this.runways = rw.runways
      }
      this.ready = true
    })()
    this.loading.catch(() => {
      this.loading = null
    })
    return this.loading
  }

  get count() {
    return this.airports.length
  }

  get(iata: string) {
    return this.byIata.get(iata.toUpperCase())
  }

  getByIcao(icao: string) {
    return this.byIcao.get(icao.toUpperCase())
  }

  all() {
    return this.airports
  }

  /** Ranked search over IATA, ICAO, airport name, city and country. */
  search(query: string, limit = 8): Airport[] {
    const q = fold(query)
    if (!q) return []
    const tokens = q.split(' ').filter(Boolean)
    const scored: { a: Airport; s: number }[] = []
    for (const e of this.index) {
      let s = 0
      if (q.length <= 4) {
        if (e.iata === q) s = Math.max(s, 1000)
        if (e.icao === q) s = Math.max(s, 950)
        if (q.length >= 2 && e.iata.startsWith(q)) s = Math.max(s, 520)
        if (q.length >= 2 && e.icao.startsWith(q)) s = Math.max(s, 480)
      }
      if (e.city === q) s = Math.max(s, 800)
      else if (e.city.startsWith(q)) s = Math.max(s, 640)
      if (e.name.startsWith(q)) s = Math.max(s, 600)
      if (q.length >= 3 && e.keywords.some((k) => k.startsWith(q))) s = Math.max(s, 590)
      // every token must prefix-match some word
      if (s === 0 || tokens.length > 1) {
        let all = true
        let prefixHits = 0
        for (const t of tokens) {
          let hit = false
          for (const w of e.words) {
            if (w.startsWith(t)) {
              hit = true
              prefixHits++
              break
            }
          }
          if (!hit && !(e.name.includes(t) || e.city.includes(t))) {
            all = false
            break
          }
        }
        if (all) s = Math.max(s, 300 + prefixHits * 40)
      }
      if (s > 0) scored.push({ a: e.airport, s: s + SIZE_BONUS[e.airport.size] })
    }
    scored.sort((x, y) => y.s - x.s || x.a.name.localeCompare(y.a.name))
    return scored.slice(0, limit).map((x) => x.a)
  }

  /** Popular hubs for quick selection. */
  featured(): Airport[] {
    return ['FRA', 'JFK', 'LHR', 'DXB', 'SIN', 'HND', 'SYD', 'LAX', 'CDG', 'GRU', 'JNB', 'MUC']
      .map((c) => this.byIata.get(c))
      .filter((a): a is Airport => !!a)
  }

  /**
   * Both usable directions of every runway at an airport. Falls back to a synthetic
   * 3 km runway aligned with `fallbackHeading` when no runway geometry is available.
   */
  runwayOptions(a: Airport, fallbackHeading: number): Runway[] {
    const raw = this.runways[a.iata] ?? []
    const out: Runway[] = []
    for (const r of raw) {
      const le = { lat: r[0], lon: r[1] }
      const he = { lat: r[2], lon: r[3] }
      const lengthM = Math.max(distance(le, he), r[4] * 0.3048 * 0.9)
      const widthM = r[5] * 0.3048
      if (distance(le, he) < 300) continue
      out.push({ start: le, end: he, ident: r[6] || 'RWY', lengthM, widthM, headingDeg: bearing(le, he), synthetic: false })
      out.push({ start: he, end: le, ident: r[7] || 'RWY', lengthM, widthM, headingDeg: bearing(he, le), synthetic: false })
    }
    if (out.length === 0) {
      const hdg = Math.round(fallbackHeading / 10) * 10
      const start = destinationPoint(a, hdg + 180, 1500)
      const end = destinationPoint(a, hdg, 1500)
      const num = String(Math.round(hdg / 10) % 36 || 36).padStart(2, '0')
      out.push({ start, end, ident: num, lengthM: 3000, widthM: 45, headingDeg: bearing(start, end), synthetic: true })
    }
    return out
  }
}

export const AirportDatabase = new AirportDatabaseImpl()
