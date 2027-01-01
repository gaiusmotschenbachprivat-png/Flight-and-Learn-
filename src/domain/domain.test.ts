import { describe, expect, it } from 'vitest'
import { IDS, initialDB, withExamplePlan } from '../db/defaults'
import type { Transaction, WealthDB } from '../db/schema'
import { monthlyPlan, monthActual } from './budget'
import { Ledger } from './ledger'
import { activePhase, allocationFor, bookingFor, realContext, simulate, type PlanContext } from './savingsPlan'
import { compound, futureValue, monthlyFromAnnual, requiredMonthly, runScenario, taxOnGains } from './projection'
import { decompose, flowsBetween, totalsAt } from './wealth'
import { positionStats, performance } from './investments'
import { fiNeeds } from './fi'
import { vorabpauschale } from './tax'
import { goalStatuses } from './goals'
import { detectRecurring } from './analysis'
import { buildReview } from './review'

const D0 = '2026-12-01'
const base = (): WealthDB => withExamplePlan(initialDB({ date: D0, giro: 550, trCash: 1150, trDepot: 0, deka: 350, currentAge: 21 }), D0)
let n = 0
const tx = (p: Partial<Transaction> & Pick<Transaction, 'type' | 'amount' | 'accountId' | 'date'>): Transaction => ({ id: `t${n++}`, createdAt: `2026-01-01T00:00:${String(n % 60).padStart(2, '0')}Z`, ...p })

describe('monthly plan', () => {
  it('matches the owner’s calculation', () => {
    const p = monthlyPlan(base())
    expect(p.income).toBe(1305)
    expect(p.fixed).toBe(607.98)
    expect(p.available).toBe(697.02)
    expect(p.variable).toBe(350)
    expect(p.savings).toBe(347.02)
  })
  it('ignores the inactive Minijob until activated', () => {
    const db = base()
    expect(monthlyPlan(db).income).toBe(1305)
    db.incomes.find((i) => i.id === IDS.minijob)!.active = true
    expect(monthlyPlan(db).income).toBe(1885)
    expect(monthlyPlan(db).savings).toBe(927.02)
  })
})

describe('ledger', () => {
  it('adds flows after an anchor and walks backwards before it', () => {
    const db = base()
    db.transactions.push(tx({ type: 'expense', amount: 50, accountId: IDS.giro, date: '2026-12-03' }))
    db.transactions.push(tx({ type: 'expense', amount: 20, accountId: IDS.giro, date: '2026-11-20' }))
    const L = new Ledger(db)
    expect(L.accountValue(IDS.giro, D0)).toBe(550)
    expect(L.accountValue(IDS.giro, '2026-12-05')).toBe(500)
    // before the setup anchor: 550 + 20 (the expense on 20.11. had not happened yet)
    expect(L.accountValue(IDS.giro, '2026-11-19')).toBe(570)
  })
  it('a newer anchor overrides older flows', () => {
    const db = base()
    db.transactions.push(tx({ type: 'expense', amount: 50, accountId: IDS.giro, date: '2026-12-03' }))
    db.anchors.push({ id: 'a2', accountId: IDS.giro, date: '2026-12-04', value: 480, source: 'manual' })
    expect(new Ledger(db).accountValue(IDS.giro, '2026-12-10')).toBe(480)
  })
  it('transfers move money without changing net worth or income', () => {
    const db = base()
    db.transactions.push(tx({ type: 'transfer', amount: 350, accountId: IDS.giro, toAccountId: IDS.trCash, date: '2026-12-02' }))
    const t = totalsAt(db, '2026-12-02')
    expect(t.byAccount[IDS.giro]).toBe(200)
    expect(t.byAccount[IDS.trCash]).toBe(1500)
    expect(t.net).toBe(550 + 1150 + 350)
    expect(flowsBetween(db, D0, '2026-12-31').income).toBe(0)
  })
  it('buys move cash into the depot position', () => {
    const db = base()
    db.transactions.push(tx({ type: 'buy', amount: 100, shares: 0.8, accountId: IDS.trDepot, positionId: IDS.vwce, cashAccountId: IDS.trCash, date: '2026-12-02' }))
    const t = totalsAt(db, '2026-12-02')
    expect(t.byAccount[IDS.trCash]).toBe(1050)
    expect(t.byAccount[IDS.trDepot]).toBe(100)
    expect(t.invested).toBe(450)
    expect(t.liquid).toBe(1600)
  })
  it('liabilities reduce net worth', () => {
    const db = base()
    db.accounts.push({ id: 'loan', name: 'Kredit', institution: 'X', kind: 'liability', dataSource: 'manual', order: 9, createdAt: '' })
    db.anchors.push({ id: 'l1', accountId: 'loan', date: D0, value: 300, source: 'manual' })
    const t = totalsAt(db, D0)
    expect(t.liabilities).toBe(300)
    expect(t.net).toBe(t.gross - 300)
  })
})

describe('decomposition', () => {
  it('separates savings, deposits and market performance', () => {
    const db = base()
    db.transactions.push(tx({ type: 'income', amount: 1305, accountId: IDS.giro, date: '2026-12-02' }))
    db.transactions.push(tx({ type: 'expense', amount: 958, accountId: IDS.giro, date: '2026-12-03' }))
    db.transactions.push(tx({ type: 'buy', amount: 100, accountId: IDS.trDepot, positionId: IDS.vwce, cashAccountId: IDS.trCash, date: '2026-12-04' }))
    db.transactions.push(tx({ type: 'interest', amount: 2, accountId: IDS.trCash, date: '2026-12-05' }))
    db.transactions.push(tx({ type: 'buy', amount: 25, accountId: IDS.deka, positionId: IDS.dekaFund, payer: 'parents', date: '2026-12-15' }))
    db.valuations.push({ id: 'v1', positionId: IDS.vwce, date: '2026-12-20', value: 110, source: 'manual' })
    db.valuations.push({ id: 'v2', positionId: IDS.dekaFund, date: '2026-12-20', value: 370, source: 'manual' })
    const d = decompose(db, D0, '2026-12-31')
    expect(d.savings).toBeCloseTo(347)
    expect(d.thirdParty).toBe(25)
    expect(d.interest).toBe(2)
    expect(d.marketGain).toBeCloseTo(10)
    expect(d.marketLoss).toBeCloseTo(-5)
    expect(d.other).toBeCloseTo(0)
    expect(d.change).toBeCloseTo(347 + 25 + 2 + 10 - 5)
  })
})

describe('savings plan phases', () => {
  const ctx = (db: WealthDB, date: string, cash: number, giro = 550): PlanContext => ({
    date,
    balance: (id) => (id === IDS.trCash ? cash : id === IDS.giro ? giro : 0),
    incomeActive: (id) => !!db.incomes.find((i) => i.id === id)?.active,
  })
  it('switches phases by date, balance and income', () => {
    const db = base()
    expect(activePhase(db, ctx(db, '2026-12-15', 1150))?.id).toBe('phase-0')
    expect(activePhase(db, ctx(db, '2027-01-01', 1150))?.id).toBe('phase-1')
    expect(activePhase(db, ctx(db, '2027-03-01', 2000))?.id).toBe('phase-2')
    db.incomes.find((i) => i.id === IDS.minijob)!.active = true
    expect(activePhase(db, ctx(db, '2027-05-01', 2100))?.id).toBe('phase-3')
  })
  it('applies the buffer rule below 500 € on the Girokonto', () => {
    const db = base()
    const a = allocationFor(db, ctx(db, '2027-01-02', 1200, 450))
    expect(a.keptOnSource).toBe(100)
    expect(a.lines.find((l) => l.allocation.id === 'al-1-cash')!.amount).toBe(150)
    expect(a.total).toBe(250)
    const b = allocationFor(db, ctx(db, '2027-01-02', 1200, 600))
    expect(b.keptOnSource).toBe(0)
    expect(b.total).toBe(350)
    expect(b.difference).toBeCloseTo(-2.98)
  })
  it('books one transfer to Trade Republic and the ETF purchase', () => {
    const db = base()
    const a = allocationFor(db, ctx(db, '2027-01-02', 1200, 600))
    const tx = bookingFor(db, '2027-01', a, '2027-01-02')
    const tr = tx.filter((t) => t.type === 'transfer')
    expect(tr).toHaveLength(1)
    expect(tr[0].amount).toBe(350)
    expect(tr[0].toAccountId).toBe(IDS.trCash)
    const buy = tx.find((t) => t.type === 'buy')!
    expect(buy.amount).toBe(100)
    expect(buy.cashAccountId).toBe(IDS.trCash)
  })
  it('uses real balances for the active phase', () => {
    const db = base()
    expect(activePhase(db, realContext(db, '2027-01-05'))?.id).toBe('phase-1')
    // the app never mutates a db object in place (every change is a new copy), so neither do we here
    const next = structuredClone(db)
    next.anchors.push({ id: 'c', accountId: IDS.trCash, date: '2027-01-04', value: 2000, source: 'manual' })
    expect(activePhase(next, realContext(next, '2027-01-05'))?.id).toBe('phase-2')
  })
  it('simulation reaches phase 2 and keeps Deka contributions separate', () => {
    const db = base()
    const sim = simulate(db, 24, { annualReturn: 0, cashInterest: 0 }, D0)
    const phase2 = sim.find((m) => m.phaseId === 'phase-2')
    expect(phase2).toBeTruthy()
    // cash 1150 + 250/month → 2000 after 4 months of phase 1 (Jan–Apr 2027)
    expect(phase2!.month).toBe('2027-05')
    const last = sim[sim.length - 1]
    expect(last.positions[IDS.dekaFund]).toBe(350 + 24 * 25)
  })
})

describe('compound interest', () => {
  it('with 0 % equals the sum of deposits', () => {
    const r = compound({ start: 1000, monthly: 100, yearly: 0, years: 2, annualReturn: 0, ter: 0, inflation: 0 })
    expect(r.final.value).toBeCloseTo(3400)
    expect(r.final.deposits).toBe(3400)
  })
  it('monthly compounding reproduces the annual rate', () => {
    const r = compound({ start: 1000, monthly: 0, yearly: 0, years: 1, annualReturn: 0.07, ter: 0, inflation: 0 })
    expect(r.final.value).toBeCloseTo(1070, 6)
  })
  it('loop and closed formula agree', () => {
    const r = compound({ start: 500, monthly: 250, yearly: 0, years: 10, annualReturn: 0.05, ter: 0, inflation: 0 })
    expect(r.final.value).toBeCloseTo(futureValue(500, 250, 120, monthlyFromAnnual(0.05)), 6)
  })
  it('costs and inflation', () => {
    const r = compound({ start: 10_000, monthly: 0, yearly: 0, years: 10, annualReturn: 0.07, ter: 0.002, inflation: 0.02 })
    expect(r.netReturn).toBeCloseTo(1.07 * 0.998 - 1)
    expect(r.final.real).toBeCloseTo(r.final.value / Math.pow(1.02, 10))
  })
  it('required monthly rate inverts the future value', () => {
    const rm = monthlyFromAnnual(0.06)
    const pmt = requiredMonthly(2000, 50_000, 120, rm)
    expect(futureValue(2000, pmt, 120, rm)).toBeCloseTo(50_000, 4)
  })
  it('taxes gains after Teilfreistellung and allowance', () => {
    expect(taxOnGains(10_000, { rate: 0.26375, partialExemption: 0.3, allowance: 1000 })).toBeCloseTo((7000 - 1000) * 0.26375)
  })
  it('runs the long-term scenario with fixed segments', () => {
    const db = base()
    const sc = db.scenarios[0]
    const rows = runScenario(db, { ...sc, annualReturn: 0 }, D0)
    expect(rows).toHaveLength(10)
    expect(rows[6].investPerMonth).toBeCloseTo(4000)
    expect(rows[9].investPerMonth).toBeCloseTo(1000)
  })
})

describe('investments', () => {
  it('average cost, shares and realised gains', () => {
    const db = base()
    db.transactions.push(tx({ type: 'buy', amount: 100, shares: 1, accountId: IDS.trDepot, positionId: IDS.vwce, cashAccountId: IDS.trCash, date: '2027-01-02' }))
    db.transactions.push(tx({ type: 'buy', amount: 120, shares: 1, accountId: IDS.trDepot, positionId: IDS.vwce, cashAccountId: IDS.trCash, date: '2027-02-02' }))
    db.valuations.push({ id: 'v', positionId: IDS.vwce, date: '2027-02-10', value: 260, price: 130, source: 'manual' })
    db.transactions.push(tx({ type: 'sell', amount: 130, shares: 1, accountId: IDS.trDepot, positionId: IDS.vwce, cashAccountId: IDS.trCash, date: '2027-02-11' }))
    const s = positionStats(db, db.positions[0], '2027-02-12')
    expect(s.shares).toBeCloseTo(1)
    expect(s.realized).toBeCloseTo(130 - 110)
    expect(s.costBasis).toBeCloseTo(110)
    expect(s.value).toBeCloseTo(130)
    expect(s.avgPrice).toBeCloseTo(110)
  })
  it('separates parents’ Deka payments', () => {
    const db = base()
    db.transactions.push(tx({ type: 'buy', amount: 25, accountId: IDS.deka, positionId: IDS.dekaFund, payer: 'parents', date: '2027-01-15' }))
    const s = positionStats(db, db.positions[1], '2027-01-20')
    expect(s.investedOther).toBe(25)
    expect(s.investedSelf).toBe(0)
    expect(s.costBasis).toBe(375)
  })
  it('monthly performance excludes deposits', () => {
    const db = base()
    db.transactions.push(tx({ type: 'buy', amount: 100, accountId: IDS.trDepot, positionId: IDS.vwce, cashAccountId: IDS.trCash, date: '2027-01-02' }))
    db.valuations.push({ id: 'v', positionId: IDS.vwce, date: '2027-01-31', value: 105, source: 'manual' })
    const p = performance(db, [IDS.vwce], 'month', '2027-01', '2027-01', '2027-02-15')[0]
    expect(p.gain).toBeCloseTo(5)
  })
})

describe('financial independence', () => {
  it('computes required capital per withdrawal rate', () => {
    const r = fiNeeds({ monthlyExpenses: 2000, otherIncomeMonthly: 0, withdrawalRate: 0.04, currentAge: 30, targetAge: 30, inflation: 0.02, expectedReturn: 0.05, withdrawalTax: 0 })
    expect(r.selected.capitalToday).toBeCloseTo(600_000)
    expect(r.rows.find((x) => x.rate === 0.025)!.capitalToday).toBeCloseTo(960_000)
  })
  it('grosses up taxes and inflates to the target age', () => {
    const r = fiNeeds({ monthlyExpenses: 2000, otherIncomeMonthly: 500, withdrawalRate: 0.035, currentAge: 20, targetAge: 30, inflation: 0.02, expectedReturn: 0.05, withdrawalTax: 0.1 })
    expect(r.netNeedToday).toBe(18_000)
    expect(r.grossNeedToday).toBeCloseTo(20_000)
    expect(r.selected.capitalNominal).toBeCloseTo((20_000 * Math.pow(1.02, 10)) / 0.035)
  })
})

describe('tax', () => {
  it('Vorabpauschale is capped by the value increase', () => {
    const db = base()
    db.valuations.push({ id: 'a', positionId: IDS.vwce, date: '2025-12-31', value: 10_000, source: 'manual' })
    db.valuations.push({ id: 'b', positionId: IDS.vwce, date: '2026-12-31', value: 11_000, source: 'manual' })
    const r = vorabpauschale(db, db.positions[0], 2026, '2027-02-01')
    expect(r.basisertrag).toBeCloseTo(10_000 * 0.032 * 0.7)
    expect(r.vorabpauschale).toBeCloseTo(224)
    expect(r.taxable).toBeCloseTo(224 * 0.7)
  })
})

describe('goals, analysis, review', () => {
  it('goal progress and estimated dates', () => {
    const db = base()
    const g = goalStatuses(db, D0)
    const buffer = g.find((x) => x.goal.id === 'goal-buffer')!
    expect(buffer.reached).toBe(true)
    const em = g.find((x) => x.goal.id === 'goal-emergency')!
    expect(em.missing).toBe(850)
    expect(em.estimate).toBeTruthy()
  })
  it('detects recurring payments and increases', () => {
    const db = base()
    for (const [m, a] of [['2026-08', 6.99], ['2026-09', 6.99], ['2026-10', 6.99], ['2026-11', 7.99]] as const)
      db.transactions.push(tx({ type: 'expense', amount: a, accountId: IDS.giro, date: `${m}-05`, counterparty: 'Spotify AB', category: 'cat-subs' }))
    const r = detectRecurring(db, '2026-11-30')
    expect(r).toHaveLength(1)
    expect(r[0].increased).toBe(true)
    expect(r[0].inPlan).toBe(true)
  })
  it('weekly review summarises the week', () => {
    const db = base()
    db.transactions.push(tx({ type: 'income', amount: 855, accountId: IDS.giro, date: '2026-12-03', category: 'cat-bafoeg' }))
    db.transactions.push(tx({ type: 'expense', amount: 40, accountId: IDS.giro, date: '2026-12-04', category: 'cat-food' }))
    const r = buildReview(db, '2026-12-06')
    expect(r.weekIncome).toBe(855)
    expect(r.weekExpenses).toBe(40)
    expect(r.summary.length).toBeGreaterThan(2)
    expect(monthActual(db, '2026-12').savings).toBe(815)
  })
})

describe('setup values', () => {
  it('keeps the cost basis of starting holdings', () => {
    const db = base()
    const deka = db.positions.find((p) => p.id === IDS.dekaFund)!
    expect(positionStats(db, deka, D0).gain).toBe(0)
    const next = structuredClone(db)
    next.valuations = next.valuations.filter((v) => v.positionId !== IDS.dekaFund)
    next.valuations.push({ id: 'r', positionId: IDS.dekaFund, date: D0, value: 360, source: 'review' })
    expect(positionStats(next, deka, D0).gain).toBe(10)
  })
})

describe('expense table', () => {
  it('sums expenses per category and month, keeps invest/saving separate', async () => {
    const { expenseTable } = await import('./budget')
    const db = structuredClone(withExamplePlan(initialDB({ date: '2026-12-01', giro: 550, trCash: 1150, trDepot: 0, deka: 350, currentAge: 21 }), '2026-12-01'))
    const base = { createdAt: '2026-12-01T00:00:00Z', accountId: 'acc-giro' }
    db.transactions.push(
      { ...base, id: 't1', type: 'expense', date: '2026-12-03', amount: 42.5, category: 'cat-food' },
      { ...base, id: 't2', type: 'expense', date: '2026-12-10', amount: 20, category: 'cat-food' },
      { ...base, id: 't3', type: 'expense', date: '2026-11-10', amount: 60, category: 'cat-car' },
      { ...base, id: 't4', type: 'expense', date: '2026-12-11', amount: 5, category: 'gone' },
      { ...base, id: 't5', type: 'transfer', date: '2026-12-02', amount: 100, toAccountId: 'acc-trcash' },
      { ...base, id: 't6', type: 'buy', date: '2026-12-05', amount: 150, fee: 1, accountId: 'acc-trdepot', cashAccountId: 'acc-trcash', positionId: 'pos-vwce', payer: 'self' },
      { ...base, id: 't7', type: 'buy', date: '2026-12-05', amount: 25, accountId: 'acc-deka', positionId: 'pos-deka', payer: 'parents' },
    )
    const t = expenseTable(db, ['2026-11', '2026-12'])
    expect(t.cells['cat-food']['2026-12']).toBe(62.5)
    expect(t.items['cat-food']['2026-12'].map((x) => x.id)).toEqual(['t2', 't1'])
    expect(t.cells['cat-other']['2026-12']).toBe(5)
    expect(t.rowTotal('cat-car')).toBe(60)
    expect(t.monthExpenses('2026-12')).toBe(67.5)
    expect(t.cells['row-save']['2026-12']).toBe(100)
    expect(t.cells['row-invest']['2026-12']).toBe(151)
    expect(t.monthSaved('2026-12')).toBe(251)
    expect(t.plan['cat-food']).toBeGreaterThan(0)
  })
})
