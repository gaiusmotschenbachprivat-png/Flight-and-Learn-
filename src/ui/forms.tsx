// Shared editors: transactions, balance updates (accounts), valuations (positions).
import { useMemo, useState } from 'react'
import type { ID, Payer, Transaction, TxType, WealthDB } from '../db/schema'
import { update, useDB } from '../db/store'
import { today } from '../lib/dates'
import { fmtDate, fmtEUR, round2 } from '../lib/format'
import { uid } from '../lib/id'
import { isDepot, ledgerOf } from '../domain/ledger'
import { PAYER_LABEL, TX_LABEL } from '../domain/labels'
import { Button, DateInput, Field, MoneyInput, Note, NumberInput, Select, Sheet, TextInput, Toggle, toast } from './kit'

const accLabel = (db: WealthDB, id: ID) => {
  const a = db.accounts.find((x) => x.id === id)
  return a ? `${a.institution} · ${a.name}` : '—'
}

type Draft = Omit<Transaction, 'id' | 'createdAt'> & { id?: string; createdAt?: string }

export function blankTx(db: WealthDB, type: TxType = 'expense', accountId?: ID): Draft {
  const cash = db.accounts.filter((a) => !a.archived && !isDepot(a) && a.kind !== 'liability')
  const pos = db.positions.find((p) => !p.archived)
  return {
    type,
    date: today(),
    amount: 0,
    accountId: accountId ?? (type === 'buy' || type === 'sell' ? (pos?.accountId ?? '') : (cash[0]?.id ?? '')),
    positionId: type === 'buy' || type === 'sell' ? pos?.id : undefined,
    cashAccountId: type === 'buy' || type === 'sell' ? pos?.fundingAccountId : undefined,
    payer: type === 'buy' ? (pos?.planPayer ?? 'self') : undefined,
  }
}

export function TransactionSheet({ open, onClose, initial }: { open: boolean; onClose: () => void; initial: Draft | null }) {
  if (!open || !initial) return null
  return <TxEditor key={initial.id ?? 'new'} onClose={onClose} initial={initial} />
}

function TxEditor({ onClose, initial }: { onClose: () => void; initial: Draft }) {
  const db = useDB()
  const [t, setT] = useState<Draft>(initial)
  const [learn, setLearn] = useState(false)
  const set = (p: Partial<Draft>) => setT((x) => ({ ...x, ...p }))
  const accounts = db.accounts.filter((a) => !a.archived || a.id === t.accountId)
  const cashAccounts = accounts.filter((a) => !isDepot(a))
  const positions = db.positions.filter((p) => !p.archived || p.id === t.positionId)
  const trade = t.type === 'buy' || t.type === 'sell'
  const cats = db.categories.filter((c) => c.kind === (t.type === 'income' ? 'income' : 'expense'))

  const changeType = (type: TxType) => {
    const b = blankTx(db, type)
    setT((x) => ({
      ...b,
      id: x.id,
      createdAt: x.createdAt,
      date: x.date,
      amount: x.amount,
      note: x.note,
      counterparty: x.counterparty,
      accountId: trade === (type === 'buy' || type === 'sell') ? x.accountId : b.accountId,
      category: type === 'income' || type === 'expense' ? undefined : undefined,
    }))
  }
  const pickPosition = (id: ID) => {
    const p = db.positions.find((x) => x.id === id)
    if (!p) return
    set({ positionId: id, accountId: p.accountId, cashAccountId: p.planPayer && p.planPayer !== 'self' ? undefined : p.fundingAccountId, payer: p.planPayer ?? 'self' })
  }

  // warn when the booking lies before a confirmed balance (it will not move the current balance)
  const L = ledgerOf(db)
  const affected = [t.accountId, t.toAccountId, t.cashAccountId].filter(Boolean) as ID[]
  const anchorWarn = affected
    .map((id) => ({ id, d: db.accounts.find((a) => a.id === id) && !isDepot(db.accounts.find((a) => a.id === id)!) ? L.anchorBefore(id, '9999-12-31') : null }))
    .filter((x) => x.d && t.date <= x.d)

  const errors: string[] = []
  if (!(t.amount > 0)) errors.push('Betrag fehlt')
  if (!t.accountId) errors.push('Konto fehlt')
  if (t.type === 'transfer' && (!t.toAccountId || t.toAccountId === t.accountId)) errors.push('Zielkonto wählen')
  if (trade && !t.positionId) errors.push('Position wählen')

  const save = () => {
    if (errors.length) return
    const clean: Transaction = {
      ...(t as Transaction),
      id: t.id ?? uid('tx-'),
      createdAt: t.createdAt ?? new Date().toISOString(),
      amount: round2(t.amount),
      suggested: undefined,
      counterparty: t.counterparty?.trim() || undefined,
      note: t.note?.trim() || undefined,
      toAccountId: t.type === 'transfer' ? t.toAccountId : undefined,
      cashAccountId: trade ? t.cashAccountId || undefined : undefined,
      positionId: trade || t.type === 'dividend' || t.type === 'fee' || t.type === 'tax' ? t.positionId || undefined : undefined,
      shares: trade ? t.shares || undefined : undefined,
      price: trade ? t.price || undefined : undefined,
      fee: trade ? t.fee || undefined : undefined,
      payer: t.type === 'buy' ? (t.payer ?? 'self') : undefined,
      category: t.type === 'income' || t.type === 'expense' ? t.category : undefined,
    }
    update((d) => {
      const i = d.transactions.findIndex((x) => x.id === clean.id)
      if (i >= 0) d.transactions[i] = clean
      else d.transactions.push(clean)
      if (learn && clean.counterparty && clean.category) {
        const match = clean.counterparty.toLowerCase().slice(0, 40)
        d.rules = d.rules.filter((r) => r.match !== match)
        d.rules.unshift({ id: uid('rule-'), match, categoryId: clean.category, type: clean.type === 'income' ? 'income' : 'expense' })
        // apply to other unconfirmed suggestions
        for (const x of d.transactions) if (x.suggested && x.counterparty?.toLowerCase().includes(match)) x.category = clean.category
      }
    })
    toast(initial.id ? 'Buchung aktualisiert' : 'Buchung gespeichert')
    onClose()
  }

  const remove = () => {
    update((d) => void (d.transactions = d.transactions.filter((x) => x.id !== t.id)))
    toast('Buchung gelöscht')
    onClose()
  }

  const typeOptions = (Object.keys(TX_LABEL) as TxType[]).map((k) => ({ value: k, label: TX_LABEL[k] }))
  return (
    <Sheet
      open
      onClose={onClose}
      title={initial.id ? 'Buchung bearbeiten' : 'Neue Buchung'}
      footer={
        <>
          {initial.id && (
            <Button variant="danger" className="mr-auto" onClick={remove}>
              Löschen
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" disabled={errors.length > 0} onClick={save}>
            Speichern
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3.5">
        <Field label="Art">
          <Select value={t.type} onChange={changeType} options={typeOptions} />
        </Field>
        <Field label="Datum">
          <DateInput value={t.date} onChange={(date) => set({ date })} />
        </Field>

        {trade ? (
          <>
            <Field label="Position" className="col-span-2">
              <Select value={t.positionId ?? ''} onChange={pickPosition} options={positions.map((p) => ({ value: p.id, label: `${p.name} (${accLabel(db, p.accountId)})` }))} />
            </Field>
            <Field label="Anteile (optional)">
              <NumberInput
                value={t.shares ?? null}
                onChange={(v) => set({ shares: v ?? undefined, amount: v && t.price ? round2(v * t.price) : t.amount })}
              />
            </Field>
            <Field label="Kurs (optional)">
              <MoneyInput value={t.price ?? null} onChange={(v) => set({ price: v ?? undefined, amount: v && t.shares ? round2(v * t.shares) : t.amount })} />
            </Field>
            <Field label={t.type === 'buy' ? 'Kaufbetrag (ohne Gebühr)' : 'Verkaufserlös (vor Gebühr)'}>
              <MoneyInput value={t.amount || null} onChange={(v) => set({ amount: v ?? 0 })} />
            </Field>
            <Field label="Gebühr">
              <MoneyInput value={t.fee ?? null} onChange={(v) => set({ fee: v ?? undefined })} />
            </Field>
            {t.type === 'buy' && (
              <Field label="Bezahlt von">
                <Select<Payer> value={t.payer ?? 'self'} onChange={(payer) => set({ payer, cashAccountId: payer === 'self' ? (t.cashAccountId ?? db.positions.find((p) => p.id === t.positionId)?.fundingAccountId) : undefined })} options={(Object.keys(PAYER_LABEL) as Payer[]).map((k) => ({ value: k, label: PAYER_LABEL[k] }))} />
              </Field>
            )}
            <Field label={t.type === 'buy' ? 'Abbuchung von' : 'Gutschrift auf'} hint={!t.cashAccountId ? 'Extern – kein eigenes Konto betroffen' : undefined}>
              <Select value={t.cashAccountId ?? ''} onChange={(v) => set({ cashAccountId: v || undefined })} options={[{ value: '', label: 'Extern (z. B. Eltern)' }, ...cashAccounts.map((a) => ({ value: a.id, label: accLabel(db, a.id) }))]} />
            </Field>
          </>
        ) : (
          <>
            <Field label={t.type === 'transfer' ? 'Von Konto' : 'Konto'} className={t.type === 'transfer' ? '' : 'col-span-2'}>
              <Select value={t.accountId} onChange={(accountId) => set({ accountId })} options={(t.type === 'transfer' ? cashAccounts : accounts).map((a) => ({ value: a.id, label: accLabel(db, a.id) }))} />
            </Field>
            {t.type === 'transfer' && (
              <Field label="Auf Konto">
                <Select value={t.toAccountId ?? ''} onChange={(toAccountId) => set({ toAccountId })} options={[{ value: '', label: 'Bitte wählen' }, ...cashAccounts.filter((a) => a.id !== t.accountId).map((a) => ({ value: a.id, label: accLabel(db, a.id) }))]} />
              </Field>
            )}
            <Field label="Betrag">
              <MoneyInput value={t.amount || null} onChange={(v) => set({ amount: v ?? 0 })} autoFocus={!initial.id} />
            </Field>
            {(t.type === 'income' || t.type === 'expense') && (
              <Field label="Kategorie">
                <Select value={t.category ?? ''} onChange={(category) => set({ category: category || undefined })} options={[{ value: '', label: 'Ohne Kategorie' }, ...cats.map((c) => ({ value: c.id, label: c.name }))]} />
              </Field>
            )}
            {(t.type === 'dividend' || t.type === 'fee' || t.type === 'tax') && (
              <Field label="Wertpapier (optional)">
                <Select value={t.positionId ?? ''} onChange={(v) => set({ positionId: v || undefined })} options={[{ value: '', label: '—' }, ...positions.map((p) => ({ value: p.id, label: p.name }))]} />
              </Field>
            )}
          </>
        )}
        {(t.type === 'income' || t.type === 'expense') && (
          <Field label={t.type === 'income' ? 'Auftraggeber' : 'Empfänger'} className="col-span-2">
            <TextInput value={t.counterparty ?? ''} onChange={(counterparty) => set({ counterparty })} placeholder="z. B. REWE, Vermieter" />
          </Field>
        )}
        <Field label="Notiz" className="col-span-2">
          <TextInput value={t.note ?? ''} onChange={(note) => set({ note })} />
        </Field>
      </div>
      {(t.type === 'income' || t.type === 'expense') && t.counterparty && t.category && (
        <div className="mt-3">
          <Toggle checked={learn} onChange={setLearn} label="Als Regel merken" hint={`Künftige Importe mit „${t.counterparty.slice(0, 40)}“ automatisch so kategorisieren.`} />
        </div>
      )}
      {t.type === 'transfer' && <Note className="mt-3">Umbuchungen zwischen eigenen Konten zählen nie als Einnahme oder Ausgabe.</Note>}
      {anchorWarn.length > 0 && (
        <Note tone="warn" className="mt-3">
          Liegt vor dem bestätigten Kontostand vom {fmtDate(anchorWarn[0].d)} ({accLabel(db, anchorWarn[0].id)}). Die Buchung erscheint in Auswertungen und Historie, verändert den aktuellen Saldo aber nicht – der bestätigte Stand gilt.
        </Note>
      )}
      {initial.importSource && <div className="mt-3 text-xs text-faint">Importiert aus: {initial.importSource}</div>}
    </Sheet>
  )
}

// ---- balance update -------------------------------------------------------------------------
export function BalanceSheet({ accountId, onClose }: { accountId: ID | null; onClose: () => void }) {
  const db = useDB()
  const acc = db.accounts.find((a) => a.id === accountId)
  const L = ledgerOf(db)
  const [date, setDate] = useState(today())
  const current = acc ? L.accountValue(acc.id, date) : 0
  const [value, setValue] = useState<number | null>(null)
  if (!acc) return null
  const shown = acc.kind === 'liability' ? -current : current
  const save = () => {
    if (value === null) return
    update((d) => {
      const prev = d.anchors.find((a) => a.accountId === acc.id && a.date === date)
      d.anchors = d.anchors.filter((a) => a !== prev)
      d.anchors.push({ id: uid('anc-'), accountId: acc.id, date, value: round2(value), source: prev?.source === 'setup' ? 'setup' : 'manual' })
      const a = d.accounts.find((x) => x.id === acc.id)
      if (a) {
        a.lastSyncAt = new Date().toISOString()
        a.lastSyncError = undefined
      }
    })
    toast('Kontostand aktualisiert')
    onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Kontostand · ${acc.institution} ${acc.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" disabled={value === null} onClick={save}>
            Bestätigen
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="text-sm text-muted">
          Aktuell berechnet: <span className="num text-ink">{fmtEUR(shown)}</span>
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <Field label="Stand am (Tagesende)">
            <DateInput value={date} onChange={setDate} />
          </Field>
          <Field label={acc.kind === 'liability' ? 'Offener Betrag' : 'Kontostand laut Bank'}>
            <MoneyInput value={value} onChange={setValue} allowNegative={acc.kind !== 'liability'} autoFocus />
          </Field>
        </div>
        {value !== null && Math.abs(value - shown) > 0.004 && (
          <Note>
            Differenz zur Berechnung: <span className="num">{fmtEUR(value - shown)}</span>. Sie wird in der Vermögensentwicklung als „Sonstige Veränderung“ ausgewiesen (z. B. nicht erfasste Buchungen).
          </Note>
        )}
        <p className="text-xs leading-relaxed text-faint">Der bestätigte Stand gilt ab diesem Tag; spätere Buchungen werden darauf addiert. So bleibt der Saldo korrekt, egal ob du jede Buchung erfasst oder nur gelegentlich den Stand aktualisierst.</p>
      </div>
    </Sheet>
  )
}

// ---- valuation update -----------------------------------------------------------------------
export function ValuationSheet({ positionId, onClose }: { positionId: ID | null; onClose: () => void }) {
  const db = useDB()
  const p = db.positions.find((x) => x.id === positionId)
  const L = ledgerOf(db)
  const [date, setDate] = useState(today())
  const [mode, setMode] = useState<'value' | 'price'>('value')
  const [value, setValue] = useState<number | null>(null)
  const [price, setPrice] = useState<number | null>(null)
  const shares = useMemo(() => (p ? (p.openingShares ?? 0) + L.positionShares(p.id, date) : 0), [p, L, date])
  if (!p) return null
  const current = L.positionValue(p.id, date)
  const computed = mode === 'price' ? (price !== null && shares > 0 ? round2(price * shares) : null) : value
  const save = () => {
    if (computed === null) return
    update((d) => {
      const prev = d.valuations.find((v) => v.positionId === p.id && v.date === date)
      d.valuations = d.valuations.filter((v) => v !== prev)
      d.valuations.push({ id: uid('val-'), positionId: p.id, date, value: computed, price: mode === 'price' ? (price ?? undefined) : shares > 0 ? round2(computed / shares) : undefined, source: prev?.source === 'setup' ? 'setup' : 'manual' })
      const a = d.accounts.find((x) => x.id === p.accountId)
      if (a) a.lastSyncAt = new Date().toISOString()
    })
    toast('Depotwert aktualisiert')
    onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Wert aktualisieren · ${p.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" disabled={computed === null} onClick={save}>
            Speichern
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="text-sm text-muted">
          Bisheriger Wert: <span className="num text-ink">{fmtEUR(current)}</span>
          {shares > 0 && <> · {shares.toLocaleString('de-DE', { maximumFractionDigits: 6 })} Anteile erfasst</>}
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          <Field label="Stichtag">
            <DateInput value={date} onChange={setDate} />
          </Field>
          <Field label="Eingabe">
            <Select value={mode} onChange={setMode} options={[{ value: 'value', label: 'Gesamtwert' }, { value: 'price', label: 'Kurs je Anteil' }]} />
          </Field>
          {mode === 'value' ? (
            <Field label="Depotwert der Position" className="col-span-2">
              <MoneyInput value={value} onChange={setValue} autoFocus />
            </Field>
          ) : (
            <Field label="Kurs" className="col-span-2" hint={shares > 0 ? (computed !== null ? `= ${fmtEUR(computed)}` : undefined) : 'Kurs-Eingabe braucht erfasste Anteile (bei Käufen „Anteile“ eintragen).'}>
              <MoneyInput value={price} onChange={setPrice} autoFocus />
            </Field>
          )}
        </div>
        <p className="text-xs leading-relaxed text-faint">Kurse werden bewusst manuell gepflegt – es gibt keine kostenlose, zuverlässige Kurs-API ohne Drittanbieter-Übertragung. Käufe nach dem Stichtag werden automatisch hinzugerechnet.</p>
      </div>
    </Sheet>
  )
}
