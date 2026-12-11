import { describe, expect, it } from 'vitest'
import { IDS, initialDB } from '../db/defaults'
import { decodeBytes, detectDelimiter, findHeader, parseCSV, toCSV } from '../lib/csv'
import { applyImport, autoMapping, buildCandidates, guessPreset } from './importers'
import { totalsAt } from './wealth'

const db0 = () => initialDB({ date: '2026-12-01', giro: 550, trCash: 1150, trDepot: 0, deka: 350, currentAge: 21 })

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
