// Net worth, asset groups, history series and the decomposition of wealth changes into
// own savings, third-party payments, interest, market performance and other changes.
import type { Account, AccountKind, ISODate, Transaction, WealthDB } from '../db/schema'
import { addDays, addMonths, diffDays, monthEnd, monthKey, monthRange, today } from '../lib/dates'
import { isDepot, ledgerOf } from './ledger'

export type Group = 'checking' | 'cash' | 'etf' | 'fund' | 'other' | 'liability'
export const GROUP_LABEL: Record<Group, string> = {
  checking: 'Girokonto',
  cash: 'Tagesgeld / Cash',
  etf: 'ETF-Depot',
  fund: 'Deka-Depot',
  other: 'Sonstige Vermögenswerte',
  liability: 'Verbindlichkeiten',
}
export const KIND_LABEL: Record<AccountKind, string> = {
  checking: 'Girokonto',
  cash: 'Tagesgeld / Cash',
  etf: 'ETF-Depot',
  fund: 'Fonds-Depot',
  other: 'Sonstiger Vermögenswert',
  liability: 'Verbindlichkeit',
}

export interface Totals {
  date: ISODate
  byAccount: Record<string, number>
  groups: Record<Group, number>
  /** Gesamtvermögen (all assets, liabilities not deducted) */
  gross: number
  liabilities: number
  /** Nettovermögen = Gesamtvermögen – Verbindlichkeiten */
  net: number
  liquid: number
  invested: number
}

export const activeAccounts = (db: WealthDB) => db.accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order)

export function totalsAt(db: WealthDB, d: ISODate = today()): Totals {
  const L = ledgerOf(db)
  const groups: Record<Group, number> = { checking: 0, cash: 0, etf: 0, fund: 0, other: 0, liability: 0 }
  const byAccount: Record<string, number> = {}
  for (const a of db.accounts) {
    const v = L.accountValue(a.id, d)
    byAccount[a.id] = v
    if (a.kind === 'liability') groups.liability += -v
    else groups[a.kind] += v
  }
  const gross = groups.checking + groups.cash + groups.etf + groups.fund + groups.other
  return {
    date: d,
    byAccount,
    groups,
    gross,
    liabilities: groups.liability,
    net: gross - groups.liability,
    liquid: groups.checking + groups.cash,
    invested: groups.etf + groups.fund,
  }
}

// ---- flows by category ------------------------------------------------------------------------
export interface PeriodFlows {
  income: number
  expenses: number
  /** income – expenses */
  savings: number
  interest: number
  dividends: number
  feesTaxes: number
  /** own money moved into investments (buys − sells, payer self) */
  investSelf: number
  /** investments paid by third parties (e.g. parents → Deka) */
  thirdParty: number
}

const inRange = (t: Transaction, from: ISODate, to: ISODate) => t.date > from && t.date <= to

/** Flows in (from, to]. */
export function flowsBetween(db: WealthDB, from: ISODate, to: ISODate): PeriodFlows {
  const r: PeriodFlows = { income: 0, expenses: 0, savings: 0, interest: 0, dividends: 0, feesTaxes: 0, investSelf: 0, thirdParty: 0 }
  for (const t of db.transactions) {
    if (!inRange(t, from, to)) continue
    switch (t.type) {
      case 'income':
        r.income += t.amount
        break
      case 'expense':
        r.expenses += t.amount
        break
      case 'interest':
        r.interest += t.amount
        break
      case 'dividend':
        r.dividends += t.amount
        break
      case 'fee':
      case 'tax':
        r.feesTaxes += t.amount
        break
      case 'buy':
        r.feesTaxes += t.fee ?? 0
        if (t.payer && t.payer !== 'self' && !t.cashAccountId) r.thirdParty += t.amount
        else r.investSelf += t.amount
        break
      case 'sell':
        r.feesTaxes += t.fee ?? 0
        if (!t.payer || t.payer === 'self') r.investSelf -= t.amount
        break
    }
  }
  r.savings = r.income - r.expenses
  return r
}

// ---- decomposition ----------------------------------------------------------------------------
export interface Decomposition {
  from: ISODate
  to: ISODate
  start: number
  end: number
  change: number
  /** income − expenses */
  savings: number
  thirdParty: number
  interest: number
  /** dividends + price changes of all positions */
  marketGain: number
  marketLoss: number
  feesTaxes: number
  /** corrections from balance updates, unrecorded bookings */
  other: number
}

/** Explains the change of net worth in (from, to]. */
export function decompose(db: WealthDB, from: ISODate, to: ISODate): Decomposition {
  const L = ledgerOf(db)
  const start = totalsAt(db, from).net
  const end = totalsAt(db, to).net
  const f = flowsBetween(db, from, to)
  let gain = 0
  let loss = 0
  for (const p of db.positions) {
    const dv = L.positionValue(p.id, to) - L.positionValue(p.id, from)
    let trades = 0
    for (const t of db.transactions) {
      if (t.positionId !== p.id || !inRange(t, from, to)) continue
      if (t.type === 'buy') trades += t.amount
      else if (t.type === 'sell') trades -= t.amount
      else if (t.type === 'dividend' && L.accounts.get(t.accountId) && isDepot(L.accounts.get(t.accountId)!)) trades += t.amount
      else if ((t.type === 'fee' || t.type === 'tax') && L.accounts.get(t.accountId) && isDepot(L.accounts.get(t.accountId)!)) trades -= t.amount
    }
    const m = dv - trades
    if (m >= 0) gain += m
    else loss += m
  }
  gain += f.dividends
  const change = end - start
  const explained = f.savings + f.thirdParty + f.interest + gain + loss - f.feesTaxes
  return {
    from,
    to,
    start,
    end,
    change,
    savings: f.savings,
    thirdParty: f.thirdParty,
    interest: f.interest,
    marketGain: gain,
    marketLoss: loss,
    feesTaxes: f.feesTaxes,
    other: change - explained,
  }
}

// ---- history ----------------------------------------------------------------------------------
export type Range = '1M' | '3M' | '6M' | '1J' | '3J' | '5J' | 'MAX'
export const RANGES: { id: Range; label: string }[] = [
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '6M', label: '6M' },
  { id: '1J', label: '1J' },
  { id: '3J', label: '3J' },
  { id: '5J', label: '5J' },
  { id: 'MAX', label: 'Max' },
]

export function rangeStart(range: Range, end: ISODate, dataStart: ISODate | null): ISODate {
  const months = { '1M': 1, '3M': 3, '6M': 6, '1J': 12, '3J': 36, '5J': 60, MAX: 0 }[range]
  if (!months) return dataStart ?? addMonths(end, -1)
  return addMonths(end, -months)
}

export interface HistoryPoint {
  date: ISODate
  net: number
  liquid: number
  invested: number
  liabilities: number
  /** cumulative own savings + third-party payments + other changes since the series start (+ start value) */
  contributed: number
  /** cumulative interest + market result − fees since the series start */
  performance: number
  /** true when the date lies before tracking started */
  beforeStart: boolean
}

/** Evenly spaced sample dates between from and to (daily → weekly → monthly). */
export function sampleDates(from: ISODate, to: ISODate): ISODate[] {
  const days = Math.max(1, diffDays(from, to))
  const out: ISODate[] = []
  if (days <= 120) {
    const step = days <= 45 ? 1 : 3
    for (let d = from; d < to; d = addDays(d, step)) out.push(d)
  } else if (days <= 400) {
    for (let d = from; d < to; d = addDays(d, 7)) out.push(d)
  } else {
    out.push(from)
    for (const k of monthRange(monthKey(addMonths(from, 1)), monthKey(to))) {
      const e = monthEnd(k)
      if (e < to && e > from) out.push(e)
    }
  }
  out.push(to)
  return out
}

export function history(db: WealthDB, from: ISODate, to: ISODate = today()): HistoryPoint[] {
  const L = ledgerOf(db)
  const dataStart = L.startDate
  const dates = sampleDates(from, to)
  const out: HistoryPoint[] = []
  let contributed = 0
  let performance = 0
  let prev: ISODate | null = null
  for (const d of dates) {
    const t = totalsAt(db, d)
    if (prev === null) {
      contributed = t.net
      performance = 0
    } else {
      const dc = decompose(db, prev, d)
      contributed += dc.savings + dc.thirdParty + dc.other
      performance += dc.interest + dc.marketGain + dc.marketLoss - dc.feesTaxes
    }
    out.push({
      date: d,
      net: t.net,
      liquid: t.liquid,
      invested: t.invested,
      liabilities: t.liabilities,
      contributed,
      performance,
      beforeStart: !!dataStart && d < dataStart,
    })
    prev = d
  }
  return out
}

export interface MonthChange extends Decomposition {
  month: string
}

/** Month-by-month decomposition (for the stacked bar chart). */
export function monthlyChanges(db: WealthDB, fromMonth: string, toMonth: string): MonthChange[] {
  return monthRange(fromMonth, toMonth).map((k) => {
    const prevEnd = addDays(`${k}-01`, -1)
    const end = monthEnd(k) > today() ? today() : monthEnd(k)
    return { month: k, ...decompose(db, prevEnd, end) }
  })
}

export const accountById = (db: WealthDB, id?: string): Account | undefined => db.accounts.find((a) => a.id === id)
