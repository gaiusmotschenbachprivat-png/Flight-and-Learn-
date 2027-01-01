// Monthly plan (Einnahmen – Fixkosten – Lebensbudget = Sparleistung) and actual figures.
import type { Category, ISODate, Transaction, WealthDB } from '../db/schema'
import { addDays, addMonthKey, monthEnd, monthKey, monthRange, today, type MonthKey } from '../lib/dates'
import { round2 } from '../lib/format'
import { uid } from '../lib/id'
import { isDepot } from './ledger'
import { flowsBetween } from './wealth'
import { dueInMonth, monthlyEquivalent } from './recurring'

export interface MonthlyPlan {
  income: number
  fixed: number
  /** income − fixed */
  available: number
  variable: number
  /** available − variable */
  savings: number
  savingsRate: number
  incomes: { id: string; name: string; amount: number }[]
  fixedCosts: { id: string; name: string; amount: number }[]
  budgets: { categoryId: string; name: string; amount: number }[]
}

export function monthlyPlan(db: WealthDB): MonthlyPlan {
  const incomes = db.incomes.filter((i) => i.active)
  const fixed = db.fixedCosts.filter((f) => f.active)
  const cat = (id: string) => db.categories.find((c) => c.id === id)?.name ?? '—'
  const income = round2(incomes.reduce((s, i) => s + monthlyEquivalent(i), 0))
  const fixedSum = round2(fixed.reduce((s, f) => s + monthlyEquivalent(f), 0))
  const variable = round2(db.budgets.reduce((s, b) => s + b.amount, 0))
  const available = round2(income - fixedSum)
  const savings = round2(available - variable)
  return {
    income,
    fixed: fixedSum,
    available,
    variable,
    savings,
    savingsRate: income > 0 ? savings / income : 0,
    incomes: incomes.map((i) => ({ id: i.id, name: i.name, amount: monthlyEquivalent(i) })),
    fixedCosts: fixed.map((f) => ({ id: f.id, name: f.name, amount: monthlyEquivalent(f) })),
    budgets: db.budgets.map((b) => ({ categoryId: b.categoryId, name: cat(b.categoryId), amount: b.amount })),
  }
}

export interface MonthActual {
  month: MonthKey
  income: number
  expenses: number
  savings: number
  savingsRate: number | null
  byCategory: Record<string, number>
  incomeByCategory: Record<string, number>
  count: number
}

export function monthActual(db: WealthDB, k: MonthKey): MonthActual {
  const start = `${k}-01`
  const end = monthEnd(k)
  const byCategory: Record<string, number> = {}
  const incomeByCategory: Record<string, number> = {}
  let count = 0
  for (const t of db.transactions) {
    if (t.date < start || t.date > end) continue
    if (t.type === 'expense') {
      const c = t.category ?? 'cat-other'
      byCategory[c] = (byCategory[c] ?? 0) + t.amount
      count++
    } else if (t.type === 'income') {
      const c = t.category ?? 'cat-income-other'
      incomeByCategory[c] = (incomeByCategory[c] ?? 0) + t.amount
      count++
    }
  }
  const f = flowsBetween(db, addDays(start, -1), end)
  return {
    month: k,
    income: f.income,
    expenses: f.expenses,
    savings: f.savings,
    savingsRate: f.income > 0 ? f.savings / f.income : null,
    byCategory,
    incomeByCategory,
    count,
  }
}

/** Months (oldest first) that contain at least one income or expense booking. */
export function monthsWithData(db: WealthDB): MonthKey[] {
  const s = new Set<string>()
  for (const t of db.transactions) if (t.type === 'income' || t.type === 'expense') s.add(monthKey(t.date))
  return [...s].sort()
}

export interface SavingsStats {
  /** last complete month with data */
  lastMonth: MonthActual | null
  avgMonthlySavings: number | null
  avgSavingsRate: number | null
  months: number
  /** yearly: income, expenses, savings, rate for the current calendar year so far */
  year: { year: number; income: number; expenses: number; savings: number; rate: number | null }
}

export function savingsStats(db: WealthDB, ref: ISODate = today()): SavingsStats {
  const current = monthKey(ref)
  const complete = monthsWithData(db).filter((k) => k < current)
  const last12 = complete.slice(-12).map((k) => monthActual(db, k))
  const avg = last12.length ? last12.reduce((s, m) => s + m.savings, 0) / last12.length : null
  const inc = last12.reduce((s, m) => s + m.income, 0)
  const sav = last12.reduce((s, m) => s + m.savings, 0)
  const y = Number(ref.slice(0, 4))
  const fy = flowsBetween(db, `${y - 1}-12-31`, ref)
  return {
    lastMonth: last12.length ? last12[last12.length - 1] : null,
    avgMonthlySavings: avg,
    avgSavingsRate: inc > 0 ? sav / inc : null,
    months: last12.length,
    year: { year: y, income: fy.income, expenses: fy.expenses, savings: fy.savings, rate: fy.income > 0 ? fy.savings / fy.income : null },
  }
}

export interface BudgetLine {
  category: Category
  budget: number
  actual: number
  /** expected spend so far given the day of month */
  pace: number
  ratio: number
}

/** Budget vs actual for one month (variable categories with a budget + fixed cost categories). */
export function budgetVsActual(db: WealthDB, k: MonthKey, ref: ISODate = today()): BudgetLine[] {
  const a = monthActual(db, k)
  const daysInMonth = Number(monthEnd(k).slice(8, 10))
  const elapsed = k < monthKey(ref) ? daysInMonth : k > monthKey(ref) ? 0 : Number(ref.slice(8, 10))
  const fixedByCat: Record<string, number> = {}
  for (const f of db.fixedCosts) if (f.active && dueInMonth(f, k)) fixedByCat[f.categoryId] = (fixedByCat[f.categoryId] ?? 0) + f.amount
  const budgetByCat: Record<string, number> = { ...fixedByCat }
  for (const b of db.budgets) budgetByCat[b.categoryId] = (budgetByCat[b.categoryId] ?? 0) + b.amount
  const cats = new Set([...Object.keys(budgetByCat), ...Object.keys(a.byCategory)])
  const out: BudgetLine[] = []
  for (const id of cats) {
    const category = db.categories.find((c) => c.id === id)
    if (!category || category.kind !== 'expense') continue
    const budget = budgetByCat[id] ?? 0
    const actual = a.byCategory[id] ?? 0
    out.push({ category, budget, actual, pace: (budget * elapsed) / daysInMonth, ratio: budget > 0 ? actual / budget : actual > 0 ? Infinity : 0 })
  }
  return out.sort((x, y) => y.budget - x.budget || y.actual - x.actual)
}

/** Last `n` month keys ending with `ref`'s month. */
export function lastMonths(n: number, ref: ISODate = today()): MonthKey[] {
  const end = monthKey(ref)
  return monthRange(addMonthKey(end, -(n - 1)), end)
}

// ---- expense table (categories × months) ------------------------------------------------------

/** Pseudo rows below the expense categories: money put aside, not spent. */
export const SAVE_ROWS = [
  { id: 'row-invest', name: 'Invest (Wertpapierkäufe)' },
  { id: 'row-save', name: 'Sparen (aufs Cash-/Tagesgeldkonto)' },
] as const
export type SaveRowId = (typeof SAVE_ROWS)[number]['id']

/** Which table row a booking belongs to (null = not part of the expense table). */
export function tableRowOf(db: WealthDB, t: Transaction): string | null {
  if (t.type === 'expense') return t.category && db.categories.some((c) => c.id === t.category) ? t.category : 'cat-other'
  if (t.type === 'buy' && t.payer !== 'parents') return 'row-invest'
  if (t.type === 'transfer' && t.toAccountId) {
    const from = db.accounts.find((a) => a.id === t.accountId)
    const to = db.accounts.find((a) => a.id === t.toAccountId)
    if (!from || !to) return null
    if (isDepot(to) && !isDepot(from)) return 'row-invest'
    if (from.kind === 'checking' && to.kind === 'cash') return 'row-save'
  }
  return null
}

const rowAmount = (t: Transaction) => t.amount + (t.type === 'buy' ? (t.fee ?? 0) : 0)

export interface ExpenseTable {
  months: MonthKey[]
  /** rowId → month → sum */
  cells: Record<string, Record<MonthKey, number>>
  /** rowId → month → bookings (newest first) */
  items: Record<string, Record<MonthKey, Transaction[]>>
  /** planned monthly amount per expense category: budget + active fixed costs */
  plan: Record<string, number>
  rowTotal: (rowId: string) => number
  monthExpenses: (k: MonthKey) => number
  monthSaved: (k: MonthKey) => number
  /** spending of a month split into fixed costs and variable spending, each against its plan */
  breakdown: (k: MonthKey) => MonthBreakdown
}

export interface MonthBreakdown {
  fixed: { spent: number; plan: number; lines: { name: string; amount: number; booked: boolean }[] }
  variable: { spent: number; plan: number }
  saved: number
}

/** A booking counts as fixed cost when it came from a monthly fixed cost, or its category only has fixed costs (no budget). */
export function isFixedSpend(db: WealthDB, t: Transaction): boolean {
  if (t.recurringId) return true
  if (!t.category) return false
  return db.fixedCosts.some((f) => f.active && f.categoryId === t.category) && !db.budgets.some((b) => b.categoryId === t.category)
}

export function expenseTable(db: WealthDB, months: MonthKey[]): ExpenseTable {
  const set = new Set(months)
  const cells: ExpenseTable['cells'] = {}
  const items: ExpenseTable['items'] = {}
  for (const t of db.transactions) {
    const k = monthKey(t.date)
    if (!set.has(k)) continue
    const row = tableRowOf(db, t)
    if (!row) continue
    ;(cells[row] ??= {})[k] = round2((cells[row][k] ?? 0) + rowAmount(t))
    ;((items[row] ??= {})[k] ??= []).push(t)
  }
  for (const r of Object.values(items)) for (const list of Object.values(r)) list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt)))
  const plan: Record<string, number> = {}
  for (const b of db.budgets) plan[b.categoryId] = round2((plan[b.categoryId] ?? 0) + b.amount)
  // with a single month: what is due in that month; otherwise the monthly average
  for (const f of db.fixedCosts) if (f.active) plan[f.categoryId] = round2((plan[f.categoryId] ?? 0) + (months.length === 1 ? (dueInMonth(f, months[0]) ? f.amount : 0) : monthlyEquivalent(f)))
  const saveIds = new Set<string>(SAVE_ROWS.map((r) => r.id))
  const sumMonth = (k: MonthKey, save: boolean) => round2(Object.entries(cells).reduce((s, [id, m]) => (saveIds.has(id) === save ? s + (m[k] ?? 0) : s), 0))
  return {
    months,
    cells,
    items,
    plan,
    rowTotal: (id) => round2(months.reduce((s, k) => s + (cells[id]?.[k] ?? 0), 0)),
    monthExpenses: (k) => sumMonth(k, false),
    monthSaved: (k) => sumMonth(k, true),
    breakdown: (k) => {
      let fixedSpent = 0
      let varSpent = 0
      const fixedTx: Transaction[] = []
      for (const [id, m] of Object.entries(items)) {
        if (saveIds.has(id)) continue
        for (const t of m[k] ?? []) {
          if (isFixedSpend(db, t)) {
            fixedSpent += rowAmount(t)
            fixedTx.push(t)
          } else varSpent += rowAmount(t)
        }
      }
      const active = db.fixedCosts.filter((f) => f.active && dueInMonth(f, k))
      const lines = active.map((f) => ({
        name: f.name,
        amount: f.amount,
        booked: fixedTx.some((t) => t.recurringId === f.id || (t.category === f.categoryId && Math.abs(t.amount - f.amount) < 0.01)),
      }))
      return {
        fixed: { spent: round2(fixedSpent), plan: round2(active.reduce((a, f) => a + f.amount, 0)), lines },
        variable: { spent: round2(varSpent), plan: round2(db.budgets.reduce((a, b) => a + b.amount, 0)) },
        saved: sumMonth(k, true),
      }
    },
  }
}

/** Sets (amount > 0) or removes (null/0) the variable monthly budget of a category in a draft. */
export function setBudget(d: WealthDB, categoryId: string, amount: number | null) {
  const v = amount && amount > 0 ? round2(amount) : 0
  const b = d.budgets.find((x) => x.categoryId === categoryId)
  if (!v) d.budgets = d.budgets.filter((x) => x.categoryId !== categoryId)
  else if (b) b.amount = v
  else d.budgets.push({ id: uid('bud-'), categoryId, amount: v })
}
