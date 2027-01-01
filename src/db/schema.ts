// WEALTH data model. Everything the user owns lives in one document (`WealthDB`) that is encrypted
// as a whole and stored in IndexedDB. Amounts are euros (number, 2 decimals), dates are ISO days.

export type ID = string
/** Calendar day, `YYYY-MM-DD` (local). */
export type ISODate = string

export const DB_VERSION = 1

// ---- accounts -------------------------------------------------------------------------------
/**
 * checking  = Girokonto (operativer Puffer)
 * cash      = Tagesgeld / Cash-Konto (Notgroschen, liquide Rücklagen)
 * etf       = Wertpapierdepot für den eigenen ETF-Vermögensaufbau
 * fund      = Fonds-Depot (z. B. Deka), separat geführt
 * other     = sonstige Vermögenswerte
 * liability = Verbindlichkeiten (Saldo = offener Betrag, positiv erfasst)
 */
export type AccountKind = 'checking' | 'cash' | 'etf' | 'fund' | 'other' | 'liability'

export interface Account {
  id: ID
  name: string
  institution: string
  kind: AccountKind
  iban?: string
  purpose?: string
  /** operating minimum (e.g. 500 € on the Girokonto) */
  minBalance?: number
  /** target balance (e.g. 2.000 € emergency fund) */
  targetBalance?: number
  /** nominal interest p.a. as fraction, used for cash projections */
  interestRate?: number
  /** how data reaches the app */
  dataSource: 'manual' | 'csv'
  /** last successful import / manual sync */
  lastSyncAt?: string
  lastSyncError?: string
  order: number
  archived?: boolean
  createdAt: string
}

/**
 * A confirmed balance of a non-depot account at the end of `date` (includes all transactions dated
 * on or before `date`). Later transactions are added on top. This keeps balances correct no matter
 * whether the user enters every transaction or only updates the balance from time to time.
 */
export interface BalanceAnchor {
  id: ID
  accountId: ID
  date: ISODate
  value: number
  source: 'setup' | 'manual' | 'review' | 'import'
  note?: string
}

// ---- investments ----------------------------------------------------------------------------
export interface Position {
  id: ID
  accountId: ID
  name: string
  isin?: string
  wkn?: string
  assetType: 'etf' | 'fund' | 'stock' | 'other'
  /** total expense ratio p.a. as fraction */
  ter?: number
  /** Teilfreistellung (0.3 equity funds) */
  partialExemption?: number
  /** default cash account savings-plan purchases are paid from (e.g. Trade Republic Cash) */
  fundingAccountId?: ID
  /** monthly savings plan amount (informational, plan phases decide the real allocation) */
  monthlyPlan?: number
  /** who pays the monthly plan */
  planPayer?: Payer
  /** holdings that existed before tracking started (no trade history) */
  openingShares?: number
  /** cost basis of those holdings; defaults to the first valuation */
  openingCost?: number
  archived?: boolean
  createdAt: string
}

export type Payer = 'self' | 'parents' | 'other'

/** Market value of a position at the end of `date`. `price` is stored when known. */
export interface Valuation {
  id: ID
  positionId: ID
  date: ISODate
  value: number
  price?: number
  source: 'setup' | 'manual' | 'review' | 'import'
}

// ---- transactions ---------------------------------------------------------------------------
/**
 * income    external money in (counts as income)
 * expense   external money out (counts as spending)
 * transfer  between own accounts (never income/expense)
 * buy/sell  investment trade on a depot; cash side is `cashAccountId` (optional for external payers)
 * interest  interest credited (Zinsen)
 * dividend  distributions
 * fee/tax   costs, capital gains tax
 */
export type TxType = 'income' | 'expense' | 'transfer' | 'buy' | 'sell' | 'interest' | 'dividend' | 'fee' | 'tax'

export interface Transaction {
  id: ID
  date: ISODate
  type: TxType
  /** always positive; direction follows from `type` */
  amount: number
  accountId: ID
  /** transfer target */
  toAccountId?: ID
  /** buy/sell: cash account that pays / receives */
  cashAccountId?: ID
  positionId?: ID
  shares?: number
  /** price per share */
  price?: number
  /** fees paid on top of `amount` (buy) or deducted (sell) */
  fee?: number
  payer?: Payer
  category?: string
  counterparty?: string
  note?: string
  /** auto-suggested category that the user has not confirmed yet */
  suggested?: boolean
  importHash?: string
  importSource?: string
  /** booking created from the savings plan: `YYYY-MM:phaseId` */
  planKey?: string
  /** booking created automatically from a monthly fixed cost (FixedCost id) */
  recurringId?: ID
  createdAt: string
}

// ---- budget & plan --------------------------------------------------------------------------
export interface Category {
  id: ID
  name: string
  kind: 'income' | 'expense'
  color: string
}

export interface IncomeSource {
  id: ID
  name: string
  amount: number
  categoryId: ID
  accountId: ID
  /** only active incomes count in the monthly plan */
  active: boolean
  /** planned start (informational until activated) */
  expectedStart?: ISODate
  activatedAt?: ISODate
  note?: string
  /** rhythm in months: 1 = monthly, 3 = quarterly, 6, 12 = yearly, 0 = once */
  every?: number
  /** first month (YYYY-MM) – anchor for the rhythm; the only month for one-off entries */
  startMonth?: string
  /** book a transaction automatically when due */
  autoBook?: boolean
  /** day of month (1–31, clamped to the month's length) */
  dayOfMonth?: number
  /** last month (YYYY-MM) already handled automatically – later months are booked when due */
  bookedThrough?: string
}

export interface FixedCost {
  id: ID
  name: string
  amount: number
  categoryId: ID
  accountId: ID
  active: boolean
  note?: string
  /** rhythm in months: 1 = monthly, 3 = quarterly, 6, 12 = yearly, 0 = once */
  every?: number
  /** first month (YYYY-MM) – anchor for the rhythm; the only month for one-off entries */
  startMonth?: string
  /** book a transaction automatically when due */
  autoBook?: boolean
  /** day of month (1–31, clamped to the month's length) */
  dayOfMonth?: number
  /** last month (YYYY-MM) already handled automatically – later months are booked when due */
  bookedThrough?: string
}

export interface Budget {
  id: ID
  categoryId: ID
  amount: number
}

export interface CategoryRule {
  id: ID
  /** lower-case text that must occur in counterparty or purpose */
  match: string
  categoryId: ID
  type?: 'income' | 'expense'
}

// ---- savings plan ---------------------------------------------------------------------------
export type PhaseCondition =
  | { kind: 'date'; date: ISODate }
  | { kind: 'balance'; accountId: ID; min: number }
  | { kind: 'incomeActive'; incomeId: ID }

export type AllocationTarget = { kind: 'account'; accountId: ID } | { kind: 'position'; positionId: ID }

export interface Allocation {
  id: ID
  label: string
  target: AllocationTarget
  amount: number
}

export interface PlanPhase {
  id: ID
  name: string
  description?: string
  order: number
  enabled: boolean
  /** all conditions must hold; the last enabled phase (by order) whose conditions hold is active */
  conditions: PhaseCondition[]
  allocations: Allocation[]
}

export interface SavingsPlan {
  /** account where income arrives and transfers start from (Girokonto) */
  sourceAccountId: ID
  phases: PlanPhase[]
  /** keep part of the cash allocation on the Girokonto while it is below its minimum */
  bufferRule: { enabled: boolean; accountId: ID; min: number; amount: number; fromAccountId: ID }
  /** optional one-off deposit before the plan starts */
  prestart: { enabled: boolean; amount: number; accountId: ID; date: ISODate; booked: boolean }
  /** where unplanned monthly surplus should stay */
  surplusAccountId: ID
}

// ---- long-term scenarios & projections ------------------------------------------------------
export interface ScenarioSegment {
  id: ID
  fromYear: number
  toYear: number
  /** 'plan' = follow the configured savings-plan phases (simulated month by month) */
  mode: 'plan' | 'fixed'
  monthlyInvest: number
  monthlyCash: number
}

export interface Scenario {
  id: ID
  name: string
  segments: ScenarioSegment[]
  /** expected nominal return p.a. of invested assets */
  annualReturn: number
  /** interest p.a. on cash */
  cashInterest: number
  /** assumed Minijob start for 'plan' segments (scenario only, does not activate the income) */
  minijobFrom?: ISODate
}

// ---- goals, reserves, FI ---------------------------------------------------------------------
export type GoalMetric = 'account' | 'accounts' | 'liquid' | 'invested' | 'networth'

export interface Goal {
  id: ID
  name: string
  target: number
  metric: GoalMetric
  accountIds: ID[]
  targetDate?: ISODate
  order: number
  note?: string
  archived?: boolean
}

export interface Reserve {
  id: ID
  name: string
  kind: 'emergency' | 'car' | 'travel' | 'purchase' | 'other'
  accountId: ID
  target: number
  allocated: number
  note?: string
}

export interface FISettings {
  monthlyExpenses: number
  otherIncomeMonthly: number
  withdrawalRate: number
  currentAge: number
  targetAge: number
  inflation: number
  expectedReturn: number
  /** effective tax on withdrawals (simplified) */
  withdrawalTax: number
}

// ---- weekly review --------------------------------------------------------------------------
export interface WeeklyReview {
  id: ID
  date: ISODate
  completedAt: string
  balances: Record<ID, number>
  netWorth: number
  liquid: number
  invested: number
  prevNetWorth?: number
  weekIncome: number
  weekExpenses: number
  investDeposits: number
  goals: { goalId: ID; name: string; current: number; target: number }[]
  summary: string[]
  findings: string[]
  note?: string
}

// ---- settings -------------------------------------------------------------------------------
export interface Settings {
  displayName?: string
  autoLockMinutes: number
  /** assumptions used across projections */
  defaultReturn: number
  inflation: number
  /** Abgeltungsteuer incl. Soli (and church tax if set) */
  capitalGainsTax: number
  sparerPauschbetrag: number
  /** Freistellungsaufträge per institution */
  exemptionOrders: { institution: string; amount: number }[]
  /** Basiszins per year for the Vorabpauschale */
  basiszins: Record<string, number>
  backupReminderDays: number
  lastBackupAt?: string
  /** backup reminder hidden until this date */
  backupSnoozeUntil?: string
  hideAmounts: boolean
  /** the user decided about the entries WEALTH pre-filled (BAföG, Miete …) */
  seedReviewed?: boolean
}

export interface ImportProfile {
  id: ID
  name: string
  accountId: ID
  preset: string
  delimiter: string
  mapping: Record<string, string>
}

export interface WealthDB {
  version: number
  createdAt: string
  updatedAt: string
  accounts: Account[]
  anchors: BalanceAnchor[]
  positions: Position[]
  valuations: Valuation[]
  transactions: Transaction[]
  categories: Category[]
  incomes: IncomeSource[]
  fixedCosts: FixedCost[]
  budgets: Budget[]
  rules: CategoryRule[]
  plan: SavingsPlan
  scenarios: Scenario[]
  goals: Goal[]
  reserves: Reserve[]
  fi: FISettings
  reviews: WeeklyReview[]
  settings: Settings
  importProfiles: ImportProfile[]
}
