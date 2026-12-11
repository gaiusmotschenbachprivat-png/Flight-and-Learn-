// Position analytics: contributions (own vs. third party), cost basis (average cost method),
// shares, gains, realised gains, monthly/yearly performance (Modified Dietz).
import type { ID, ISODate, Position, Transaction, WealthDB } from '../db/schema'
import { addDays, monthEnd, monthRange, monthKey, today } from '../lib/dates'
import { ledgerOf } from './ledger'

export interface PositionStats {
  position: Position
  value: number
  /** net own money invested (buys − sells at cost) */
  investedSelf: number
  investedOther: number
  /** remaining cost basis of current holdings */
  costBasis: number
  gain: number
  gainPct: number | null
  shares: number | null
  avgPrice: number | null
  lastPrice: number | null
  lastValuation: ISODate | null
  realized: number
  /** realised gains per calendar year */
  realizedByYear: Record<string, number>
  buys: number
  sells: number
  /** sum of all purchase amounts ever (gross deposits into the position) */
  totalDeposits: number
}

const tradesOf = (db: WealthDB, id: ID) =>
  db.transactions.filter((t) => t.positionId === id && (t.type === 'buy' || t.type === 'sell')).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : 1))

export function openingCost(db: WealthDB, p: Position): number {
  if (p.openingCost !== undefined) return p.openingCost
  const first = db.valuations.filter((v) => v.positionId === p.id).sort((a, b) => (a.date < b.date ? -1 : 1))[0]
  return first?.source === 'setup' ? first.value : 0
}

export function positionStats(db: WealthDB, p: Position, ref: ISODate = today()): PositionStats {
  const L = ledgerOf(db)
  let cost = openingCost(db, p)
  let shares = p.openingShares ?? 0
  let sharesKnown = p.openingShares !== undefined || cost === 0
  let investedSelf = 0
  let investedOther = 0
  let realized = 0
  let buys = 0
  let sells = 0
  let totalDeposits = 0
  const realizedByYear: Record<string, number> = {}
  for (const t of tradesOf(db, p.id)) {
    if (t.date > ref) continue
    if (t.type === 'buy') {
      const c = t.amount + (t.fee ?? 0)
      cost += c
      buys += t.amount
      totalDeposits += t.amount
      if (t.shares) shares += t.shares
      else sharesKnown = false
      if (t.payer && t.payer !== 'self' && !t.cashAccountId) investedOther += t.amount
      else investedSelf += t.amount
    } else {
      sells += t.amount
      // portion of the holding that was sold
      let fraction: number
      if (t.shares && shares > 0 && sharesKnown) fraction = Math.min(1, t.shares / shares)
      else {
        const before = L.positionValue(p.id, addDays(t.date, -1)) + tradesSameDayBefore(db, p.id, t)
        fraction = before > 0 ? Math.min(1, t.amount / before) : 1
      }
      const costOut = cost * fraction
      const gain = t.amount - (t.fee ?? 0) - costOut
      realized += gain
      const y = t.date.slice(0, 4)
      realizedByYear[y] = (realizedByYear[y] ?? 0) + gain
      cost -= costOut
      if (t.shares) shares -= t.shares
      const ownShare = investedSelf + investedOther > 0 ? investedSelf / (investedSelf + investedOther) : 1
      investedSelf -= costOut * ownShare
      investedOther -= costOut * (1 - ownShare)
    }
  }
  const value = L.positionValue(p.id, ref)
  const vals = db.valuations.filter((v) => v.positionId === p.id && v.date <= ref).sort((a, b) => (a.date < b.date ? -1 : 1))
  const lastPriced = [...vals].reverse().find((v) => v.price)
  const gain = value - cost
  const hasShares = sharesKnown && shares > 1e-9
  return {
    position: p,
    value,
    investedSelf,
    investedOther,
    costBasis: cost,
    gain,
    gainPct: cost > 0 ? gain / cost : null,
    shares: hasShares ? shares : null,
    avgPrice: hasShares ? cost / shares : null,
    lastPrice: lastPriced?.price ?? (hasShares && value > 0 ? value / shares : null),
    lastValuation: vals[vals.length - 1]?.date ?? null,
    realized,
    realizedByYear,
    buys,
    sells,
    totalDeposits,
  }
}

function tradesSameDayBefore(db: WealthDB, id: ID, t: Transaction): number {
  let s = 0
  for (const x of db.transactions) {
    if (x.positionId !== id || x.date !== t.date || x.id === t.id || x.createdAt >= t.createdAt) continue
    if (x.type === 'buy') s += x.amount
    if (x.type === 'sell') s -= x.amount
  }
  return s
}

export interface PerfPeriod {
  key: string
  start: number
  end: number
  flows: number
  gain: number
  /** Modified Dietz approximation */
  pct: number | null
}

function netTrades(db: WealthDB, ids: Set<ID>, from: ISODate, to: ISODate): { flows: number; weighted: number } {
  const span = Math.max(1, (Date.parse(to) - Date.parse(from)) / 86_400_000)
  let flows = 0
  let weighted = 0
  for (const t of db.transactions) {
    if (!t.positionId || !ids.has(t.positionId) || t.date <= from || t.date > to) continue
    const sign = t.type === 'buy' ? 1 : t.type === 'sell' ? -1 : 0
    if (!sign) continue
    const w = (Date.parse(to) - Date.parse(t.date)) / 86_400_000 / span
    flows += sign * t.amount
    weighted += sign * t.amount * w
  }
  return { flows, weighted }
}

/** Performance of a set of positions per month or per year. */
export function performance(db: WealthDB, positionIds: ID[], period: 'month' | 'year', fromMonth: string, toMonth: string = monthKey(today()), now: ISODate = today()): PerfPeriod[] {
  const L = ledgerOf(db)
  const ids = new Set(positionIds)
  const val = (d: ISODate) => positionIds.reduce((s, id) => s + L.positionValue(id, d), 0)
  const keys =
    period === 'month'
      ? monthRange(fromMonth, toMonth)
      : Array.from({ length: Number(toMonth.slice(0, 4)) - Number(fromMonth.slice(0, 4)) + 1 }, (_, i) => String(Number(fromMonth.slice(0, 4)) + i))
  return keys.map((key) => {
    const from = period === 'month' ? addDays(`${key}-01`, -1) : `${Number(key) - 1}-12-31`
    let to = period === 'month' ? monthEnd(key) : `${key}-12-31`
    if (to > now) to = now
    const start = val(from)
    const end = val(to)
    const { flows, weighted } = netTrades(db, ids, from, to)
    const gain = end - start - flows
    const base = start + weighted
    return { key, start, end, flows, gain, pct: base > 1 ? gain / base : null }
  })
}

/** Position value series (for charts). */
export function positionSeries(db: WealthDB, positionIds: ID[], dates: ISODate[]) {
  const L = ledgerOf(db)
  return dates.map((d) => {
    const row: Record<string, number | string> = { date: d }
    let total = 0
    for (const id of positionIds) {
      const v = L.positionValue(id, d)
      row[id] = v
      total += v
    }
    row.total = total
    return row
  })
}

/** Cumulative invested capital (buys − sells, plus opening cost) up to each date. */
export function investedSeries(db: WealthDB, positionIds: ID[], dates: ISODate[]) {
  const ids = new Set(positionIds)
  const trades = db.transactions.filter((t) => t.positionId && ids.has(t.positionId) && (t.type === 'buy' || t.type === 'sell')).sort((a, b) => (a.date < b.date ? -1 : 1))
  const opening = db.positions.filter((p) => ids.has(p.id)).reduce((s, p) => s + openingCost(db, p), 0)
  let i = 0
  let sum = opening
  return dates.map((d) => {
    while (i < trades.length && trades[i].date <= d) {
      sum += trades[i].type === 'buy' ? trades[i].amount : -trades[i].amount
      i++
    }
    return sum
  })
}
