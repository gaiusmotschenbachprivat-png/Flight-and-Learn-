// Financial independence (simplified model, no guarantee of sustainability).
import type { FISettings } from '../db/schema'

export interface FIRow {
  rate: number
  /** required portfolio in today's money */
  capitalToday: number
  /** required portfolio in nominal money at the target age */
  capitalNominal: number
  grossWithdrawalToday: number
  taxesToday: number
}

export interface FIResult {
  years: number
  /** annual net spending need from the portfolio, today's money */
  netNeedToday: number
  netNeedNominal: number
  grossNeedToday: number
  taxesToday: number
  inflationFactor: number
  rows: FIRow[]
  selected: FIRow
}

export const FI_RATES = [0.025, 0.03, 0.035, 0.04]

export function fiNeeds(fi: FISettings): FIResult {
  const years = Math.max(0, fi.targetAge - fi.currentAge)
  const inflationFactor = Math.pow(1 + fi.inflation, years)
  const netNeedToday = Math.max(0, (fi.monthlyExpenses - fi.otherIncomeMonthly) * 12)
  const grossNeedToday = fi.withdrawalTax < 1 ? netNeedToday / (1 - fi.withdrawalTax) : netNeedToday
  const taxesToday = grossNeedToday - netNeedToday
  const row = (rate: number): FIRow => ({
    rate,
    capitalToday: rate > 0 ? grossNeedToday / rate : Infinity,
    capitalNominal: rate > 0 ? (grossNeedToday * inflationFactor) / rate : Infinity,
    grossWithdrawalToday: grossNeedToday,
    taxesToday,
  })
  const rates = [...new Set([...FI_RATES, fi.withdrawalRate])].sort((a, b) => a - b)
  return {
    years,
    netNeedToday,
    netNeedNominal: netNeedToday * inflationFactor,
    grossNeedToday,
    taxesToday,
    inflationFactor,
    rows: rates.map(row),
    selected: row(fi.withdrawalRate),
  }
}
