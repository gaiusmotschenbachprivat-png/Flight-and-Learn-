// Monthly plan (Einnahmen – Fixkosten – Lebensbudget = Sparleistung) and actual figures.
import type { Category, ISODate, WealthDB } from '../db/schema'
import { addDays, addMonthKey, monthEnd, monthKey, monthRange, today, type MonthKey } from '../lib/dates'
import { round2 } from '../lib/format'
import { flowsBetween } from './wealth'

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
  const income = round2(incomes.reduce((s, i) => s + i.amount, 0))
  const fixedSum = round2(fixed.reduce((s, f) => s + f.amount, 0))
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
    incomes: incomes.map((i) => ({ id: i.id, name: i.name, amount: i.amount })),
    fixedCosts: fixed.map((f) => ({ id: f.id, name: f.name, amount: f.amount })),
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
  for (const f of db.fixedCosts) if (f.active) fixedByCat[f.categoryId] = (fixedByCat[f.categoryId] ?? 0) + f.amount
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
