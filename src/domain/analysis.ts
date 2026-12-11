// Spending analysis: recurring payments, increased spending, unusual bookings.
import type { ISODate, Transaction, WealthDB } from '../db/schema'
import { addDays, addMonthKey, monthKey, today } from '../lib/dates'
import { monthActual } from './budget'

export interface Recurring {
  key: string
  name: string
  categoryId?: string
  /** typical amount (median) */
  amount: number
  last: number
  lastDate: ISODate
  months: number
  increased: boolean
  /** previous typical amount when increased */
  previous?: number
  inPlan: boolean
  type: 'income' | 'expense'
}

export function normalizeParty(s: string): string {
  return s
    .toLowerCase()
    .replace(/[0-9]+/g, ' ')
    .replace(/\b(gmbh|ag|se|ltd|inc|sagt danke|kartenzahlung|lastschrift|sepa|online|payment|www|com|de|eu)\b/g, ' ')
    .replace(/[^a-zäöüß]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, 3)
    .join(' ')
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Detects payments that occur in at least 3 different months with a similar amount. */
export function detectRecurring(db: WealthDB, ref: ISODate = today()): Recurring[] {
  const from = addDays(ref, -400)
  const groups = new Map<string, Transaction[]>()
  for (const t of db.transactions) {
    if ((t.type !== 'expense' && t.type !== 'income') || t.date < from || t.date > ref) continue
    const name = normalizeParty(t.counterparty || t.note || '')
    if (!name) continue
    const key = `${t.type}:${name}`
    const list = groups.get(key) ?? []
    list.push(t)
    groups.set(key, list)
  }
  const planNames = [...db.fixedCosts, ...db.incomes].map((f) => normalizeParty(f.name))
  const out: Recurring[] = []
  for (const [key, list] of groups) {
    list.sort((a, b) => (a.date < b.date ? -1 : 1))
    const months = new Set(list.map((t) => monthKey(t.date)))
    if (months.size < 3) continue
    const amounts = list.map((t) => t.amount)
    const med = median(amounts)
    const similar = amounts.filter((a) => Math.abs(a - med) <= Math.max(1, med * 0.2)).length
    if (similar < 3) continue
    const last = list[list.length - 1]
    const prevAmounts = list.slice(0, -1).map((t) => t.amount)
    const prevMed = prevAmounts.length ? median(prevAmounts.slice(-3)) : med
    const increased = last.type === 'expense' && last.amount > prevMed * 1.05 + 0.5
    const name = last.counterparty || last.note || key
    const n = normalizeParty(name)
    out.push({
      key,
      name,
      categoryId: last.category,
      amount: med,
      last: last.amount,
      lastDate: last.date,
      months: months.size,
      increased,
      previous: increased ? prevMed : undefined,
      inPlan: planNames.some((p) => p && (n.includes(p) || p.includes(n))),
      type: last.type as 'income' | 'expense',
    })
  }
  return out.sort((a, b) => b.amount - a.amount)
}

export interface CategoryTrend {
  categoryId: string
  current: number
  average: number
  delta: number
}

/** Categories whose spending in `month` is clearly above the average of the 3 months before. */
export function increasedCategories(db: WealthDB, month: string = monthKey(today())): CategoryTrend[] {
  const cur = monthActual(db, month).byCategory
  const prev = [1, 2, 3].map((i) => monthActual(db, addMonthKey(month, -i)).byCategory)
  const withData = prev.filter((p) => Object.keys(p).length > 0)
  if (!withData.length) return []
  const out: CategoryTrend[] = []
  for (const [id, v] of Object.entries(cur)) {
    const avg = withData.reduce((s, p) => s + (p[id] ?? 0), 0) / withData.length
    if (v > avg * 1.25 && v - avg >= 20) out.push({ categoryId: id, current: v, average: avg, delta: v - avg })
  }
  return out.sort((a, b) => b.delta - a.delta)
}

/** Single expenses that are large compared with the usual amounts of their category. */
export function unusualExpenses(db: WealthDB, from: ISODate, to: ISODate): Transaction[] {
  const byCat = new Map<string, number[]>()
  for (const t of db.transactions) if (t.type === 'expense' && t.date < from) byCat.set(t.category ?? '', [...(byCat.get(t.category ?? '') ?? []), t.amount])
  return db.transactions.filter((t) => {
    if (t.type !== 'expense' || t.date < from || t.date > to) return false
    const hist = byCat.get(t.category ?? '') ?? []
    const med = hist.length >= 3 ? median(hist) : null
    return t.amount >= 150 || (med !== null && t.amount > med * 3 && t.amount >= 40)
  })
}
