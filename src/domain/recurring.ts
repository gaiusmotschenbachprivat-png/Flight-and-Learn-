// Regular incomes and expenses ("Regelmäßig"): every entry has a rhythm (monthly, every 3/6/12 months or
// once), a first month and a day. With `autoBook` WEALTH books the transaction itself when it is due.
// `bookedThrough` remembers the last handled month, so a deleted booking is not recreated and pausing
// never backfills.
import type { FixedCost, ID, IncomeSource, ISODate, Transaction, WealthDB } from '../db/schema'
import { addMonthKey, monthEnd, monthKey, today, type MonthKey } from '../lib/dates'
import { round2 } from '../lib/format'
import { uid } from '../lib/id'

/** At most this many months are caught up at once (e.g. after not opening the app for a long time). */
const MAX_CATCH_UP = 24

export type Regular = Pick<FixedCost, 'amount' | 'every' | 'startMonth' | 'active'>

export const RHYTHMS: { value: string; label: string }[] = [
  { value: '1', label: 'Monatlich' },
  { value: '3', label: 'Alle 3 Monate' },
  { value: '6', label: 'Halbjährlich' },
  { value: '12', label: 'Jährlich' },
  { value: '0', label: 'Einmalig' },
]

export function bookingDate(m: MonthKey, day: number): ISODate {
  const last = Number(monthEnd(m).slice(8, 10))
  return `${m}-${String(Math.min(Math.max(1, day), last)).padStart(2, '0')}`
}

const idx = (m: MonthKey) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1

/** Whether the entry falls into month m (ignores `active`). */
export function dueInMonth(x: Pick<FixedCost, 'every' | 'startMonth'>, m: MonthKey): boolean {
  const every = x.every ?? 1
  if (!x.startMonth) return every === 1 || every === undefined
  if (m < x.startMonth) return false
  if (every === 0) return m === x.startMonth
  return (idx(m) - idx(x.startMonth)) % every === 0
}

/** Average amount per month (for the monthly plan). One-off entries count 0. */
export function monthlyEquivalent(x: Regular): number {
  const every = x.every ?? 1
  return every === 0 ? 0 : round2(x.amount / every)
}

export function rhythmLabel(x: Pick<FixedCost, 'every' | 'startMonth' | 'dayOfMonth'>): string {
  const every = x.every ?? 1
  const day = x.dayOfMonth ?? 1
  const d = day >= 31 ? 'Monatsende' : `${day}.`
  const m = x.startMonth ? `${x.startMonth.slice(5, 7)}/${x.startMonth.slice(0, 4)}` : ''
  if (every === 0) return x.startMonth ? `einmalig am ${bookingDate(x.startMonth, day).split('-').reverse().join('.')}` : 'einmalig'
  if (every === 1) return `monatlich am ${d}`
  const name = every === 12 ? 'jährlich' : every === 6 ? 'halbjährlich' : `alle ${every} Monate`
  return `${name} am ${d}${m ? ` ab ${m}` : ''}`
}

export interface DueBooking {
  kind: 'income' | 'expense'
  id: ID
  month: MonthKey
  date: ISODate
}

type Item = (FixedCost | IncomeSource) & { kind: 'income' | 'expense' }
const items = (db: WealthDB): Item[] => [...db.fixedCosts.map((f) => ({ ...f, kind: 'expense' as const })), ...db.incomes.map((i) => ({ ...i, kind: 'income' as const }))]

export function dueRecurring(db: WealthDB, day: ISODate = today()): DueBooking[] {
  const out: DueBooking[] = []
  const now = monthKey(day)
  for (const f of items(db)) {
    if (!f.active || !f.autoBook || !(f.amount > 0)) continue
    const through = f.bookedThrough ?? addMonthKey(now, -1)
    let m = addMonthKey(through, 1)
    if (m < addMonthKey(now, -MAX_CATCH_UP + 1)) m = addMonthKey(now, -MAX_CATCH_UP + 1)
    for (; m <= now; m = addMonthKey(m, 1)) {
      if (!dueInMonth(f, m)) continue
      const date = bookingDate(m, f.dayOfMonth ?? 1)
      if (date > day) break
      out.push({ kind: f.kind, id: f.id, month: m, date })
    }
  }
  return out
}

/** Creates the due bookings in a draft database. Returns the created transactions. */
export function bookRecurring(d: WealthDB, day: ISODate = today()): Transaction[] {
  const made: Transaction[] = []
  const usable = (id: ID) => d.accounts.some((a) => a.id === id && !a.archived)
  for (const b of dueRecurring(d, day)) {
    const f = (b.kind === 'expense' ? d.fixedCosts : d.incomes).find((x) => x.id === b.id)!
    const t: Transaction = {
      id: uid('tx-'),
      type: b.kind,
      date: b.date,
      amount: f.amount,
      accountId: usable(f.accountId) ? f.accountId : d.plan.sourceAccountId,
      category: f.categoryId,
      counterparty: f.name,
      recurringId: f.id,
      createdAt: new Date().toISOString(),
    }
    d.transactions.push(t)
    f.bookedThrough = b.month
    made.push(t)
  }
  return made
}

/**
 * Where automatic booking should start when it is switched on (or resumes): never before the first
 * month, never in the past; this month only if its payment is not already recorded.
 */
export function initialBookedThrough(db: WealthDB, f: Pick<FixedCost, 'id' | 'categoryId' | 'amount' | 'startMonth'>, day: ISODate = today(), type: 'income' | 'expense' = 'expense'): MonthKey {
  const now = monthKey(day)
  if (f.startMonth && f.startMonth > now) return addMonthKey(f.startMonth, -1)
  const already = db.transactions.some((t) => t.type === type && monthKey(t.date) === now && (t.recurringId === f.id || (t.category === f.categoryId && Math.abs(t.amount - f.amount) < 0.01)))
  return already ? now : addMonthKey(now, -1)
}
