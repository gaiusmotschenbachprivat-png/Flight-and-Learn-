// Financial goals: current value, progress, estimated date (from the plan simulation) and the
// monthly rate required for an optional target date.
import type { Goal, ISODate, WealthDB } from '../db/schema'
import { diffMonths, today } from '../lib/dates'
import { totalsAt, type Totals } from './wealth'
import { simulate, type SimMonth } from './savingsPlan'
import { monthlyFromAnnual, requiredMonthly } from './projection'

export const METRIC_LABEL: Record<Goal['metric'], string> = {
  account: 'Konto',
  accounts: 'Mehrere Konten',
  liquid: 'Liquides Vermögen',
  invested: 'Investiertes Vermögen',
  networth: 'Nettovermögen',
}

export function goalValue(g: Goal, t: Totals): number {
  switch (g.metric) {
    case 'account':
    case 'accounts':
      return g.accountIds.reduce((s, id) => s + (t.byAccount[id] ?? 0), 0)
    case 'liquid':
      return t.liquid
    case 'invested':
      return g.accountIds.length ? g.accountIds.reduce((s, id) => s + (t.byAccount[id] ?? 0), 0) : t.invested
    case 'networth':
      return t.net
  }
}

function simValue(db: WealthDB, g: Goal, m: SimMonth): number {
  const acc = (id: string) => {
    const a = db.accounts.find((x) => x.id === id)
    if (a && (a.kind === 'etf' || a.kind === 'fund')) return db.positions.filter((p) => p.accountId === id).reduce((s, p) => s + (m.positions[p.id] ?? 0), 0)
    return m.balances[id] ?? 0
  }
  switch (g.metric) {
    case 'account':
    case 'accounts':
      return g.accountIds.reduce((s, id) => s + acc(id), 0)
    case 'liquid':
      return m.liquid
    case 'invested':
      return g.accountIds.length ? g.accountIds.reduce((s, id) => s + acc(id), 0) : m.invested
    case 'networth':
      return m.net
  }
}

export interface GoalStatus {
  goal: Goal
  current: number
  progress: number
  missing: number
  reached: boolean
  /** estimated date from the savings plan simulation, null if not within the horizon */
  estimate: ISODate | null
  /** required monthly amount to reach the target date (if set) */
  requiredMonthly: number | null
  monthsLeft: number | null
}

const HORIZON = 12 * 45

export function goalStatuses(db: WealthDB, ref: ISODate = today(), sim?: SimMonth[]): GoalStatus[] {
  const t = totalsAt(db, ref)
  const s = db.settings
  const run = sim ?? simulate(db, HORIZON, { annualReturn: s.defaultReturn, cashInterest: avgCashRate(db) }, ref)
  return [...db.goals]
    .filter((g) => !g.archived)
    .sort((a, b) => a.order - b.order)
    .map((goal) => {
      const current = goalValue(goal, t)
      const reached = current >= goal.target
      let estimate: ISODate | null = reached ? ref : null
      if (!reached) for (const m of run) if (simValue(db, goal, m) >= goal.target) {
        estimate = m.date
        break
      }
      let req: number | null = null
      let monthsLeft: number | null = null
      if (goal.targetDate && !reached) {
        monthsLeft = Math.max(0, diffMonths(ref, goal.targetDate))
        const r = goal.metric === 'account' || goal.metric === 'accounts' || goal.metric === 'liquid' ? avgCashRate(db) : s.defaultReturn
        req = requiredMonthly(current, goal.target, monthsLeft, monthlyFromAnnual(r))
      }
      return {
        goal,
        current,
        progress: goal.target > 0 ? Math.max(0, Math.min(1, current / goal.target)) : 0,
        missing: Math.max(0, goal.target - current),
        reached,
        estimate,
        requiredMonthly: req,
        monthsLeft,
      }
    })
}

export function avgCashRate(db: WealthDB): number {
  const cash = db.accounts.filter((a) => a.kind === 'cash' && !a.archived)
  if (!cash.length) return 0
  return cash.reduce((s, a) => s + (a.interestRate ?? 0), 0) / cash.length
}

/** First goal (by order) that is not reached yet. */
export function nextGoal(list: GoalStatus[]): GoalStatus | null {
  return list.find((g) => !g.reached) ?? null
}
