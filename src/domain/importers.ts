// CSV import for bank and broker exports (no scraping, no credentials): Sparkasse (CSV-CAMT /
// CSV-MT940), Trade Republic "Transaktionsexport", Deka depot exports and any other CSV via column
// mapping. Produces reviewable candidates with duplicate detection, transfer recognition and
// category suggestions; nothing is written before the user confirms.
import type { Account, AccountKind, ID, ISODate, Transaction, TxType, WealthDB } from '../db/schema'
import { diffDays, toISO } from '../lib/dates'
import { parseAmount, parseDate, round2 } from '../lib/format'
import { uid } from '../lib/id'
import { isDepot } from './ledger'

export type FieldKey =
  | 'date'
  | 'amount'
  | 'credit'
  | 'debit'
  | 'counterparty'
  | 'purpose'
  | 'bookingText'
  | 'kind'
  | 'name'
  | 'isin'
  | 'shares'
  | 'price'
  | 'fee'
  | 'tax'
  | 'iban'
  | 'txid'
  | 'status'
  | 'accountType'

export const FIELD_LABEL: Record<FieldKey, string> = {
  date: 'Datum (Buchungstag)',
  amount: 'Betrag (mit Vorzeichen)',
  credit: 'Betrag Haben (Eingang)',
  debit: 'Betrag Soll (Ausgang)',
  counterparty: 'Empfänger / Auftraggeber',
  purpose: 'Verwendungszweck',
  bookingText: 'Buchungstext',
  kind: 'Art / Typ',
  name: 'Wertpapier / Beschreibung',
  isin: 'ISIN',
  shares: 'Anteile / Stück',
  price: 'Kurs',
  fee: 'Gebühr',
  tax: 'Steuer',
  iban: 'IBAN Gegenkonto',
  txid: 'Transaktions-ID',
  status: 'Status / Info',
  accountType: 'Kontoart',
}

export const FIELD_ORDER: FieldKey[] = ['date', 'amount', 'credit', 'debit', 'counterparty', 'purpose', 'bookingText', 'kind', 'name', 'isin', 'shares', 'price', 'fee', 'tax', 'iban', 'txid', 'status', 'accountType']

export interface Preset {
  id: string
  name: string
  description: string
  beta?: boolean
  kinds: AccountKind[]
  /** column-name synonyms (lower case, compared after normalisation) */
  synonyms: Partial<Record<FieldKey, string[]>>
  detect: (header: string[]) => boolean
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '')

const has = (header: string[], ...names: string[]) => names.every((n) => header.some((h) => norm(h) === norm(n)))

const GENERIC: Preset['synonyms'] = {
  date: ['buchungstag', 'buchungsdatum', 'datum', 'date', 'valuta', 'bookingdate'],
  amount: ['betrag', 'betrageur', 'amount', 'umsatz', 'wert', 'betraginEUR'],
  credit: ['haben', 'eingang', 'gutschrift'],
  debit: ['soll', 'ausgang', 'lastschrift'],
  counterparty: ['beguenstigterzahlungspflichtiger', 'empfaenger', 'auftraggeber', 'name', 'zahlungsempfaenger', 'gegenpartei', 'counterparty', 'payee'],
  purpose: ['verwendungszweck', 'zweck', 'beschreibung', 'description', 'purpose', 'text'],
  bookingText: ['buchungstext', 'umsatzart', 'vorgang'],
  kind: ['typ', 'type', 'art', 'transaktionsart', 'category', 'kategorie'],
  isin: ['isin'],
  shares: ['anteile', 'stueck', 'stk', 'shares', 'quantity', 'menge'],
  price: ['kurs', 'preis', 'price', 'ausfuehrungskurs'],
  fee: ['gebuehr', 'gebuehren', 'fee', 'fees', 'kosten'],
  tax: ['steuer', 'steuern', 'tax', 'taxes'],
  iban: ['kontonummeriban', 'iban', 'kontonummer', 'ibangegenkonto'],
  txid: ['transactionid', 'transaktionsid', 'id', 'referenz', 'reference'],
  status: ['info', 'status'],
}

export const PRESETS: Preset[] = [
  {
    id: 'sparkasse',
    name: 'Sparkasse (CSV-CAMT / CSV-MT940)',
    description: 'Online-Banking → Umsätze → Export „CSV-CAMT-Format“ oder „CSV-MT940-Format“. Vorgemerkte Umsätze werden übersprungen.',
    kinds: ['checking', 'cash'],
    synonyms: { ...GENERIC, date: ['buchungstag'], counterparty: ['beguenstigterzahlungspflichtiger'], purpose: ['verwendungszweck'], status: ['info'], iban: ['kontonummeriban', 'kontonummer'] },
    detect: (h) => has(h, 'Buchungstag', 'Betrag') && h.some((x) => norm(x).startsWith('beguenstigter')),
  },
  {
    id: 'traderepublic',
    name: 'Trade Republic (Transaktionsexport)',
    description:
      'App → Profil → Kontoauszüge → „Transaktionsexport“ (CSV). Enthält Cash-Buchungen und Wertpapiergeschäfte; Käufe/Verkäufe werden über die ISIN der passenden Position im Depot zugeordnet, der Cash-Effekt dem Cash-Konto. Das Format ist neu (April 2026) – Spaltenzuordnung bitte in der Vorschau prüfen.',
    beta: true,
    kinds: ['cash', 'etf'],
    synonyms: {
      date: ['datetime', 'date', 'datum', 'timestamp'],
      amount: ['amount', 'betrag'],
      kind: ['type', 'typ', 'category', 'kategorie'],
      name: ['name', 'description', 'beschreibung', 'title', 'symbol'],
      isin: ['isin', 'symbol'],
      shares: ['shares', 'anteile', 'quantity'],
      price: ['price', 'kurs'],
      fee: ['fee', 'gebuehr'],
      tax: ['tax', 'steuer'],
      txid: ['transactionid', 'id'],
      accountType: ['accounttype', 'kontoart'],
      counterparty: ['counterparty', 'gegenpartei', 'merchant', 'haendler'],
    },
    detect: (h) => h.some((x) => ['transactionid', 'accounttype'].includes(norm(x))) || (has(h, 'amount') && h.some((x) => norm(x) === 'datetime')),
  },
  {
    id: 'deka',
    name: 'Deka (Depotumsätze)',
    description: 'Deka-Online-Banking → Depot → Umsätze exportieren (CSV) oder eigene Tabelle. Käufe/Verkäufe/Ausschüttungen mit Betrag, Anteilen und Kurs. Spalten in der Vorschau zuordnen.',
    kinds: ['fund', 'etf'],
    synonyms: { ...GENERIC, kind: ['umsatzart', 'geschaeftsart', 'art', 'vorgang', 'typ', 'buchungstext'], name: ['fonds', 'fondsname', 'wertpapier', 'bezeichnung'] },
    detect: (h) => h.some((x) => ['fondsname', 'fonds', 'geschaeftsart'].includes(norm(x))) || (h.some((x) => norm(x).includes('anteil')) && h.some((x) => norm(x).includes('kurs'))),
  },
  {
    id: 'generic',
    name: 'Andere CSV (Spalten zuordnen)',
    description: 'Jede Bank-CSV mit Datum und Betrag. Positive Beträge = Eingang, negative = Ausgang (oder getrennte Soll/Haben-Spalten).',
    kinds: ['checking', 'cash', 'etf', 'fund', 'other', 'liability'],
    synonyms: GENERIC,
    detect: () => true,
  },
]

export const presetById = (id: string) => PRESETS.find((p) => p.id === id) ?? PRESETS[PRESETS.length - 1]

export function guessPreset(header: string[]): Preset {
  return PRESETS.find((p) => p.detect(header)) ?? PRESETS[PRESETS.length - 1]
}

export type Mapping = Partial<Record<FieldKey, number>>

export function autoMapping(header: string[], preset: Preset): Mapping {
  const m: Mapping = {}
  const used = new Set<number>()
  const normed = header.map(norm)
  for (const f of FIELD_ORDER) {
    const syn = (preset.synonyms[f] ?? []).map(norm)
    for (const s of syn) {
      const i = normed.findIndex((h, idx) => !used.has(idx) && h === s)
      if (i >= 0) {
        m[f] = i
        used.add(i)
        break
      }
    }
  }
  // Sparkasse: "Kontonummer/IBAN" contains the counterparty IBAN; "Auftragskonto" is the own account
  return m
}

// ---- candidates -------------------------------------------------------------------------------
export type CandidateStatus = 'new' | 'duplicate' | 'possibleDuplicate' | 'skipped' | 'error'

export interface Candidate {
  key: string
  line: number
  tx: Transaction
  status: CandidateStatus
  message?: string
  include: boolean
  /** id of an automatic monthly booking that this imported line replaces */
  replaces?: ID
}

export interface BuildOptions {
  accountId: ID
  preset: Preset
  header: string[]
  rows: string[][]
  mapping: Mapping
  /** depot imports: cash account that pays purchases (empty = paid externally, e.g. by parents) */
  cashAccountId?: ID
  fileName?: string
}

function fnv(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

function cellDate(v: string): ISODate | null {
  const s = v.trim()
  // timestamps with zone (Trade Republic exports UTC) → local calendar day
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const d = new Date(s)
    if (!Number.isNaN(d.getTime())) return toISO(d)
  }
  return parseDate(s.split(' ')[0])
}

const KW = {
  interest: /zins|interest/,
  dividend: /dividend|aussch(ue|ü)ttung|distribution|ertrag/,
  sell: /verkauf|sell|r(ue|ü)cknahme|redemption/,
  buy: /kauf|buy|sparplan|savings.?plan|zeichnung|subscription|purchase|order/,
  tax: /steuer|tax|kapest|soli/,
  fee: /geb(ue|ü)hr|fee|entgelt|kosten|depotpreis/,
  deposit: /einzahlung|deposit|top.?up|eingang|transfer.?in|(ue|ü)berweisung.?eingang/,
  withdrawal: /auszahlung|withdraw|payout|transfer.?out/,
  card: /karte|card|kartenzahlung/,
  pending: /vorgemerkt|pending|umsatz vorgemerkt/,
}

interface OwnRef {
  account: Account
  needles: string[]
}

function ownRefs(db: WealthDB, self: Account): OwnRef[] {
  return db.accounts
    .filter((a) => a.id !== self.id && !a.archived && a.kind !== 'liability')
    .map((a) => {
      const needles: string[] = []
      if (a.iban) needles.push(a.iban.replace(/\s/g, '').toLowerCase())
      if (a.institution && a.institution.toLowerCase() !== self.institution.toLowerCase()) needles.push(a.institution.toLowerCase())
      return { account: a, needles }
    })
    .filter((r) => r.needles.length)
}

export function suggestCategory(db: WealthDB, text: string, type: TxType): string | undefined {
  const t = text.toLowerCase()
  if (type !== 'income' && type !== 'expense') return undefined
  return db.rules.find((r) => t.includes(r.match.toLowerCase()) && (!r.type || r.type === type))?.categoryId
}

export function buildCandidates(db: WealthDB, o: BuildOptions): Candidate[] {
  const acc = db.accounts.find((a) => a.id === o.accountId)
  if (!acc) return []
  const depot = isDepot(acc)
  const get = (row: string[], f: FieldKey) => (o.mapping[f] !== undefined && o.mapping[f]! >= 0 ? (row[o.mapping[f]!] ?? '') : '')
  const now = new Date().toISOString()
  const refs = ownRefs(db, acc)
  const positions = db.positions.filter((p) => !p.archived)
  const out: Candidate[] = []
  const seen = new Map<string, number>()
  const existingHashes = new Set(db.transactions.map((t) => t.importHash).filter(Boolean) as string[])

  o.rows.forEach((row, i) => {
    const line = i + 2
    const status = get(row, 'status').toLowerCase()
    const dateRaw = get(row, 'date')
    const date = cellDate(dateRaw)
    let amount = parseAmount(get(row, 'amount'))
    if (amount === null && (o.mapping.credit !== undefined || o.mapping.debit !== undefined)) {
      const cr = parseAmount(get(row, 'credit')) ?? 0
      const de = parseAmount(get(row, 'debit')) ?? 0
      amount = Math.abs(cr) - Math.abs(de)
    }
    const counterparty = get(row, 'counterparty')
    const purpose = get(row, 'purpose')
    const bookingText = get(row, 'bookingText')
    const kindRaw = `${get(row, 'kind')} ${get(row, 'accountType')}`.toLowerCase()
    const name = get(row, 'name')
    const isin = get(row, 'isin').toUpperCase().match(/[A-Z]{2}[A-Z0-9]{9}\d/)?.[0]
    const shares = parseAmount(get(row, 'shares'))
    const price = parseAmount(get(row, 'price'))
    const fee = Math.abs(parseAmount(get(row, 'fee')) ?? 0)
    const tax = parseAmount(get(row, 'tax')) ?? 0
    const txid = get(row, 'txid')
    const text = [bookingText, counterparty, purpose, name, get(row, 'iban'), kindRaw].join(' ').toLowerCase()
    const base: Transaction = {
      id: uid('tx-'),
      date: date ?? '',
      type: 'expense',
      amount: 0,
      accountId: acc.id,
      counterparty: counterparty || name || undefined,
      note: [bookingText, purpose].filter(Boolean).join(' · ') || undefined,
      importSource: o.fileName ?? o.preset.name,
      createdAt: now,
    }
    const push = (tx: Transaction, st: CandidateStatus = 'new', message?: string) =>
      out.push({ key: `${line}-${out.length}`, line, tx, status: st, message, include: st === 'new' })

    if (KW.pending.test(status)) return push({ ...base, amount: Math.abs(amount ?? 0) }, 'skipped', 'Vorgemerkt – wird erst nach Buchung importiert')
    if (!date) return push(base, 'error', `Datum nicht erkannt („${dateRaw}“)`)
    if (amount === null || amount === 0) {
      if (amount === 0) return push(base, 'skipped', 'Betrag 0')
      return push(base, 'error', 'Betrag nicht erkannt')
    }

    // hash for duplicate detection: transaction id if present, otherwise content + occurrence
    const sig = txid ? `${o.preset.id}:${txid}` : `${acc.id}|${date}|${round2(amount)}|${text.replace(/\s+/g, ' ').trim()}`
    const n = (seen.get(sig) ?? 0) + 1
    seen.set(sig, n)
    const importHash = 'h' + fnv(`${sig}#${n}`)
    const abs = round2(Math.abs(amount))
    const posFor = () => (isin ? positions.find((p) => p.isin?.toUpperCase() === isin) : undefined) ?? (depot ? positions.find((p) => p.accountId === acc.id && (!name || p.name.toLowerCase().includes(name.toLowerCase().slice(0, 12)))) ?? positions.find((p) => p.accountId === acc.id) : undefined)

    let tx: Transaction = { ...base, amount: abs, importHash }
    let st: CandidateStatus = 'new'
    let msg: string | undefined

    if (depot) {
      // depot statement: every row is a trade or distribution of a position on this account
      const pos = posFor()
      if (!pos) return push(tx, 'error', 'Keine passende Position in diesem Depot – zuerst unter Investments anlegen')
      const kind = KW.sell.test(text) || (amount > 0 && /verkauf|sell/.test(kindRaw)) ? 'sell' : KW.dividend.test(text) ? 'dividend' : KW.fee.test(kindRaw) ? 'fee' : KW.tax.test(kindRaw) ? 'tax' : 'buy'
      const cashId = o.cashAccountId || undefined
      tx = {
        ...tx,
        type: kind,
        positionId: pos.id,
        shares: shares !== null && (kind === 'buy' || kind === 'sell') ? Math.abs(shares) : undefined,
        price: price !== null ? Math.abs(price) : undefined,
        fee: fee || undefined,
        cashAccountId: kind === 'buy' || kind === 'sell' ? cashId : undefined,
        payer: kind === 'buy' ? (cashId ? 'self' : (pos.planPayer ?? 'self')) : undefined,
      }
    } else {
      const isTrade = !!isin && (KW.buy.test(kindRaw) || KW.sell.test(kindRaw) || (shares !== null && shares !== 0))
      if (isTrade && !KW.dividend.test(kindRaw) && !KW.interest.test(kindRaw)) {
        const pos = posFor()
        if (!pos) return push(tx, 'error', `Wertpapier ${isin} ist keiner Position zugeordnet – unter Investments mit dieser ISIN anlegen`)
        const sell = amount > 0 || KW.sell.test(kindRaw) || (shares !== null && shares < 0)
        tx = {
          ...tx,
          type: sell ? 'sell' : 'buy',
          accountId: pos.accountId,
          positionId: pos.id,
          cashAccountId: acc.id,
          shares: shares !== null ? Math.abs(shares) : undefined,
          price: price !== null ? Math.abs(price) : undefined,
          fee: fee || undefined,
          payer: sell ? undefined : 'self',
        }
      } else if (KW.interest.test(kindRaw) || (!kindRaw.trim() && KW.interest.test(text) && amount > 0 && abs < 200)) {
        tx = { ...tx, type: amount > 0 ? 'interest' : 'fee' }
      } else if (KW.dividend.test(kindRaw) && amount > 0) {
        const pos = posFor()
        tx = { ...tx, type: 'dividend', positionId: pos?.id }
      } else if (KW.tax.test(kindRaw)) {
        tx = { ...tx, type: amount < 0 ? 'tax' : 'income', category: amount > 0 ? 'cat-income-other' : undefined, note: tx.note ?? 'Steuererstattung/-abzug' }
      } else if (KW.fee.test(kindRaw) && amount < 0) {
        tx = { ...tx, type: 'fee' }
      } else {
        // own transfer? (counterparty IBAN or the other institution's name)
        const ref = refs.find((r) => r.needles.some((nd) => text.replace(/\s/g, '').includes(nd.replace(/\s/g, '')) || text.includes(nd)))
        const explicit = KW.deposit.test(kindRaw) || KW.withdrawal.test(kindRaw)
        const other = ref?.account ?? (explicit ? db.accounts.find((a) => a.id === db.plan.sourceAccountId && a.id !== acc.id) : undefined)
        if (other && !isDepot(other)) {
          tx = amount < 0 ? { ...tx, type: 'transfer', accountId: acc.id, toAccountId: other.id } : { ...tx, type: 'transfer', accountId: other.id, toAccountId: acc.id }
          tx.category = undefined
        } else {
          const type: TxType = amount > 0 ? 'income' : 'expense'
          const category = suggestCategory(db, text, type)
          tx = { ...tx, type, category, suggested: category ? true : undefined }
        }
      }
      // separate tax line (e.g. Trade Republic sells, interest with KapESt)
      if (tax && tx.type !== 'tax') {
        const tabs = round2(Math.abs(tax))
        const taxTx: Transaction = { ...base, id: uid('tx-'), type: tax < 0 ? 'tax' : 'income', amount: tabs, accountId: acc.id, positionId: tx.positionId, importHash: importHash + 't', note: 'Kapitalertragsteuer' }
        if (!existingHashes.has(taxTx.importHash!)) out.push({ key: `${line}-t`, line, tx: taxTx, status: 'new', include: true })
      }
    }

    if (existingHashes.has(importHash)) {
      st = 'duplicate'
      msg = 'Bereits importiert'
    } else {
      const auto = findRecurringTwin(db, tx)
      if (auto) {
        msg = `Ersetzt die automatische Monatsbuchung „${auto.counterparty ?? ''}“ vom ${fmtD(auto.date)}`
        if (!tx.category || tx.suggested) tx = { ...tx, category: auto.category, suggested: false }
        out.push({ key: `${line}-${out.length}`, line, tx, status: 'new', message: msg, include: true, replaces: auto.id })
        return
      }
      const dup = findCounterpart(db, tx)
      if (dup) {
        st = dup.exact ? 'duplicate' : 'possibleDuplicate'
        msg = dup.message
      }
    }
    push(tx, st, msg)
  })
  return out
}

/** An automatic monthly booking (rent, subscription) that the bank line is the real version of. */
export function findRecurringTwin(db: WealthDB, tx: Transaction): Transaction | null {
  if (tx.type !== 'expense') return null
  return db.transactions.find((t) => t.recurringId && !t.importHash && t.type === 'expense' && t.accountId === tx.accountId && Math.abs(t.amount - tx.amount) < 0.01 && Math.abs(diffDays(t.date, tx.date)) <= 7) ?? null
}

/** Looks for an already stored booking that represents the same money movement. */
export function findCounterpart(db: WealthDB, tx: Transaction): { exact: boolean; message: string } | null {
  const near = (t: Transaction, days: number) => Math.abs(diffDays(t.date, tx.date)) <= days && Math.abs(t.amount - tx.amount) < 0.01
  for (const t of db.transactions) {
    if (t.type !== tx.type) continue
    if (tx.type === 'transfer' && t.accountId === tx.accountId && t.toAccountId === tx.toAccountId && near(t, 4))
      return { exact: true, message: `Umbuchung bereits erfasst am ${fmtD(t.date)}${t.importSource ? ' (Import des anderen Kontos)' : t.planKey ? ' (Sparplan)' : ''}` }
    if ((tx.type === 'buy' || tx.type === 'sell') && t.positionId === tx.positionId && near(t, 4) && !t.importHash)
      return { exact: true, message: `Bereits erfasst am ${fmtD(t.date)}${t.planKey ? ' (Sparplan-Buchung)' : ''}` }
    if (!t.importHash && t.accountId === tx.accountId && near(t, 3) && tx.type !== 'transfer')
      return { exact: false, message: `Ähnliche manuelle Buchung am ${fmtD(t.date)} – evtl. doppelt` }
  }
  return null
}

const fmtD = (d: ISODate) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`

export interface ImportResult {
  added: number
  skipped: number
  from: ISODate | null
  to: ISODate | null
}

/** Writes the selected candidates into the (draft) database and records the sync. */
export function applyImport(draft: WealthDB, accountId: ID, candidates: Candidate[], balance?: { date: ISODate; value: number } | null): ImportResult {
  const chosen = candidates.filter((c) => c.include && c.status !== 'error' && c.status !== 'skipped')
  const hashes = new Set(draft.transactions.map((t) => t.importHash).filter(Boolean))
  let added = 0
  let from: ISODate | null = null
  let to: ISODate | null = null
  for (const c of chosen) {
    if (c.tx.importHash && hashes.has(c.tx.importHash)) continue
    if (c.replaces) draft.transactions = draft.transactions.filter((t) => t.id !== c.replaces)
    draft.transactions.push({ ...c.tx, id: c.tx.id || uid('tx-') })
    if (c.tx.importHash) hashes.add(c.tx.importHash)
    added++
    if (!from || c.tx.date < from) from = c.tx.date
    if (!to || c.tx.date > to) to = c.tx.date
  }
  const acc = draft.accounts.find((a) => a.id === accountId)
  if (acc) {
    acc.lastSyncAt = new Date().toISOString()
    acc.lastSyncError = undefined
    acc.dataSource = 'csv'
  }
  if (balance && acc && !isDepot(acc)) {
    draft.anchors.push({ id: uid('anc-'), accountId, date: balance.date, value: balance.value, source: 'import', note: 'Kontostand laut Bank beim Import' })
  }
  return { added, skipped: candidates.length - added, from, to }
}

/** Records a failed import on the account (shown as sync error). */
export function markImportError(draft: WealthDB, accountId: ID, message: string) {
  const acc = draft.accounts.find((a) => a.id === accountId)
  if (acc) acc.lastSyncError = `${new Date().toLocaleString('de-DE')}: ${message}`
}

