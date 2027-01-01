// Quick expense entry, reachable from everywhere (top bar, overview, expense table).
import { useState, useSyncExternalStore } from 'react'
import type { ID } from '../db/schema'
import { update, useDB } from '../db/store'
import { monthKey, today } from '../lib/dates'
import { round2 } from '../lib/format'
import { uid } from '../lib/id'
import { isDepot } from '../domain/ledger'
import { Button, DateInput, Field, MoneyInput, Select, Sheet, TextInput, cx, toast } from './kit'
import { runRecurring } from '../db/store'

export interface QuickDraft {
  kind?: 'expense' | 'income'
  /** start with "Jeden Monat" selected */
  monthly?: boolean
  categoryId?: ID
  date?: string
}

let current: QuickDraft | null = null
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function openQuickExpense(d: QuickDraft = {}) {
  current = { ...d }
  seq++
  emit()
}
export const openQuickIncome = (d: Omit<QuickDraft, 'kind'> = {}) => openQuickExpense({ ...d, kind: 'income' })
const closeQuick = () => {
  current = null
  emit()
}

/** Rendered once in the shell. */
export function QuickExpenseHost() {
  const draft = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
  )
  if (!draft) return null
  return <QuickExpense key={seq} draft={draft} onClose={closeQuick} />
}

function QuickExpense({ draft, onClose }: { draft: QuickDraft; onClose: () => void }) {
  const db = useDB()
  const accounts = db.accounts.filter((a) => !a.archived && !isDepot(a) && a.kind !== 'liability')
  const income = draft.kind === 'income'
  const cats = db.categories.filter((c) => c.kind === (income ? 'income' : 'expense'))
  const [amount, setAmount] = useState<number | null>(null)
  const [date, setDate] = useState(draft.date ?? today())
  const [note, setNote] = useState('')
  const [categoryId, setCategoryId] = useState(draft.categoryId ?? '')
  const [monthly, setMonthly] = useState(!!draft.monthly)
  const [accountId, setAccountId] = useState(accounts.find((a) => a.kind === 'checking')?.id ?? accounts[0]?.id ?? '')
  const ok = !!amount && amount > 0 && !!accountId && !!date && !!categoryId
  const save = (again: boolean) => {
    if (!ok) return
    const catLabel = cats.find((c) => c.id === categoryId)?.name ?? ''
    const name = note.trim() || catLabel
    const type = income ? 'income' : 'expense'
    update((d) => {
      let recurringId: string | undefined
      if (monthly) {
        const list = (income ? d.incomes : d.fixedCosts) as { id: string; name: string; amount: number; categoryId: string }[]
        const same = list.find((f) => f.categoryId === categoryId && (Math.abs(f.amount - round2(amount!)) < 0.01 || f.name.trim().toLowerCase() === name.toLowerCase()))
        const v = { name, amount: round2(amount!), categoryId, accountId, active: true, autoBook: true, every: 1, startMonth: monthKey(date), dayOfMonth: Number(date.slice(8, 10)), bookedThrough: monthKey(date) }
        // the same entry already exists (e.g. "Miete") → update it instead of creating a duplicate
        if (same) Object.assign(same, v)
        else list.push({ id: uid(income ? 'inc-' : 'fix-'), ...v })
        recurringId = same?.id ?? list[list.length - 1].id
      }
      d.transactions.push({ id: uid('tx-'), type, date, amount: round2(amount!), accountId, category: categoryId, note: monthly ? undefined : note.trim() || undefined, counterparty: monthly ? name : undefined, recurringId, createdAt: new Date().toISOString() })
    })
    const caught = monthly ? runRecurring().length : 0
    toast(monthly ? `„${name}“ kommt jetzt jeden Monat am ${Number(date.slice(8, 10))}.${caught ? ` (+${caught} nachgetragen)` : ''}` : `${income ? 'Einnahme' : 'Ausgabe'} eingetragen: ${name}`)
    if (again) {
      setAmount(null)
      setNote('')
      setMonthly(false)
    } else onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={income ? (monthly ? 'Monatliche Einnahme' : 'Einnahme eintragen') : monthly ? 'Monatliche Ausgabe' : 'Ausgabe eintragen'}
      footer={
        <>
          <Button variant="ghost" onClick={() => save(true)} disabled={!ok}>
            Speichern & weitere
          </Button>
          <Button variant="primary" onClick={() => save(false)} disabled={!ok}>
            Speichern
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          save(false)
        }}
      >
        {(
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2/60 p-1" role="radiogroup" aria-label="Wie oft?">
            {[false, true].map((m) => (
              <button key={String(m)} type="button" role="radio" aria-checked={monthly === m} onClick={() => setMonthly(m)} className={cx('h-9 rounded-lg text-[13.5px] font-medium transition-colors', monthly === m ? 'bg-surface-3 text-ink shadow-sm' : 'text-muted hover:text-ink')}>
                {m ? '↻ Jeden Monat' : 'Einmalig'}
              </button>
            ))}
          </div>
        )}
        <Field label={monthly ? 'Betrag pro Monat' : 'Betrag'}>
          <MoneyInput value={amount} onChange={setAmount} autoFocus />
        </Field>
        <div>
          <div className="mb-1.5 text-[12.5px] font-medium text-muted">Kategorie{!categoryId && <span className="text-gold-soft"> – bitte wählen</span>}</div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kategorie">
            {cats.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={categoryId === c.id}
                onClick={() => setCategoryId(c.id)}
                className={cx('flex h-9 items-center gap-2 rounded-full border px-3 text-[13px] transition-colors', categoryId === c.id ? 'border-gold/70 bg-gold/15 text-ink' : 'border-line text-ink-2 hover:border-line-strong')}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                {c.name}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={monthly ? 'Erste Buchung am' : 'Datum'}>
            <DateInput value={date} onChange={setDate} />
          </Field>
          <Field label={income ? 'Auf Konto' : 'Bezahlt von'}>
            <Select value={accountId} onChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
        </div>
        <Field label={monthly ? (income ? 'Name (z. B. BAföG, Gehalt)' : 'Name (z. B. Miete, Netflix)') : income ? 'Von wem / wofür (optional)' : 'Wofür / Wo (optional)'}>
          <TextInput value={note} onChange={setNote} placeholder={income ? 'z. B. Nebenjob, Geschenk, Rückzahlung' : 'z. B. Rewe, Tanken, Netflix'} />
        </Field>
        {monthly && (
          <div className="rounded-xl border border-gold/30 bg-gold/5 px-3 py-2.5 text-[12.5px] text-ink-2">
            Wird ab jetzt <b>jeden Monat am {Number(date.slice(8, 10))}.</b> automatisch eingetragen (Tag = gewähltes Datum). Ändern oder stoppen unter Einnahmen & Ausgaben › Regelmäßig.
          </div>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  )
}
