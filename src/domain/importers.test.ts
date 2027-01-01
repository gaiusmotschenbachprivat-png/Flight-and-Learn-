import { describe, expect, it } from 'vitest'
import { IDS, initialDB, withExamplePlan } from '../db/defaults'
import { decodeBytes, detectDelimiter, findHeader, parseCSV, toCSV } from '../lib/csv'
import { applyImport, autoMapping, buildCandidates, guessPreset } from './importers'
import { totalsAt } from './wealth'
import { bookRecurring, bookingDate, dueInMonth, dueRecurring, initialBookedThrough, monthlyEquivalent, rhythmLabel } from './recurring'
import { round2 } from '../lib/format'
import { expenseTable, monthlyPlan, setBudget } from './budget'

const db0 = () => withExamplePlan(initialDB({ date: '2026-12-01', giro: 550, trCash: 1150, trDepot: 0, deka: 350, currentAge: 21 }), '2026-12-01')

const SPK = `"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Mandatsreferenz";"Kundenreferenz (End-to-End)";"Sammlerreferenz";"Lastschrift Ursprungsbetrag";"Auslagenersatz Ruecklastschrift";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"
"DE00";"03.12.26";"03.12.26";"FOLGELASTSCHRIFT";"Spotify P123";"";"";"";"";"";"";"Spotify AB";"SE00";"X";"-6,99";"EUR";"Umsatz gebucht"
"DE00";"04.12.26";"04.12.26";"KARTENZAHLUNG";"REWE SAGT DANKE";"";"";"";"";"";"";"REWE Markt GmbH";"DE11";"X";"-23,45";"EUR";"Umsatz gebucht"
"DE00";"04.12.26";"04.12.26";"KARTENZAHLUNG";"REWE SAGT DANKE";"";"";"";"";"";"";"REWE Markt GmbH";"DE11";"X";"-23,45";"EUR";"Umsatz gebucht"
"DE00";"05.12.26";"05.12.26";"GUTSCHRIFT";"BAfoeG Dezember";"";"";"";"";"";"";"Bundeskasse";"DE22";"X";"855,00";"EUR";"Umsatz gebucht"
"DE00";"06.12.26";"06.12.26";"UEBERWEISUNG";"Sparrate";"";"";"";"";"";"";"Trade Republic Bank GmbH";"DE33";"X";"-250,00";"EUR";"Umsatz gebucht"
"DE00";"07.12.26";"07.12.26";"KARTENZAHLUNG";"ARAL";"";"";"";"";"";"";"ARAL";"DE44";"X";"-40,00";"EUR";"Umsatz vorgemerkt"`

const TR = `datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,transaction_id
2026-12-06T09:00:00Z,2026-12-06,DEFAULT,CASH,DEPOSIT,,,,,,250.00,,,EUR,a1
2026-12-08T08:10:00Z,2026-12-08,DEFAULT,TRADING,BUY,FUND,Vanguard FTSE All-World,IE00BK5BQT80,0.71,140.50,-99.76,-1.00,,EUR,a2
2026-12-31T23:30:00Z,2026-12-31,DEFAULT,CASH,INTEREST_PAYMENT,,,,,,2.10,,-0.55,EUR,a3`

function run(text: string, accountId: string, db = db0()) {
  const rows = parseCSV(text)
  const h = findHeader(rows)
  const header = rows[h]
  const preset = guessPreset(header)
  const c = buildCandidates(db, { accountId, preset, header, rows: rows.slice(h + 1), mapping: autoMapping(header, preset) })
  return { preset, c, db }
}

describe('csv', () => {
  it('detects delimiters and quotes', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';')
    expect(detectDelimiter('a,b,"c,d"\n1,2,3')).toBe(',')
    expect(parseCSV('"a ""x""";b\n1;"2\n3"', ';')).toEqual([['a "x"', 'b'], ['1', '2\n3']])
  })
  it('falls back to windows-1252', () => {
    expect(decodeBytes(new Uint8Array([0x42, 0xfc, 0x72, 0x6f]))).toBe('Büro')
    expect(decodeBytes(new TextEncoder().encode('﻿äö'))).toBe('äö')
  })
  it('writes German Excel CSV', () => {
    expect(toCSV([['a;b', 1.5]])).toBe('﻿"a;b";1,5')
  })
})

describe('Sparkasse import', () => {
  it('maps, categorises, detects transfers, skips pending, keeps identical rows', () => {
    const { preset, c } = run(SPK, IDS.giro)
    expect(preset.id).toBe('sparkasse')
    expect(c).toHaveLength(6)
    const [spotify, rewe1, rewe2, bafoeg, tr, aral] = c
    expect(spotify.tx).toMatchObject({ type: 'expense', amount: 6.99, date: '2026-12-03', category: 'cat-subs', suggested: true })
    expect(rewe1.tx.category).toBe('cat-food')
    expect(rewe2.status).toBe('new')
    expect(rewe1.tx.importHash).not.toBe(rewe2.tx.importHash)
    expect(bafoeg.tx).toMatchObject({ type: 'income', amount: 855, category: 'cat-bafoeg' })
    expect(tr.tx).toMatchObject({ type: 'transfer', accountId: IDS.giro, toAccountId: IDS.trCash, amount: 250 })
    expect(aral.status).toBe('skipped')
  })
  it('does not import twice and updates balances', () => {
    const { c, db } = run(SPK, IDS.giro)
    const r = applyImport(db, IDS.giro, c)
    expect(r.added).toBe(5)
    const t = totalsAt(db, '2026-12-31')
    expect(t.byAccount[IDS.giro]).toBeCloseTo(550 - 6.99 - 46.9 + 855 - 250, 2)
    expect(t.byAccount[IDS.trCash]).toBeCloseTo(1400, 2)
    const again = run(SPK, IDS.giro, db).c
    expect(again.filter((x) => x.status === 'duplicate')).toHaveLength(5)
    expect(db.accounts.find((a) => a.id === IDS.giro)!.lastSyncAt).toBeTruthy()
  })
})

describe('Trade Republic import', () => {
  it('splits cash and securities and recognises the transfer from the Sparkasse', () => {
    const db = db0()
    applyImport(db, IDS.giro, run(SPK, IDS.giro, db).c)
    const { preset, c } = run(TR, IDS.trCash, db)
    expect(preset.id).toBe('traderepublic')
    const deposit = c.find((x) => x.tx.type === 'transfer')!
    expect(deposit.status).toBe('duplicate')
    const buy = c.find((x) => x.tx.type === 'buy')!
    expect(buy.tx).toMatchObject({ accountId: IDS.trDepot, positionId: IDS.vwce, cashAccountId: IDS.trCash, amount: 99.76, fee: 1, shares: 0.71 })
    expect(c.find((x) => x.tx.type === 'interest')!.tx.amount).toBe(2.1)
    expect(c.find((x) => x.tx.type === 'tax')!.tx.amount).toBe(0.55)
    applyImport(db, IDS.trCash, c)
    const t = totalsAt(db, '2027-01-01')
    expect(t.byAccount[IDS.trCash]).toBeCloseTo(1150 + 250 - 100.76 + 2.1 - 0.55, 2)
    expect(t.byAccount[IDS.trDepot]).toBeCloseTo(99.76, 2)
  })
})

describe('exports', () => {
  it('builds a valid xlsx with all sheets', async () => {
    const { unzipSync, strFromU8 } = await import('fflate')
    const { workbook, table } = await import('./exports')
    const db = db0()
    applyImport(db, IDS.giro, run(SPK, IDS.giro, db).c)
    const files = unzipSync(new Uint8Array(await workbook(db).arrayBuffer()))
    expect(Object.keys(files)).toContain('xl/worksheets/sheet5.xml')
    expect(strFromU8(files['xl/workbook.xml'])).toContain('Vermögenshistorie')
    expect(table(db, 'transactions').rows).toHaveLength(6)
  })
})

describe('monthly automatic bookings', () => {
  it('books due months once, clamps the day and never recreates deleted bookings', () => {
    const db = db0()
    expect(dueRecurring(db, '2026-12-20')).toHaveLength(0) // setup month counts as booked
    const made = bookRecurring(db, '2027-01-01')
    expect(made.map((t) => t.counterparty).sort()).toEqual(['ChatGPT', 'Claude', 'Miete', 'Spotify'])
    expect(made.find((t) => t.counterparty === 'Miete')).toMatchObject({ type: 'expense', amount: 570, date: '2027-01-01', category: 'cat-rent', accountId: IDS.giro, recurringId: 'fix-rent' })
    expect(bookRecurring(db, '2027-01-15')).toHaveLength(0)
    db.transactions = db.transactions.filter((t) => t.counterparty !== 'Spotify')
    expect(bookRecurring(db, '2027-01-31')).toHaveLength(0)
    // catch-up after a long break + day 31 clamped to February
    const f = db.fixedCosts.find((x) => x.id === 'fix-rent')!
    f.dayOfMonth = 31
    const rent = bookRecurring(db, '2027-03-10').filter((t) => t.recurringId === 'fix-rent')
    expect(rent.map((t) => t.date)).toEqual(['2027-02-28'])
    // paused costs are not booked
    db.fixedCosts.forEach((x) => (x.active = false))
    expect(dueRecurring(db, '2027-06-01')).toHaveLength(0)
  })
  it('starts with this month unless the payment is already recorded', () => {
    const db = db0()
    const f = { id: 'fix-x', categoryId: 'cat-subs', amount: 9.99 }
    expect(initialBookedThrough(db, f, '2027-01-10')).toBe('2026-12')
    db.transactions.push({ id: 'm', type: 'expense', date: '2027-01-03', amount: 9.99, accountId: IDS.giro, category: 'cat-subs', createdAt: '' })
    expect(initialBookedThrough(db, f, '2027-01-10')).toBe('2027-01')
    expect(bookingDate('2027-02', 30)).toBe('2027-02-28')
  })
  it('lets the imported bank line replace the automatic booking', () => {
    const db = db0()
    bookRecurring(db, '2027-01-01')
    const csv = SPK.split('\n')[0] + '\n"DE00";"03.01.27";"03.01.27";"FOLGELASTSCHRIFT";"Spotify P123";"";"";"";"";"";"";"Spotify AB";"SE00";"X";"-6,99";"EUR";"Umsatz gebucht"'
    const { c } = run(csv, IDS.giro, db)
    expect(c[0]).toMatchObject({ status: 'new', include: true })
    expect(c[0].replaces).toBeTruthy()
    applyImport(db, IDS.giro, c)
    const spotify = db.transactions.filter((t) => t.type === 'expense' && t.amount === 6.99)
    expect(spotify).toHaveLength(1)
    expect(spotify[0].importHash).toBeTruthy()
    expect(spotify[0].category).toBe('cat-subs')
  })
})

describe('category budgets', () => {
  it('sets, changes and removes a budget', () => {
    const db = db0()
    setBudget(db, 'cat-subs', 30)
    expect(db.budgets.find((b) => b.categoryId === 'cat-subs')!.amount).toBe(30)
    setBudget(db, 'cat-subs', 25.5)
    expect(db.budgets.filter((b) => b.categoryId === 'cat-subs')).toHaveLength(1)
    setBudget(db, 'cat-subs', null)
    expect(db.budgets.some((b) => b.categoryId === 'cat-subs')).toBe(false)
  })
})

describe('month breakdown', () => {
  it('splits fixed costs, variable spending and saving', () => {
    const db = db0()
    bookRecurring(db, '2027-01-01')
    db.transactions.push({ id: 'food', type: 'expense', date: '2027-01-05', amount: 40, accountId: IDS.giro, category: 'cat-food', createdAt: '' })
    db.transactions.push({ id: 'sav', type: 'transfer', date: '2027-01-06', amount: 250, accountId: IDS.giro, toAccountId: IDS.trCash, createdAt: '' })
    const b = expenseTable(db, ['2027-01']).breakdown('2027-01')
    expect(b.fixed).toMatchObject({ spent: 607.98, plan: 607.98 })
    expect(b.fixed.lines.every((l) => l.booked)).toBe(true)
    expect(b.variable).toEqual({ spent: 40, plan: 350 })
    expect(b.saved).toBe(250)
  })
})

describe('regular incomes and expenses', () => {
  it('books incomes and respects quarterly, yearly and one-off rhythms', () => {
    const db = initialDB({ date: '2026-12-01', giro: 0, trCash: 0, trDepot: 0, deka: 0, currentAge: 21 })
    expect(db.incomes).toHaveLength(0)
    expect(db.fixedCosts).toHaveLength(0)
    expect(db.budgets).toHaveLength(0)
    db.incomes.push({ id: 'inc-b', name: 'BAföG', amount: 855, categoryId: 'cat-bafoeg', accountId: IDS.giro, active: true, autoBook: true, every: 1, startMonth: '2027-01', dayOfMonth: 1, bookedThrough: '2026-12' })
    db.fixedCosts.push({ id: 'fix-q', name: 'GEZ', amount: 55.08, categoryId: 'cat-other', accountId: IDS.giro, active: true, autoBook: true, every: 3, startMonth: '2027-01', dayOfMonth: 15, bookedThrough: '2026-12' })
    db.fixedCosts.push({ id: 'fix-y', name: 'Haftpflicht', amount: 60, categoryId: 'cat-other', accountId: IDS.giro, active: true, autoBook: true, every: 12, startMonth: '2027-03', dayOfMonth: 1, bookedThrough: '2027-02' })
    db.fixedCosts.push({ id: 'fix-o', name: 'Umzug', amount: 300, categoryId: 'cat-other', accountId: IDS.giro, active: true, autoBook: true, every: 0, startMonth: '2027-02', dayOfMonth: 10, bookedThrough: '2027-01' })
    const p = monthlyPlan(db)
    expect(p.income).toBe(855)
    expect(p.fixed).toBe(round2(55.08 / 3 + 60 / 12))
    const made = bookRecurring(db, '2027-06-30').map((t) => `${t.date} ${t.counterparty} ${t.type}`)
    expect(made).toEqual([
      '2027-01-15 GEZ expense', '2027-04-15 GEZ expense',
      '2027-03-01 Haftpflicht expense',
      '2027-02-10 Umzug expense',
      '2027-01-01 BAföG income', '2027-02-01 BAföG income', '2027-03-01 BAföG income', '2027-04-01 BAföG income', '2027-05-01 BAföG income', '2027-06-01 BAföG income',
    ])
    expect(bookRecurring(db, '2028-02-01').filter((t) => t.counterparty === 'Umzug')).toHaveLength(0)
    expect(rhythmLabel({ every: 12, startMonth: '2027-03', dayOfMonth: 1 })).toBe('jährlich am 1. ab 03/2027')
    expect(dueInMonth({ every: 3, startMonth: '2027-01' }, '2027-07')).toBe(true)
    expect(dueInMonth({ every: 3, startMonth: '2027-01' }, '2027-08')).toBe(false)
    expect(monthlyEquivalent({ amount: 120, every: 12, active: true })).toBe(10)
  })
})
