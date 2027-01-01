// Monthly automatic bookings for fixed costs (rent, subscriptions …). A fixed cost with `autoBook`
// creates one expense per month on `dayOfMonth`, once that day has come. `bookedThrough` remembers the
// last booked month, so a deleted booking is not recreated and pausing never backfills.
import type { FixedCost, ID, ISODate, Transaction, WealthDB } from '../db/schema'
import { addMonthKey, monthEnd, monthKey, today, type MonthKey } from '../lib/dates'
import { uid } from '../lib/id'

/** At most this many months are caught up at once (e.g. after not opening the app for a long time). */
const MAX_CATCH_UP = 24

export function bookingDate(m: MonthKey, day: number): ISODate {
  const last = Number(monthEnd(m).slice(8, 10))
  return `${m}-${String(Math.min(Math.max(1, day), last)).padStart(2, '0')}`
}

export interface DueBooking {
  fixedId: ID
  month: MonthKey
  date: ISODate
}

export function dueRecurring(db: WealthDB, day: ISODate = today()): DueBooking[] {
  const out: DueBooking[] = []
  const now = monthKey(day)
  for (const f of db.fixedCosts) {
    if (!f.active || !f.autoBook || !(f.amount > 0)) continue
    const through = f.bookedThrough ?? addMonthKey(now, -1)
    let m = addMonthKey(through, 1)
    if (m < addMonthKey(now, -MAX_CATCH_UP + 1)) m = addMonthKey(now, -MAX_CATCH_UP + 1)
    for (; m <= now; m = addMonthKey(m, 1)) {
      const date = bookingDate(m, f.dayOfMonth ?? 1)
      if (date > day) break
      out.push({ fixedId: f.id, month: m, date })
    }
  }
  return out
}

/** Creates the due bookings in a draft database. Returns the created transactions. */
export function bookRecurring(d: WealthDB, day: ISODate = today()): Transaction[] {
  const made: Transaction[] = []
  const usable = (id: ID) => d.accounts.some((a) => a.id === id && !a.archived)
  for (const b of dueRecurring(d, day)) {
    const f = d.fixedCosts.find((x) => x.id === b.fixedId)!
    const t: Transaction = {
      id: uid('tx-'),
      type: 'expense',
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
 * Where automatic booking should start when it is switched on (or a paused cost resumes): this month,
 * unless this month's payment is already recorded (same category and amount) – then next month.
 */
export function initialBookedThrough(db: WealthDB, f: Pick<FixedCost, 'id' | 'categoryId' | 'amount'>, day: ISODate = today()): MonthKey {
  const now = monthKey(day)
  const already = db.transactions.some((t) => t.type === 'expense' && monthKey(t.date) === now && (t.recurringId === f.id || (t.category === f.categoryId && Math.abs(t.amount - f.amount) < 0.01)))
  return already ? now : addMonthKey(now, -1)
}
