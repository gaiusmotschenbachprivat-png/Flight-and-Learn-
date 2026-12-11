// WEEKLY WEALTH REVIEW: weekly figures, comparison with the previous review, automatic summary.
import type { ISODate, WealthDB, WeeklyReview } from '../db/schema'
import { addDays, monthKey, monthEnd, today } from '../lib/dates'
import { fmtEUR, fmtSigned, fmtPct } from '../lib/format'
import { budgetVsActual } from './budget'
import { detectRecurring, increasedCategories, unusualExpenses } from './analysis'
import { goalStatuses } from './goals'
import { flowsBetween, totalsAt } from './wealth'

export interface ReviewDraft {
  date: ISODate
  from: ISODate
  balances: Record<string, number>
  netWorth: number
  liquid: number
  invested: number
  previous: WeeklyReview | null
  /** net worth one week ago according to the stored data (fallback when there is no previous review) */
  netWorthWeekAgo: number
  weekIncome: number
  weekExpenses: number
  investDeposits: number
  depotChange: number
  goals: WeeklyReview['goals']
  summary: string[]
  findings: string[]
}

export function previousReview(db: WealthDB, date: ISODate): WeeklyReview | null {
  return [...db.reviews].filter((r) => r.date < date).sort((a, b) => (a.date < b.date ? 1 : -1))[0] ?? null
}

export function buildReview(db: WealthDB, date: ISODate = today()): ReviewDraft {
  const from = addDays(date, -7)
  const t = totalsAt(db, date)
  const prev = previousReview(db, date)
  const weekAgo = totalsAt(db, prev?.date ?? from)
  const f = flowsBetween(db, from, date)
  // depot change this week excluding deposits
  const depotChange = t.invested - weekAgo.invested - f.investSelf - f.thirdParty
  const goals = goalStatuses(db, date).map((g) => ({ goalId: g.goal.id, name: g.goal.name, current: g.current, target: g.goal.target }))
  const statuses = goalStatuses(db, date)

  const base = prev ? prev.netWorth : weekAgo.net
  const delta = t.net - base
  const summary: string[] = []
  summary.push(
    `Dein Nettovermögen liegt bei ${fmtEUR(t.net)} – ${delta >= 0 ? 'ein Plus' : 'ein Minus'} von ${fmtEUR(Math.abs(delta))} gegenüber ${prev ? 'dem letzten Review' : 'der Vorwoche'}.`,
  )
  const saved = f.income - f.expenses
  if (f.income || f.expenses) summary.push(`Diese Woche: ${fmtEUR(f.income)} Einnahmen, ${fmtEUR(f.expenses)} Ausgaben – ${saved >= 0 ? 'gespart' : 'mehr ausgegeben als eingenommen'}: ${fmtEUR(Math.abs(saved))}.`)
  else summary.push('Diese Woche wurden keine Einnahmen oder Ausgaben erfasst.')
  if (f.investSelf > 0) summary.push(`Neu investiert: ${fmtEUR(f.investSelf)} aus eigener Sparleistung${f.thirdParty ? ` und ${fmtEUR(f.thirdParty)} durch Dritte (z. B. Eltern → Deka)` : ''}.`)
  if (t.invested > 0) summary.push(`Depotentwicklung ohne Einzahlungen: ${fmtSigned(depotChange)} (${t.invested - depotChange > 0 ? fmtPct(depotChange / (t.invested - depotChange)) : '–'}).`)
  const reachedNow = statuses.filter((g) => g.reached && !(prev?.goals.find((x) => x.goalId === g.goal.id && x.current >= x.target)))
  for (const g of reachedNow) if (prev) summary.push(`Ziel erreicht: „${g.goal.name}“ (${fmtEUR(g.goal.target)}).`)
  const next = statuses.find((g) => !g.reached)
  if (next) summary.push(`Nächstes Ziel „${next.goal.name}“: ${fmtPct(next.progress)} erreicht, es fehlen ${fmtEUR(next.missing)}.`)

  const findings: string[] = []
  for (const a of db.accounts) {
    if (a.archived || a.minBalance === undefined) continue
    if ((t.byAccount[a.id] ?? 0) < a.minBalance) findings.push(`${a.institution} ${a.name} liegt mit ${fmtEUR(t.byAccount[a.id] ?? 0)} unter dem Mindestbestand von ${fmtEUR(a.minBalance)}.`)
  }
  const m = monthKey(date)
  for (const b of budgetVsActual(db, m, date)) {
    if (b.budget > 0 && b.actual > b.budget) findings.push(`Budget „${b.category.name}“ überschritten: ${fmtEUR(b.actual)} von ${fmtEUR(b.budget)}.`)
    else if (b.budget > 0 && b.actual > b.pace * 1.2 && b.actual - b.pace > 15 && date < monthEnd(m))
      findings.push(`„${b.category.name}“ liegt über dem Monatstempo: ${fmtEUR(b.actual)} ausgegeben, anteilig wären ${fmtEUR(b.pace)} geplant.`)
  }
  for (const c of increasedCategories(db, m)) {
    const name = db.categories.find((x) => x.id === c.categoryId)?.name ?? 'Kategorie'
    findings.push(`Höhere Ausgaben bei „${name}“: ${fmtEUR(c.current)} statt Ø ${fmtEUR(c.average)}.`)
  }
  for (const r of detectRecurring(db, date)) if (r.increased && r.lastDate > from) findings.push(`Wiederkehrende Zahlung gestiegen: ${r.name} jetzt ${fmtEUR(r.last)} (vorher ${fmtEUR(r.previous ?? r.amount)}).`)
  for (const x of unusualExpenses(db, addDays(from, 1), date)) findings.push(`Größere Ausgabe am ${x.date.slice(8, 10)}.${x.date.slice(5, 7)}.: ${x.counterparty || x.note || 'ohne Beschreibung'} – ${fmtEUR(x.amount)}.`)
  const unconfirmed = db.transactions.filter((x) => x.suggested).length
  if (unconfirmed) findings.push(`${unconfirmed} automatisch kategorisierte Buchung${unconfirmed === 1 ? '' : 'en'} warten auf deine Bestätigung.`)

  return {
    date,
    from,
    balances: Object.fromEntries(db.accounts.filter((a) => !a.archived).map((a) => [a.id, a.kind === 'liability' ? -(t.byAccount[a.id] ?? 0) : t.byAccount[a.id] ?? 0])),
    netWorth: t.net,
    liquid: t.liquid,
    invested: t.invested,
    previous: prev,
    netWorthWeekAgo: weekAgo.net,
    weekIncome: f.income,
    weekExpenses: f.expenses,
    investDeposits: f.investSelf,
    depotChange,
    goals,
    summary,
    findings,
  }
}
