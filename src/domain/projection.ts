// Compound interest / wealth simulator.
//
// Model (shown in the app):
// - monthly contributions at the START of each month, monthly compounding
// - monthly rate r_m = (1 + r_net)^(1/12) − 1, so that 12 months give exactly the annual rate
// - net return after costs: r_net = (1 + r) · (1 − TER) − 1
// - real values: nominal / (1 + inflation)^(t / 12)
// - optional tax on gains at the end (Abgeltungsteuer on gains after Teilfreistellung and allowance);
//   Vorabpauschale during the accumulation phase is ignored (simplification)
import type { Scenario, WealthDB } from '../db/schema'
import { simulate } from './savingsPlan'

export interface ContributionPhase {
  fromYear: number
  toYear: number
  monthly: number
}

export interface CompoundInput {
  start: number
  monthly: number
  /** extra contribution once per year (at the start of each year) */
  yearly: number
  years: number
  annualReturn: number
  ter: number
  inflation: number
  /** optional phases override `monthly` for the given years (1-based, inclusive) */
  phases?: ContributionPhase[]
  tax?: { rate: number; partialExemption: number; allowance: number } | null
}

export interface CompoundRow {
  year: number
  deposits: number
  value: number
  gains: number
  real: number
  /** value after tax if everything were sold at the end of this year */
  afterTax: number
  depositsThisYear: number
}

export interface CompoundResult {
  rows: CompoundRow[]
  final: CompoundRow
  /** effective net return p.a. after costs */
  netReturn: number
  realReturn: number
}

export function monthlyFromAnnual(r: number) {
  return Math.pow(1 + r, 1 / 12) - 1
}

export function taxOnGains(gains: number, tax: CompoundInput['tax']): number {
  if (!tax || gains <= 0) return 0
  const taxable = Math.max(0, gains * (1 - tax.partialExemption) - tax.allowance)
  return taxable * tax.rate
}

export function compound(input: CompoundInput): CompoundResult {
  const netReturn = (1 + input.annualReturn) * (1 - input.ter) - 1
  const rm = monthlyFromAnnual(netReturn)
  let value = input.start
  let deposits = input.start
  const rows: CompoundRow[] = [{ year: 0, deposits, value, gains: 0, real: value, afterTax: value, depositsThisYear: input.start }]
  for (let y = 1; y <= input.years; y++) {
    let dy = 0
    const phase = input.phases?.find((p) => y >= p.fromYear && y <= p.toYear)
    const monthly = phase ? phase.monthly : input.monthly
    if (input.yearly) {
      value += input.yearly
      deposits += input.yearly
      dy += input.yearly
    }
    for (let m = 0; m < 12; m++) {
      value += monthly
      deposits += monthly
      dy += monthly
      value *= 1 + rm
    }
    const gains = value - deposits
    rows.push({
      year: y,
      deposits,
      value,
      gains,
      real: value / Math.pow(1 + input.inflation, y),
      afterTax: value - taxOnGains(gains, input.tax ?? null),
      depositsThisYear: dy,
    })
  }
  return { rows, final: rows[rows.length - 1], netReturn, realReturn: (1 + netReturn) / (1 + input.inflation) - 1 }
}

/** Future value of `start` + `pmt` per month (annuity due) after n months at monthly rate rm. */
export function futureValue(start: number, pmt: number, n: number, rm: number): number {
  if (rm === 0) return start + pmt * n
  const g = Math.pow(1 + rm, n)
  return start * g + pmt * ((g - 1) / rm) * (1 + rm)
}

/** Monthly payment needed to grow `start` to `target` in n months (annuity due). */
export function requiredMonthly(start: number, target: number, n: number, rm: number): number {
  if (n <= 0) return Math.max(0, target - start)
  if (rm === 0) return Math.max(0, (target - start) / n)
  const g = Math.pow(1 + rm, n)
  const pmt = (target - start * g) / (((g - 1) / rm) * (1 + rm))
  return Math.max(0, pmt)
}

/** Months until `start` + `pmt` monthly reaches `target` (null if never within 100 years). */
export function monthsToTarget(start: number, pmt: number, target: number, rm: number): number | null {
  if (start >= target) return 0
  let v = start
  for (let m = 1; m <= 1200; m++) {
    v = (v + pmt) * (1 + rm)
    if (v >= target) return m
  }
  return null
}

// ---- long-term scenario (Phase 4) ------------------------------------------------------------
export interface ScenarioYear {
  year: number
  date: string
  invested: number
  liquid: number
  net: number
  contributedInvest: number
  investPerMonth: number
}

/**
 * Runs a scenario: 'plan' segments follow the savings-plan phases month by month (from real
 * balances), 'fixed' segments add the given monthly amounts. Year 1 starts today.
 */
export function runScenario(db: WealthDB, sc: Scenario, start?: string): ScenarioYear[] {
  const years = Math.max(1, ...sc.segments.map((s) => s.toYear))
  const segFor = (monthIndex: number) => {
    const year = Math.ceil(monthIndex / 12)
    return sc.segments.find((s) => year >= s.fromYear && year <= s.toYear)
  }
  const sim = simulate(
    db,
    years * 12,
    {
      annualReturn: sc.annualReturn,
      cashInterest: sc.cashInterest,
      minijobFrom: sc.minijobFrom,
      override: (m) => {
        const s = segFor(m)
        if (!s) return { invest: 0, cash: 0 }
        return s.mode === 'fixed' ? { invest: s.monthlyInvest, cash: s.monthlyCash } : null
      },
    },
    start,
  )
  const out: ScenarioYear[] = []
  let prevInvest = 0
  for (let y = 1; y <= years; y++) {
    const m = sim[y * 12 - 1]
    out.push({
      year: y,
      date: m.date,
      invested: m.invested,
      liquid: m.liquid,
      net: m.net,
      contributedInvest: m.contributedInvest,
      investPerMonth: (m.contributedInvest - prevInvest) / 12,
    })
    prevInvest = m.contributedInvest
  }
  return out
}
