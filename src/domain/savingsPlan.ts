// Savings plan phases: which phase is active (from real, stored balances), what to transfer this
// month, and a month-by-month simulation used by goals, dashboard forecasts and scenarios.
import type { Allocation, ID, ISODate, PhaseCondition, PlanPhase, Transaction, WealthDB } from '../db/schema'
import { addMonths, monthKey, today } from '../lib/dates'
import { round2 } from '../lib/format'
import { uid } from '../lib/id'
import { monthlyPlan } from './budget'
import { ledgerOf } from './ledger'

export interface PlanContext {
  date: ISODate
  balance: (accountId: ID) => number
  incomeActive: (incomeId: ID) => boolean
}

export function realContext(db: WealthDB, date: ISODate = today()): PlanContext {
  const L = ledgerOf(db)
  return {
    date,
    balance: (id) => L.accountValue(id, date),
    incomeActive: (id) => !!db.incomes.find((i) => i.id === id)?.active,
  }
}

export function conditionMet(c: PhaseCondition, ctx: PlanContext): boolean {
  switch (c.kind) {
    case 'date':
      return ctx.date >= c.date
    case 'balance':
      return ctx.balance(c.accountId) >= c.min - 0.005
    case 'incomeActive':
      return ctx.incomeActive(c.incomeId)
  }
}

export const sortedPhases = (db: WealthDB) => [...db.plan.phases].sort((a, b) => a.order - b.order)

/** The last enabled phase (by order) whose conditions all hold. */
export function activePhase(db: WealthDB, ctx: PlanContext): PlanPhase | null {
  let found: PlanPhase | null = null
  for (const p of sortedPhases(db)) if (p.enabled && p.conditions.every((c) => conditionMet(c, ctx))) found = p
  return found
}

/** Next phase in order that is not yet active, with the conditions still missing. */
export function nextPhase(db: WealthDB, ctx: PlanContext): { phase: PlanPhase; missing: PhaseCondition[] } | null {
  const act = activePhase(db, ctx)
  const list = sortedPhases(db).filter((p) => p.enabled)
  const idx = act ? list.findIndex((p) => p.id === act.id) : -1
  for (const p of list.slice(idx + 1)) {
    const missing = p.conditions.filter((c) => !conditionMet(c, ctx))
    if (missing.length) return { phase: p, missing }
  }
  return null
}

export interface MonthAllocation {
  phase: PlanPhase | null
  lines: { allocation: Allocation; amount: number; note?: string }[]
  /** amount kept on the Girokonto because of the buffer rule */
  keptOnSource: number
  total: number
  planSavings: number
  /** planSavings − total; negative = plan exceeds the available savings */
  difference: number
}

/** What should be moved this month according to the active phase and the buffer rule. */
export function allocationFor(db: WealthDB, ctx: PlanContext): MonthAllocation {
  const phase = activePhase(db, ctx)
  const plan = monthlyPlan(db)
  const lines: MonthAllocation['lines'] = (phase?.allocations ?? []).map((a) => ({ allocation: a, amount: a.amount }))
  let kept = 0
  const r = db.plan.bufferRule
  if (r.enabled && lines.length && ctx.balance(r.accountId) < r.min) {
    const line = lines.find((l) => l.allocation.target.kind === 'account' && l.allocation.target.accountId === r.fromAccountId)
    if (line) {
      kept = Math.min(r.amount, line.amount)
      line.amount = round2(line.amount - kept)
      line.note = `${kept.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} bleiben auf dem Girokonto (Puffer unter ${r.min.toLocaleString('de-DE')} €)`
    }
  }
  const total = round2(lines.reduce((s, l) => s + l.amount, 0))
  return { phase, lines, keptOnSource: kept, total, planSavings: plan.savings, difference: round2(plan.savings - total - kept) }
}

/**
 * Transactions that realise this month's allocation: one transfer from the Girokonto to each cash
 * account (including the money a savings plan needs on its funding account) plus the ETF purchases.
 */
export function bookingFor(db: WealthDB, month: string, alloc: MonthAllocation, date: ISODate): Transaction[] {
  const src = db.plan.sourceAccountId
  const now = new Date().toISOString()
  const toCash = new Map<ID, number>()
  const buys: Transaction[] = []
  const key = `${month}:${alloc.phase?.id ?? 'none'}`
  for (const l of alloc.lines) {
    if (l.amount <= 0) continue
    const t = l.allocation.target
    if (t.kind === 'account') {
      if (t.accountId !== src) toCash.set(t.accountId, (toCash.get(t.accountId) ?? 0) + l.amount)
    } else {
      const pos = db.positions.find((p) => p.id === t.positionId)
      if (!pos) continue
      const funding = pos.fundingAccountId
      if (funding && funding !== src) toCash.set(funding, (toCash.get(funding) ?? 0) + l.amount)
      buys.push({
        id: uid('tx-'),
        date,
        type: 'buy',
        amount: l.amount,
        accountId: pos.accountId,
        positionId: pos.id,
        cashAccountId: funding ?? src,
        payer: 'self',
        note: `Sparplan ${l.allocation.label}`,
        planKey: key,
        createdAt: now,
      })
    }
  }
  const transfers: Transaction[] = [...toCash].map(([acc, amount]) => ({
    id: uid('tx-'),
    date,
    type: 'transfer' as const,
    amount: round2(amount),
    accountId: src,
    toAccountId: acc,
    note: `Sparrate ${alloc.phase?.name ?? ''}`.trim(),
    planKey: key,
    createdAt: now,
  }))
  return [...transfers, ...buys]
}

export const isBooked = (db: WealthDB, month: string) => db.transactions.some((t) => t.planKey?.startsWith(`${month}:`))

// ---- simulation -------------------------------------------------------------------------------
export interface SimAssumptions {
  /** nominal return p.a. for investments */
  annualReturn: number
  /** interest p.a. on cash accounts */
  cashInterest: number
  /** Minijob assumed active from this date (scenario only) */
  minijobFrom?: ISODate
  /** override: fixed monthly amounts instead of the plan for a given month index */
  override?: (monthIndex: number) => { invest: number; cash: number } | null
}

export interface SimMonth {
  month: string
  date: ISODate
  phaseId: string | null
  balances: Record<ID, number>
  /** position values */
  positions: Record<ID, number>
  invested: number
  liquid: number
  net: number
  contributedInvest: number
  contributedTotal: number
}

const monthlyRate = (annual: number) => Math.pow(1 + annual, 1 / 12) - 1

/**
 * Month-by-month projection starting from the real balances at `start`.
 * Each month: plan savings land on the source account, the active phase's allocation is executed
 * (respecting the buffer rule), unallocated surplus stays on the surplus account, third-party savings
 * plans (Deka 25 € by parents) continue, investments grow with `annualReturn`, cash with `cashInterest`.
 */
export function simulate(db: WealthDB, months: number, a: SimAssumptions, start: ISODate = today()): SimMonth[] {
  const L = ledgerOf(db)
  const balances: Record<ID, number> = {}
  const positions: Record<ID, number> = {}
  for (const acc of db.accounts) if (acc.kind !== 'etf' && acc.kind !== 'fund') balances[acc.id] = L.accountValue(acc.id, start)
  for (const p of db.positions) positions[p.id] = L.positionValue(p.id, start)
  const rInv = monthlyRate(a.annualReturn)
  const rCash = monthlyRate(a.cashInterest)
  const minijob = db.incomes.find((i) => i.name.toLowerCase().includes('minijob'))
  const plan = monthlyPlan(db)
  const posAccount = new Map(db.positions.map((p) => [p.id, p]))
  const accKind = new Map(db.accounts.map((x) => [x.id, x.kind]))
  const out: SimMonth[] = []
  let contributedInvest = 0
  let contributedTotal = 0
  const src = db.plan.sourceAccountId
  const surplus = db.plan.surplusAccountId || src
  for (let m = 1; m <= months; m++) {
    const date = addMonths(start, m)
    const ctx: PlanContext = {
      date,
      balance: (id) => {
        const k = accKind.get(id)
        if (k === 'etf' || k === 'fund') return db.positions.filter((p) => p.accountId === id).reduce((s, p) => s + (positions[p.id] ?? 0), 0)
        return balances[id] ?? 0
      },
      incomeActive: (id) => {
        const inc = db.incomes.find((i) => i.id === id)
        if (inc?.active) return true
        return !!(minijob && id === minijob.id && a.minijobFrom && date >= a.minijobFrom)
      },
    }
    // savings available this month
    let savings = plan.savings
    if (minijob && !minijob.active && a.minijobFrom && date >= a.minijobFrom) savings += minijob.amount
    const ov = a.override?.(m)
    let phaseId: string | null = null
    if (ov) {
      const etf = db.positions.find((p) => p.planPayer !== 'parents' && posAccount.get(p.id)?.assetType === 'etf') ?? db.positions[0]
      if (etf) positions[etf.id] = (positions[etf.id] ?? 0) + ov.invest
      balances[surplus] = (balances[surplus] ?? 0) + ov.cash
      contributedInvest += ov.invest
      contributedTotal += ov.invest + ov.cash
    } else {
      const alloc = allocationFor(db, ctx)
      phaseId = alloc.phase?.id ?? null
      balances[src] = (balances[src] ?? 0) + savings
      contributedTotal += savings
      for (const l of alloc.lines) {
        if (l.amount <= 0) continue
        const t = l.allocation.target
        balances[src] -= l.amount
        if (t.kind === 'account') balances[t.accountId] = (balances[t.accountId] ?? 0) + l.amount
        else {
          positions[t.positionId] = (positions[t.positionId] ?? 0) + l.amount
          contributedInvest += l.amount
        }
      }
      // unallocated surplus stays on the surplus account (default: cash)
      if (alloc.phase && alloc.phase.allocations.length) {
        const rest = savings - alloc.total - alloc.keptOnSource
        if (rest > 0 && surplus !== src) {
          balances[src] -= rest
          balances[surplus] = (balances[surplus] ?? 0) + rest
        }
      }
    }
    // third-party savings plans (e.g. Deka by parents)
    for (const p of db.positions) {
      if (p.planPayer && p.planPayer !== 'self' && p.monthlyPlan && !p.archived) {
        positions[p.id] = (positions[p.id] ?? 0) + p.monthlyPlan
        contributedTotal += p.monthlyPlan
      }
    }
    // growth
    for (const id of Object.keys(positions)) positions[id] *= 1 + rInv
    for (const acc of db.accounts) if (acc.kind === 'cash') balances[acc.id] = (balances[acc.id] ?? 0) * (1 + rCash)
    const invested = Object.values(positions).reduce((s, v) => s + v, 0)
    let liquid = 0
    let liab = 0
    for (const acc of db.accounts) {
      if (acc.kind === 'checking' || acc.kind === 'cash') liquid += balances[acc.id] ?? 0
      if (acc.kind === 'liability') liab += balances[acc.id] ?? 0
    }
    const other = db.accounts.filter((x) => x.kind === 'other').reduce((s, x) => s + (balances[x.id] ?? 0), 0)
    out.push({
      month: monthKey(date),
      date,
      phaseId,
      balances: { ...balances },
      positions: { ...positions },
      invested,
      liquid,
      net: invested + liquid + other + liab,
      contributedInvest,
      contributedTotal,
    })
  }
  return out
}
