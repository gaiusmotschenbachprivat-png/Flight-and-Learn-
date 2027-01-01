// Initial configuration taken from the owner's brief: accounts, incomes, fixed costs, budgets, savings
// plan phases, goals and assumptions. Starting balances are confirmed in the setup wizard.
import type { Category, ISODate, WealthDB } from './schema'
import { DB_VERSION } from './schema'

export const IDS = {
  giro: 'acc-giro',
  trCash: 'acc-trcash',
  trDepot: 'acc-trdepot',
  deka: 'acc-deka',
  vwce: 'pos-vwce',
  dekaFund: 'pos-deka',
  minijob: 'inc-minijob',
} as const

const CATEGORY_LIST: [string, string, 'income' | 'expense', string][] = [
  ['cat-bafoeg', 'BAföG', 'income', '#c8b38a'],
  ['cat-kindergeld', 'Kindergeld', 'income', '#a99ac8'],
  ['cat-eltern', 'Unterstützung Eltern', 'income', '#8fb8a8'],
  ['cat-job', 'Gehalt / Minijob', 'income', '#9cb4d8'],
  ['cat-income-other', 'Sonstige Einnahmen', 'income', '#8a93a6'],
  ['cat-rent', 'Miete & Wohnen', 'expense', '#c9a96e'],
  ['cat-subs', 'Abos & Software', 'expense', '#8c9fd1'],
  ['cat-food', 'Lebensmittel', 'expense', '#7fb49a'],
  ['cat-car', 'Auto & Tanken', 'expense', '#d09a73'],
  ['cat-leisure', 'Freizeit & Ausgehen', 'expense', '#b98ab3'],
  ['cat-health', 'Gesundheit', 'expense', '#6fb2b8'],
  ['cat-clothes', 'Kleidung', 'expense', '#c78f8f'],
  ['cat-insurance', 'Versicherungen', 'expense', '#9aa5b5'],
  ['cat-education', 'Studium & Bildung', 'expense', '#a7b86f'],
  ['cat-travel', 'Reisen', 'expense', '#7fa0c9'],
  ['cat-fees', 'Gebühren', 'expense', '#8f8f8f'],
  ['cat-other', 'Sonstiges', 'expense', '#9b9488'],
]

export const DEFAULT_CATEGORIES: Category[] = CATEGORY_LIST.map(([id, name, kind, color]) => ({ id, name, kind, color }))

export interface SetupInput {
  displayName?: string
  date: ISODate
  giro: number
  trCash: number
  trDepot: number
  deka: number
  currentAge: number
}

export function emptyDB(now = new Date().toISOString()): WealthDB {
  return {
    version: DB_VERSION,
    createdAt: now,
    updatedAt: now,
    accounts: [],
    anchors: [],
    positions: [],
    valuations: [],
    transactions: [],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    incomes: [],
    fixedCosts: [],
    budgets: [],
    rules: [],
    plan: {
      sourceAccountId: '',
      phases: [],
      bufferRule: { enabled: false, accountId: '', min: 500, amount: 100, fromAccountId: '' },
      prestart: { enabled: false, amount: 100, accountId: '', date: '2026-12-31', booked: false },
      surplusAccountId: '',
    },
    scenarios: [],
    goals: [],
    reserves: [],
    fi: { monthlyExpenses: 2000, otherIncomeMonthly: 0, withdrawalRate: 0.035, currentAge: 21, targetAge: 50, inflation: 0.02, expectedReturn: 0.05, withdrawalTax: 0.12 },
    reviews: [],
    settings: {
      autoLockMinutes: 5,
      defaultReturn: 0.05,
      inflation: 0.02,
      capitalGainsTax: 0.26375,
      sparerPauschbetrag: 1000,
      exemptionOrders: [],
      basiszins: { '2023': 0.0255, '2024': 0.0229, '2025': 0.0253, '2026': 0.032 },
      backupReminderDays: 30,
      hideAmounts: false,
    },
    importProfiles: [],
  }
}

/** Pre-configured system matching the owner's current situation. */
export function initialDB(input: SetupInput): WealthDB {
  const now = new Date().toISOString()
  const db = emptyDB(now)
  const d = input.date
  db.settings.displayName = input.displayName?.trim() || undefined
  db.fi.currentAge = input.currentAge

  db.accounts = [
    { id: IDS.giro, name: 'Girokonto', institution: 'Sparkasse', kind: 'checking', purpose: 'Regelmäßige Einnahmen und Ausgaben, operativer Puffer', minBalance: 500, dataSource: 'csv', order: 0, createdAt: now },
    { id: IDS.trCash, name: 'Cash', institution: 'Trade Republic', kind: 'cash', purpose: 'Notgroschen und liquide Rücklagen (verzinst)', targetBalance: 2000, interestRate: 0.02, dataSource: 'csv', order: 1, createdAt: now },
    { id: IDS.trDepot, name: 'ETF-Depot', institution: 'Trade Republic', kind: 'etf', purpose: 'Langfristiger Vermögensaufbau', dataSource: 'csv', order: 2, createdAt: now },
    { id: IDS.deka, name: 'Deka-Depot', institution: 'Deka', kind: 'fund', purpose: 'Bestehendes Depot, Sparrate von den Eltern', dataSource: 'manual', order: 3, createdAt: now },
  ]
  db.anchors = [
    { id: 'anc-giro-0', accountId: IDS.giro, date: d, value: input.giro, source: 'setup' },
    { id: 'anc-trcash-0', accountId: IDS.trCash, date: d, value: input.trCash, source: 'setup' },
  ]
  db.positions = [
    { id: IDS.vwce, accountId: IDS.trDepot, name: 'Vanguard FTSE All-World UCITS ETF (Acc)', isin: 'IE00BK5BQT80', wkn: 'A2PKXG', assetType: 'etf', ter: 0.0019, partialExemption: 0.3, fundingAccountId: IDS.trCash, planPayer: 'self', openingCost: input.trDepot, createdAt: now },
    { id: IDS.dekaFund, accountId: IDS.deka, name: 'Deka-Fonds', assetType: 'fund', partialExemption: 0.3, monthlyPlan: 25, planPayer: 'parents', openingCost: input.deka, createdAt: now },
  ]
  db.valuations = [
    { id: 'val-vwce-0', positionId: IDS.vwce, date: d, value: input.trDepot, source: 'setup' },
    { id: 'val-deka-0', positionId: IDS.dekaFund, date: d, value: input.deka, source: 'setup' },
  ]

  db.rules = [
    { id: 'rule-spotify', match: 'spotify', categoryId: 'cat-subs', type: 'expense' },
    { id: 'rule-openai', match: 'openai', categoryId: 'cat-subs', type: 'expense' },
    { id: 'rule-chatgpt', match: 'chatgpt', categoryId: 'cat-subs', type: 'expense' },
    { id: 'rule-anthropic', match: 'anthropic', categoryId: 'cat-subs', type: 'expense' },
    { id: 'rule-claude', match: 'claude.ai', categoryId: 'cat-subs', type: 'expense' },
    { id: 'rule-miete', match: 'miete', categoryId: 'cat-rent', type: 'expense' },
    { id: 'rule-bafoeg', match: 'bafög', categoryId: 'cat-bafoeg', type: 'income' },
    { id: 'rule-bafoeg2', match: 'bafoeg', categoryId: 'cat-bafoeg', type: 'income' },
    { id: 'rule-kindergeld', match: 'kindergeld', categoryId: 'cat-kindergeld', type: 'income' },
    { id: 'rule-familienkasse', match: 'familienkasse', categoryId: 'cat-kindergeld', type: 'income' },
    { id: 'rule-tanken', match: 'tankstelle', categoryId: 'cat-car', type: 'expense' },
    { id: 'rule-aral', match: 'aral', categoryId: 'cat-car', type: 'expense' },
    { id: 'rule-shell', match: 'shell', categoryId: 'cat-car', type: 'expense' },
    { id: 'rule-rewe', match: 'rewe', categoryId: 'cat-food', type: 'expense' },
    { id: 'rule-edeka', match: 'edeka', categoryId: 'cat-food', type: 'expense' },
    { id: 'rule-aldi', match: 'aldi', categoryId: 'cat-food', type: 'expense' },
    { id: 'rule-lidl', match: 'lidl', categoryId: 'cat-food', type: 'expense' },
    { id: 'rule-kaufland', match: 'kaufland', categoryId: 'cat-food', type: 'expense' },
    { id: 'rule-netto', match: 'netto', categoryId: 'cat-food', type: 'expense' },
    { id: 'rule-penny', match: 'penny', categoryId: 'cat-food', type: 'expense' },
  ]

  const start = '2027-01-01'
  const cond = (min: number) => ({ kind: 'balance' as const, accountId: IDS.trCash, min })
  db.plan = {
    sourceAccountId: IDS.giro,
    surplusAccountId: IDS.trCash,
    bufferRule: { enabled: true, accountId: IDS.giro, min: 500, amount: 100, fromAccountId: IDS.trCash },
    prestart: { enabled: false, amount: 100, accountId: IDS.trCash, date: '2026-12-31', booked: false },
    phases: [
      {
        id: 'phase-0',
        name: 'Phase 0 – Vorbereitung',
        description: 'Bis zum Start am 01.01.2027: Ausgangsbestände aufbauen, optional 100 € vorab einzahlen.',
        order: 0,
        enabled: true,
        conditions: [],
        allocations: [],
      },
      {
        id: 'phase-1',
        name: 'Phase 1 – Notgroschen aufbauen',
        description: 'Cashkonto bis 2.000 € auffüllen, parallel kleiner ETF-Sparplan.',
        order: 1,
        enabled: true,
        conditions: [{ kind: 'date', date: start }],
        allocations: [
          { id: 'al-1-cash', label: 'Trade Republic Cash', target: { kind: 'account', accountId: IDS.trCash }, amount: 250 },
          { id: 'al-1-etf', label: 'FTSE All-World ETF', target: { kind: 'position', positionId: IDS.vwce }, amount: 100 },
        ],
      },
      {
        id: 'phase-2',
        name: 'Phase 2 – Vermögensaufbau',
        description: 'Notgroschen von 2.000 € erreicht: Schwerpunkt auf den ETF.',
        order: 2,
        enabled: true,
        conditions: [{ kind: 'date', date: start }, cond(2000)],
        allocations: [
          { id: 'al-2-etf', label: 'FTSE All-World ETF', target: { kind: 'position', positionId: IDS.vwce }, amount: 250 },
          { id: 'al-2-cash', label: 'Trade Republic Cash', target: { kind: 'account', accountId: IDS.trCash }, amount: 100 },
        ],
      },
      {
        id: 'phase-3',
        name: 'Phase 3 – Mit Minijob',
        description: 'Gilt erst, wenn der Minijob als aktiv markiert ist: +500 € ETF, +80 € Cash.',
        order: 3,
        enabled: true,
        conditions: [{ kind: 'date', date: start }, { kind: 'incomeActive', incomeId: IDS.minijob }],
        allocations: [
          { id: 'al-3-etf', label: 'FTSE All-World ETF', target: { kind: 'position', positionId: IDS.vwce }, amount: 750 },
          { id: 'al-3-cash', label: 'Trade Republic Cash', target: { kind: 'account', accountId: IDS.trCash }, amount: 180 },
        ],
      },
    ],
  }

  db.scenarios = [
    {
      id: 'sc-main',
      name: 'Mein Zukunftsplan',
      annualReturn: 0.07,
      cashInterest: 0.02,
      minijobFrom: '2027-07-01',
      segments: [
        { id: 'seg-1', fromYear: 1, toYear: 5, mode: 'plan', monthlyInvest: 0, monthlyCash: 0 },
        { id: 'seg-2', fromYear: 6, toYear: 8, mode: 'fixed', monthlyInvest: 4000, monthlyCash: 0 },
        { id: 'seg-3', fromYear: 9, toYear: 10, mode: 'fixed', monthlyInvest: 1000, monthlyCash: 0 },
      ],
    },
  ]

  const invested = [IDS.trDepot, IDS.deka]
  const goal = (id: string, name: string, target: number, metric: WealthDB['goals'][number]['metric'], accountIds: string[], order: number) => ({ id, name, target, metric, accountIds, order })
  db.goals = [
    goal('goal-buffer', 'Sparkassen-Puffer', 500, 'account', [IDS.giro], 0),
    goal('goal-emergency', 'Notgroschen', 2000, 'account', [IDS.trCash], 1),
    goal('goal-emergency-long', 'Langfristiger Notgroschen', 3000, 'account', [IDS.trCash], 2),
    goal('goal-depot-10k', 'Erstes großes Depotziel', 10_000, 'invested', invested, 3),
    goal('goal-depot-50k', 'Zweites Depotziel', 50_000, 'invested', invested, 4),
    goal('goal-depot-100k', 'Drittes Depotziel', 100_000, 'invested', invested, 5),
    goal('goal-depot-300k', 'Langfristiges Depotziel', 300_000, 'invested', invested, 6),
    goal('goal-nw-500k', 'Weiteres Vermögensziel', 500_000, 'networth', [], 7),
    goal('goal-nw-1m', 'Langfristiges Vermögensziel', 1_000_000, 'networth', [], 8),
  ]
  db.reserves = [
    { id: 'res-emergency', name: 'Notfälle', kind: 'emergency', accountId: IDS.trCash, target: 2000, allocated: Math.min(input.trCash, 2000) },
    { id: 'res-car', name: 'Auto', kind: 'car', accountId: IDS.trCash, target: 500, allocated: 0 },
    { id: 'res-travel', name: 'Urlaub', kind: 'travel', accountId: IDS.trCash, target: 500, allocated: 0 },
    { id: 'res-purchase', name: 'Größere Anschaffungen', kind: 'purchase', accountId: IDS.trCash, target: 500, allocated: 0 },
    { id: 'res-other', name: 'Sonstige Ausgaben', kind: 'other', accountId: IDS.trCash, target: 300, allocated: 0 },
  ]
  db.settings.exemptionOrders = [
    { institution: 'Trade Republic', amount: 800 },
    { institution: 'Deka', amount: 100 },
    { institution: 'Sparkasse', amount: 100 },
  ]
  return db
}

/** IDs of the incomes, fixed costs and budgets that earlier versions pre-filled. */
export const SEED_IDS = ['inc-bafoeg', 'inc-kindergeld', 'inc-eltern', 'inc-minijob', 'fix-rent', 'fix-spotify', 'fix-chatgpt', 'fix-claude', 'bud-food', 'bud-car', 'bud-other']

/**
 * The monthly plan from the owner's original brief. New setups start empty (only what the user enters
 * counts); this is used by the tests as a realistic example.
 */
export function withExamplePlan(db: WealthDB, d: ISODate): WealthDB {
  db.incomes = [
    { id: 'inc-bafoeg', name: 'BAföG', amount: 855, categoryId: 'cat-bafoeg', accountId: IDS.giro, active: true },
    { id: 'inc-kindergeld', name: 'Kindergeld', amount: 250, categoryId: 'cat-kindergeld', accountId: IDS.giro, active: true },
    { id: 'inc-eltern', name: 'Unterstützung Eltern', amount: 200, categoryId: 'cat-eltern', accountId: IDS.giro, active: true },
    { id: IDS.minijob, name: 'Minijob', amount: 580, categoryId: 'cat-job', accountId: IDS.giro, active: false, note: 'Beginnt voraussichtlich in einigen Monaten – erst nach Aktivierung berücksichtigt.' },
  ]
  db.fixedCosts = [
    { id: 'fix-rent', name: 'Miete', amount: 570, categoryId: 'cat-rent', accountId: IDS.giro, active: true, autoBook: true, dayOfMonth: 1, bookedThrough: d.slice(0, 7) },
    { id: 'fix-spotify', name: 'Spotify', amount: 6.99, categoryId: 'cat-subs', accountId: IDS.giro, active: true, autoBook: true, dayOfMonth: 1, bookedThrough: d.slice(0, 7) },
    { id: 'fix-chatgpt', name: 'ChatGPT', amount: 7.99, categoryId: 'cat-subs', accountId: IDS.giro, active: true, autoBook: true, dayOfMonth: 1, bookedThrough: d.slice(0, 7) },
    { id: 'fix-claude', name: 'Claude', amount: 23, categoryId: 'cat-subs', accountId: IDS.giro, active: true, autoBook: true, dayOfMonth: 1, bookedThrough: d.slice(0, 7) },
  ]
  db.budgets = [
    { id: 'bud-food', categoryId: 'cat-food', amount: 150 },
    { id: 'bud-car', categoryId: 'cat-car', amount: 100 },
    { id: 'bud-other', categoryId: 'cat-other', amount: 100 },
  ]
  return db
}
