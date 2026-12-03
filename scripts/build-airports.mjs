#!/usr/bin/env node
/**
 * Builds the local airport + runway database used by World Flight Experience.
 *
 * Source: OurAirports (https://ourairports.com/data/) – released into the Public Domain.
 * Time zones are derived from coordinates via @photostructure/tz-lookup (build time only).
 *
 * Usage:  npm run data:airports            (downloads the CSVs from GitHub)
 *         node scripts/build-airports.mjs <dir-with-csvs>
 *
 * Output: public/data/airports.json, public/data/runways.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tzlookup from '@photostructure/tz-lookup'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE = 'https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/'

async function load(name) {
  const local = process.argv[2]
  if (local) return fs.readFileSync(path.join(local, name), 'utf8')
  const res = await fetch(BASE + name)
  if (!res.ok) throw new Error(`Download failed for ${name}: ${res.status}`)
  return res.text()
}

/** Minimal RFC4180 CSV parser (handles quoted fields, escaped quotes and newlines in quotes). */
function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else quoted = false
      } else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else if (c !== '\r') field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  const [header, ...data] = rows
  return data.filter((r) => r.length === header.length).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])))
}

const R = 6371008.8
const toRad = (d) => (d * Math.PI) / 180
const toDeg = (r) => (r * 180) / Math.PI
function destination(lat, lon, bearingDeg, distM) {
  const d = distM / R
  const b = toRad(bearingDeg)
  const p1 = toRad(lat)
  const l1 = toRad(lon)
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b))
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2))
  return [toDeg(p2), ((toDeg(l2) + 540) % 360) - 180]
}
const round = (v, n = 5) => Math.round(v * 10 ** n) / 10 ** n

const [airportsCsv, runwaysCsv, countriesCsv] = await Promise.all([
  load('airports.csv'),
  load('runways.csv'),
  load('countries.csv'),
])

const countries = {}
for (const c of parseCsv(countriesCsv)) countries[c.code] = c.name

// German / common exonyms that are not part of the OurAirports keyword field.
const ALIASES = {
  MUC: 'München', CGN: 'Köln', VIE: 'Wien', FCO: 'Rom', CIA: 'Rom', MXP: 'Mailand Milan', LIN: 'Mailand Milan',
  BGY: 'Mailand Milan', VCE: 'Venedig', NAP: 'Neapel', FLR: 'Florenz', LIS: 'Lissabon', SVO: 'Moskau', DME: 'Moskau',
  VKO: 'Moskau', PEK: 'Peking', PKX: 'Peking Beijing', CAI: 'Kairo', WAW: 'Warschau', PRG: 'Prag', CPH: 'Kopenhagen',
  BRU: 'Brüssel Brussels', ATH: 'Athen Athens', NCE: 'Nizza', GVA: 'Genf', ZRH: 'Zürich', HND: 'Tokio', NRT: 'Tokio Tokyo',
  DEL: 'Neu-Delhi', BOM: 'Bombay', EWR: 'New York', MEX: 'Mexiko-Stadt', TFS: 'Teneriffa', TFN: 'Teneriffa',
  PMI: 'Mallorca', HER: 'Kreta', CHQ: 'Kreta', CTA: 'Sizilien', PMO: 'Sizilien', CFU: 'Korfu', RHO: 'Rhodos',
  KRK: 'Krakau', GDN: 'Danzig', WRO: 'Breslau', OTP: 'Bukarest', BEG: 'Belgrad', CPT: 'Kapstadt', SIN: 'Singapur',
  HKG: 'Hongkong', LED: 'Sankt Petersburg', LGG: 'Lüttich', LUX: 'Luxemburg', TBS: 'Tiflis', EVN: 'Eriwan',
  TLV: 'Tel Aviv', IST: 'Istanbul', SAW: 'Istanbul', GRU: 'São Paulo', GIG: 'Rio de Janeiro', DWC: 'Dubai',
  ICN: 'Seoul', PVG: 'Shanghai', ARN: 'Stockholm', OSL: 'Oslo', HEL: 'Helsinki', BUD: 'Budapest', KEF: 'Reykjavik Island',
  LHR: 'London', LGW: 'London', STN: 'London', LTN: 'London', LCY: 'London', CDG: 'Paris', ORY: 'Paris',
  IAD: 'Washington', DCA: 'Washington', BER: 'Berlin', HAM: 'Hamburg', DUS: 'Düsseldorf', STR: 'Stuttgart',
  NUE: 'Nürnberg', ACE: 'Lanzarote', FUE: 'Fuerteventura', LPA: 'Gran Canaria', MLE: 'Malediven', SEZ: 'Seychellen',
}

const SIZE = { large_airport: 'L', medium_airport: 'M', small_airport: 'S' }
const airports = []
const byRef = new Map()
for (const a of parseCsv(airportsCsv)) {
  if (a.scheduled_service !== 'yes' || !a.iata_code || !SIZE[a.type]) continue
  const lat = Number(a.latitude_deg)
  const lon = Number(a.longitude_deg)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
  const icao = [a.icao_code, a.gps_code, a.ident].find((c) => /^[A-Z]{4}$/.test(c || '')) || ''
  let tz = 'UTC'
  try { tz = tzlookup(lat, lon) } catch { /* keep UTC */ }
  const rec = [
    a.iata_code,
    icao,
    a.name,
    a.municipality || '',
    a.iso_country,
    round(lat),
    round(lon),
    Number(a.elevation_ft) || 0,
    tz,
    SIZE[a.type],
    [ALIASES[a.iata] || '', ...(a.keywords || '').split(',').map((k) => k.trim()).filter((k) => /^[\p{Script=Latin}\d\s.'’()-]+$/u.test(k) && k.length < 40)]
      .filter(Boolean)
      .slice(0, 5)
      .join(', '),
  ]
  airports.push(rec)
  byRef.set(a.id, rec)
}
airports.sort((a, b) => a[0].localeCompare(b[0]))

// Runways: keep open, paved/hard runways with usable geometry.
const runways = {}
for (const r of parseCsv(runwaysCsv)) {
  const ap = byRef.get(r.airport_ref)
  if (!ap || r.closed === '1') continue
  if (/^H\d/.test(r.le_ident) || /WATER|WTR/i.test(r.surface)) continue
  const lengthFt = Number(r.length_ft) || 0
  if (lengthFt < 1500) continue
  let le = [Number(r.le_latitude_deg), Number(r.le_longitude_deg)]
  let he = [Number(r.he_latitude_deg), Number(r.he_longitude_deg)]
  const hasCoords = r.le_latitude_deg && r.he_latitude_deg && le.every(Number.isFinite) && he.every(Number.isFinite)
  if (!hasCoords) {
    // Synthesise the runway from the airport reference point, true heading (or designator) and length.
    let hdg = Number(r.le_heading_degT)
    if (!r.le_heading_degT || !Number.isFinite(hdg)) {
      const m = /^(\d{1,2})/.exec(r.le_ident)
      if (!m) continue
      hdg = Number(m[1]) * 10
    }
    const half = (lengthFt * 0.3048) / 2
    le = destination(ap[5], ap[6], hdg + 180, half)
    he = destination(ap[5], ap[6], hdg, half)
  }
  ;(runways[ap[0]] ||= []).push([
    round(le[0]), round(le[1]), round(he[0]), round(he[1]),
    lengthFt, Number(r.width_ft) || 150, r.le_ident || '', r.he_ident || '',
  ])
}

const out = {
  source: 'OurAirports (public domain) – https://ourairports.com/data/',
  generated: new Date().toISOString().slice(0, 10),
  fields: ['iata', 'icao', 'name', 'city', 'country', 'lat', 'lon', 'elevationFt', 'timezone', 'size', 'keywords'],
  countries,
  airports,
}
fs.mkdirSync(path.join(root, 'public/data'), { recursive: true })
fs.writeFileSync(path.join(root, 'public/data/airports.json'), JSON.stringify(out))
fs.writeFileSync(
  path.join(root, 'public/data/runways.json'),
  JSON.stringify({ fields: ['leLat', 'leLon', 'heLat', 'heLon', 'lengthFt', 'widthFt', 'leIdent', 'heIdent'], runways }),
)
console.log(`airports: ${airports.length}, airports with runways: ${Object.keys(runways).length}`)
