// Simplified German capital income tax overview (no tax advice).
// - Abgeltungsteuer 25 % + Soli 5,5 % = 26,375 % (configurable, e.g. incl. church tax)
// - Teilfreistellung 30 % for equity funds/ETFs
// - Sparer-Pauschbetrag 1.000 € (configurable), split across Freistellungsaufträge
// - Vorabpauschale for accumulating funds: value at start of year × Basiszins × 0,7, capped at the
//   value increase, reduced by 1/12 per full month before a purchase; taxed at the start of the next year.
import type { ISODate, Position, WealthDB } from '../db/schema'
import { ledgerOf } from './ledger'
import { positionStats } from './investments'
import { today } from '../lib/dates'

export interface VorabRow {
  position: Position
  year: number
  basiszins: number | null
  startValue: number
  endValue: number
  basisertrag: number
  vorabpauschale: number
  taxable: number
  /** true if the year is not finished (end value = current value) */
  estimate: boolean
}

export function vorabpauschale(db: WealthDB, p: Position, year: number, ref: ISODate = today()): VorabRow {
  const L = ledgerOf(db)
  const bz = db.settings.basiszins[String(year)]
  const startD = `${year - 1}-12-31`
  const endD = `${year}-12-31` > ref ? ref : `${year}-12-31`
  const startValue = L.positionValue(p.id, startD)
  const endValue = L.positionValue(p.id, endD)
  let basisertrag = 0
  let buysInYear = 0
  if (bz !== undefined) {
    basisertrag = startValue * bz * 0.7
    for (const t of db.transactions) {
      if (t.positionId !== p.id || t.type !== 'buy' || t.date.slice(0, 4) !== String(year)) continue
      const month = Number(t.date.slice(5, 7))
      basisertrag += t.amount * bz * 0.7 * ((13 - month) / 12)
      buysInYear += t.amount
    }
  }
  let sellsInYear = 0
  for (const t of db.transactions) if (t.positionId === p.id && t.type === 'sell' && t.date.slice(0, 4) === String(year)) sellsInYear += t.amount
  const increase = endValue - startValue - buysInYear + sellsInYear
  const vp = Math.max(0, Math.min(basisertrag, increase))
  return {
    position: p,
    year,
    basiszins: bz ?? null,
    startValue,
    endValue,
    basisertrag,
    vorabpauschale: vp,
    taxable: vp * (1 - (p.partialExemption ?? 0)),
    estimate: endD < `${year}-12-31`,
  }
}

export interface TaxOverview {
  year: number
  interest: number
  dividends: number
  dividendsTaxable: number
  realized: number
  realizedTaxable: number
  /** Vorabpauschale of the previous year, taxed in January of this year */
  vorabPrevYear: number
  unrealized: number
  taxableTotal: number
  allowance: number
  allowanceUsed: number
  allowanceLeft: number
  estimatedTax: number
  taxPaid: number
  orders: { institution: string; amount: number }[]
  ordersTotal: number
}

export function taxOverview(db: WealthDB, year: number, ref: ISODate = today()): TaxOverview {
  const y = String(year)
  let interest = 0
  let dividends = 0
  let dividendsTaxable = 0
  let taxPaid = 0
  for (const t of db.transactions) {
    if (t.date.slice(0, 4) !== y) continue
    if (t.type === 'interest') interest += t.amount
    if (t.type === 'dividend') {
      dividends += t.amount
      const p = db.positions.find((x) => x.id === t.positionId)
      dividendsTaxable += t.amount * (1 - (p?.partialExemption ?? 0))
    }
    if (t.type === 'tax') taxPaid += t.amount
  }
  let realized = 0
  let realizedTaxable = 0
  let unrealized = 0
  let vorabPrev = 0
  for (const p of db.positions) {
    const st = positionStats(db, p, ref)
    const r = st.realizedByYear[y] ?? 0
    realized += r
    realizedTaxable += r * (1 - (p.partialExemption ?? 0))
    unrealized += st.gain
    if (p.assetType !== 'stock') vorabPrev += vorabpauschale(db, p, year - 1, ref).taxable
  }
  const taxableTotal = interest + dividendsTaxable + realizedTaxable + vorabPrev
  const allowance = db.settings.sparerPauschbetrag
  const allowanceUsed = Math.min(allowance, Math.max(0, taxableTotal))
  const ordersTotal = db.settings.exemptionOrders.reduce((s, o) => s + o.amount, 0)
  return {
    year,
    interest,
    dividends,
    dividendsTaxable,
    realized,
    realizedTaxable,
    vorabPrevYear: vorabPrev,
    unrealized,
    taxableTotal,
    allowance,
    allowanceUsed,
    allowanceLeft: Math.max(0, allowance - allowanceUsed),
    estimatedTax: Math.max(0, taxableTotal - allowance) * db.settings.capitalGainsTax,
    taxPaid,
    orders: db.settings.exemptionOrders,
    ordersTotal,
  }
}
