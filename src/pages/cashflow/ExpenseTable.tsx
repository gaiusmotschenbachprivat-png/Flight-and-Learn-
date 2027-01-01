// Expense table: one row per category, enter what was spent, see the month or the whole year at a glance.
// Entries are ordinary bookings, so they count everywhere else (overview, budget, analysis, balances).
import { Fragment, useMemo, useState } from 'react'
import type { ID, Transaction, WealthDB } from '../../db/schema'
import { update, useDB } from '../../db/store'
import { addMonthKey, monthEnd, monthKey, monthRange, today, type MonthKey } from '../../lib/dates'
import { fmtDate, fmtMonth, fmtMonthShort, round2 } from '../../lib/format'
import { uid } from '../../lib/id'
import { expenseTable, SAVE_ROWS } from '../../domain/budget'
import { isDepot } from '../../domain/ledger'
import { blankTx } from '../../ui/forms'
import { Button, Card, DateInput, Field, Money, MoneyInput, Progress, Segmented, Select, Sheet, TextInput, cx, toast, useConfirm } from '../../ui/kit'

type TxDraft = ReturnType<typeof blankTx>

const NEW_COLORS = ['#c9a96e', '#7fb49a', '#8c9fd1', '#d09a73', '#b98ab3', '#6fb2b8', '#c78f8f', '#a7b86f', '#7fa0c9', '#9b9488']

function MonthNav({ value, onChange, year }: { value: MonthKey; onChange: (k: MonthKey) => void; year: boolean }) {
  const step = year ? 12 : 1
  return (
    <div className="flex items-center gap-1">
      <Button size="sm" variant="ghost" aria-label="Zurück" onClick={() => onChange(addMonthKey(value, -step))}>
        ‹
      </Button>
      <span className="min-w-[120px] text-center text-sm font-medium">{year ? value.slice(0, 4) : fmtMonth(value)}</span>
      <Button size="sm" variant="ghost" aria-label="Weiter" onClick={() => onChange(addMonthKey(value, step))}>
        ›
      </Button>
    </div>
  )
}

/** Default date for a new entry in month k: today in the current month, otherwise the month's last day. */
function defaultDate(k: MonthKey): string {
  const t = today()
  if (monthKey(t) === k) return t
  return k < monthKey(t) ? monthEnd(k) : `${k}-01`
}

const spendAccounts = (db: WealthDB) => db.accounts.filter((a) => !a.archived && !isDepot(a) && a.kind !== 'liability')

export default function ExpenseTable({ onEditTx }: { onEditTx: (t: TxDraft) => void }) {
  const db = useDB()
  const confirm = useConfirm()
  const [mode, setMode] = useState<'month' | 'year'>('month')
  const [k, setK] = useState<MonthKey>(monthKey(today()))
  const [open, setOpen] = useState<string | null>(null)
  const [quick, setQuick] = useState<{ categoryId: ID; date: string } | null>(null)
  const [newCat, setNewCat] = useState(false)

  const months = useMemo(() => (mode === 'year' ? monthRange(`${k.slice(0, 4)}-01`, `${k.slice(0, 4)}-12`) : [k]), [mode, k])
  const table = useMemo(() => expenseTable(db, months), [db, months])
  const cats = db.categories.filter((c) => c.kind === 'expense')
  const catName = (id: string) => db.categories.find((c) => c.id === id)?.name ?? SAVE_ROWS.find((r) => r.id === id)?.name ?? '—'

  const addFor = (rowId: string, month: MonthKey = k) => {
    const date = defaultDate(month)
    if (rowId === 'row-invest') return onEditTx({ ...blankTx(db, 'buy'), date })
    if (rowId === 'row-save') {
      const from = db.accounts.find((a) => !a.archived && a.kind === 'checking')
      const to = db.accounts.find((a) => !a.archived && a.kind === 'cash')
      return onEditTx({ ...blankTx(db, 'transfer', from?.id), toAccountId: to?.id, date })
    }
    setQuick({ categoryId: rowId, date })
  }
  const remove = (t: Transaction) =>
    confirm.ask(`Eintrag „${t.note || t.counterparty || catName(t.category ?? '')}“ über ${t.amount.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} löschen?`, () => {
      update((d) => void (d.transactions = d.transactions.filter((x) => x.id !== t.id)))
      toast('Eintrag gelöscht')
    })

  const monthTotal = table.monthExpenses(k)
  const monthPlan = round2(cats.reduce((s, c) => s + (table.plan[c.id] ?? 0), 0))
  const yearTotal = round2(months.reduce((s, m) => s + table.monthExpenses(m), 0))
  const passed = months.filter((m) => m <= monthKey(today())).length || 1

  const Row = ({ id, name, color, save }: { id: string; name: string; color?: string; save?: boolean }) => {
    const spent = table.cells[id]?.[k] ?? 0
    const plan = save ? 0 : (table.plan[id] ?? 0)
    const list = table.items[id]?.[k] ?? []
    const isOpen = open === id
    const over = plan > 0 && spent > plan
    return (
      <div className="border-b border-line last:border-b-0">
        <div className="flex items-center gap-3 py-2.5">
          <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpen(isOpen ? null : id)} aria-expanded={isOpen}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color ?? (id === 'row-invest' ? '#2fae78' : '#4d8fe0') }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-ink">{name}</span>
              <span className="block text-[11.5px] text-faint">
                {list.length ? `${list.length} ${list.length === 1 ? 'Eintrag' : 'Einträge'}` : 'Keine Einträge'}
                {plan > 0 && (
                  <>
                    {' · '}Plan <Money v={plan} />
                  </>
                )}
              </span>
              {plan > 0 && <Progress value={Math.min(1, spent / plan)} tone={over ? 'neg' : 'gold'} className="mt-1.5 max-w-[220px]" />}
            </span>
            <span className={cx('num shrink-0 text-right text-sm', spent ? (over ? 'text-neg' : 'text-ink') : 'text-faint')}>
              <Money v={spent} />
            </span>
          </button>
          <button onClick={() => addFor(id)} aria-label={`${name}: Eintrag hinzufügen`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-lg leading-none text-gold hover:bg-surface-2">
            +
          </button>
        </div>
        {isOpen && (
          <div className="mb-3 ml-5 space-y-1 rounded-xl bg-surface-2/60 p-2">
            {list.length === 0 && <div className="px-2 py-1.5 text-[13px] text-faint">Noch nichts eingetragen.</div>}
            {list.map((t) => (
              <div key={t.id} className="flex items-center gap-1 rounded-lg text-[13px] hover:bg-surface-3/60">
                <button className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left" onClick={() => onEditTx({ ...t })} aria-label="Eintrag bearbeiten">
                  <span className="num w-[70px] shrink-0 text-faint">{fmtDate(t.date)}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-2">{t.note || t.counterparty || '—'}</span>
                  <span className="num shrink-0 text-ink">
                    <Money v={t.amount + (t.type === 'buy' ? (t.fee ?? 0) : 0)} />
                  </span>
                </button>
                <button className="flex h-8 w-8 shrink-0 items-center justify-center text-muted hover:text-neg" onClick={() => remove(t)} aria-label="Eintrag löschen">
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'month', label: 'Monat' }, { value: 'year', label: 'Jahr' }]} />
        <MonthNav value={k} onChange={setK} year={mode === 'year'} />
      </div>

      {mode === 'month' ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
            <Card>
              <div className="text-[11.5px] uppercase tracking-[0.06em] text-faint">Ausgaben {fmtMonth(k)}</div>
              <div className="num mt-1 text-xl font-semibold"><Money v={monthTotal} /></div>
              {monthPlan > 0 && <div className="mt-0.5 text-xs text-faint">Plan <Money v={monthPlan} /></div>}
            </Card>
            <Card>
              <div className="text-[11.5px] uppercase tracking-[0.06em] text-faint">{monthPlan >= monthTotal ? 'Noch übrig' : 'Über Plan'}</div>
              <div className={cx('num mt-1 text-xl font-semibold', monthPlan < monthTotal && 'text-neg')}><Money v={Math.abs(monthPlan - monthTotal)} /></div>
              <div className="mt-0.5 text-xs text-faint">Budgets + Fixkosten</div>
            </Card>
            <Card className="col-span-2 md:col-span-1">
              <div className="text-[11.5px] uppercase tracking-[0.06em] text-faint">Gespart & investiert</div>
              <div className="num mt-1 text-xl font-semibold text-pos"><Money v={table.monthSaved(k)} /></div>
              <div className="mt-0.5 text-xs text-faint">zählt nicht als Ausgabe</div>
            </Card>
          </div>

          <Card title="Ausgaben nach Kategorie" sub="Auf + tippen, um etwas einzutragen. Auf eine Zeile tippen, um die Einträge zu sehen – und auf einen Eintrag, um ihn zu ändern." action={<Button size="sm" variant="ghost" onClick={() => setNewCat(true)}>+ Kategorie</Button>}>
            <div>
              {cats.map((c) => (
                <Row key={c.id} id={c.id} name={c.name} color={c.color} />
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-line-strong pt-3 text-sm font-semibold">
              <span>Summe Ausgaben</span>
              <span className="num"><Money v={monthTotal} /></span>
            </div>
          </Card>

          <Card title="Sparen & Investieren" sub="Geld, das du zur Seite legst – getrennt von den Ausgaben.">
            <div>
              {SAVE_ROWS.map((r) => (
                <Row key={r.id} id={r.id} name={r.name} save />
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-line-strong pt-3 text-sm font-semibold">
              <span>Summe</span>
              <span className="num text-pos"><Money v={table.monthSaved(k)} /></span>
            </div>
          </Card>
        </>
      ) : (
        <Card title={`Jahresübersicht ${k.slice(0, 4)}`} sub={<>Summe <Money v={yearTotal} /> · Ø <Money v={yearTotal / passed} /> pro Monat ({passed} {passed === 1 ? 'Monat' : 'Monate'}). Auf einen Betrag tippen, um den Monat zu öffnen.</>}>
          <YearGrid
            rows={[...cats.map((c) => ({ id: c.id, name: c.name, color: c.color })), ...SAVE_ROWS.map((r) => ({ id: r.id, name: r.name, color: r.id === 'row-invest' ? '#2fae78' : '#4d8fe0', save: true }))]}
            months={months}
            table={table}
            passed={passed}
            onPick={(m) => {
              setK(m)
              setMode('month')
            }}
          />
        </Card>
      )}

      <QuickExpense key={quick ? `${quick.categoryId}-${quick.date}` : 'none'} draft={quick} onClose={() => setQuick(null)} />
      <NewCategory open={newCat} onClose={() => setNewCat(false)} />
      {confirm.ui}
    </div>
  )
}

function YearGrid({ rows, months, table, passed, onPick }: { rows: { id: string; name: string; color: string; save?: boolean }[]; months: MonthKey[]; table: ReturnType<typeof expenseTable>; passed: number; onPick: (m: MonthKey) => void }) {
  const cell = 'num whitespace-nowrap px-2 py-2 text-right'
  const sticky = 'sticky left-0 z-10 bg-surface'
  const line = (label: string, get: (m: MonthKey) => number, strong?: boolean) => {
    const total = round2(months.reduce((s, m) => s + get(m), 0))
    return (
      <tr className={cx('border-t border-line-strong', strong && 'font-semibold')}>
        <td className={cx(sticky, 'py-2 pr-3 text-left')}>{label}</td>
        {months.map((m) => (
          <td key={m} className={cell}>{get(m) ? <Money v={get(m)} whole /> : <span className="text-faint">–</span>}</td>
        ))}
        <td className={cell}><Money v={total} whole /></td>
        <td className={cell}><Money v={total / passed} whole /></td>
      </tr>
    )
  }
  return (
    <div className="-mx-4 overflow-x-auto px-4 scrollbar-thin sm:mx-0 sm:px-0">
      <table className="w-full min-w-[980px] border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line text-[11px] uppercase tracking-[0.06em] text-faint">
            <th className={cx(sticky, 'py-2 pr-3 text-left font-medium')}>Kategorie</th>
            {months.map((m) => (
              <th key={m} className="px-2 py-2 text-right font-medium">{fmtMonthShort(m).split(' ')[0]}</th>
            ))}
            <th className="px-2 py-2 text-right font-medium">Summe</th>
            <th className="px-2 py-2 text-right font-medium">Ø Monat</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <Fragment key={r.id}>
              {r.save && !rows[i - 1]?.save && line('Summe Ausgaben', (m) => table.monthExpenses(m), true)}
              <tr className="border-b border-line">
                <td className={cx(sticky, 'max-w-[180px] py-2 pr-3 text-left')}>
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} />
                    <span className="truncate text-ink-2">{r.name}</span>
                  </span>
                </td>
                {months.map((m) => {
                  const v = table.cells[r.id]?.[m] ?? 0
                  return (
                    <td key={m} className={cell}>
                      <button className={cx('rounded px-1 hover:bg-surface-2', v ? 'text-ink' : 'text-faint')} onClick={() => onPick(m)} aria-label={`${r.name} ${fmtMonth(m)} öffnen`}>
                        {v ? <Money v={v} whole /> : '–'}
                      </button>
                    </td>
                  )
                })}
                <td className={cx(cell, 'font-medium')}><Money v={table.rowTotal(r.id)} whole /></td>
                <td className={cx(cell, 'text-muted')}><Money v={table.rowTotal(r.id) / passed} whole /></td>
              </tr>
            </Fragment>
          ))}
          {line('Summe Sparen & Invest', (m) => table.monthSaved(m), true)}
        </tbody>
      </table>
    </div>
  )
}

function QuickExpense({ draft, onClose }: { draft: { categoryId: ID; date: string } | null; onClose: () => void }) {
  const db = useDB()
  const accounts = spendAccounts(db)
  const [amount, setAmount] = useState<number | null>(null)
  const [date, setDate] = useState(draft?.date ?? today())
  const [note, setNote] = useState('')
  const [categoryId, setCategoryId] = useState(draft?.categoryId ?? '')
  const [accountId, setAccountId] = useState(accounts.find((a) => a.kind === 'checking')?.id ?? accounts[0]?.id ?? '')
  if (!draft) return null
  const ok = !!amount && amount > 0 && !!accountId && !!date
  const save = (again: boolean) => {
    if (!ok) return
    update((d) =>
      void d.transactions.push({ id: uid('tx-'), type: 'expense', date, amount: round2(amount!), accountId, category: categoryId, note: note.trim() || undefined, createdAt: new Date().toISOString() }),
    )
    toast(`Eingetragen: ${db.categories.find((c) => c.id === categoryId)?.name ?? ''}`)
    if (again) {
      setAmount(null)
      setNote('')
    } else onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title="Ausgabe eintragen"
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
        className="space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault()
          save(false)
        }}
      >
        <Field label="Betrag">
          <MoneyInput value={amount} onChange={setAmount} autoFocus />
        </Field>
        <Field label="Kategorie">
          <Select value={categoryId} onChange={setCategoryId} options={db.categories.filter((c) => c.kind === 'expense').map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Datum">
            <DateInput value={date} onChange={setDate} />
          </Field>
          <Field label="Bezahlt von">
            <Select value={accountId} onChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
        </div>
        <Field label="Wofür / Wo (optional)">
          <TextInput value={note} onChange={setNote} placeholder="z. B. Rewe, Tanken, Netflix" />
        </Field>
        <p className="text-xs leading-relaxed text-faint">Der Eintrag wird als Ausgabe auf dem gewählten Konto gebucht und zählt in Übersicht, Budget und Kontostand mit.</p>
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  )
}

function NewCategory({ open, onClose }: { open: boolean; onClose: () => void }) {
  const db = useDB()
  const [name, setName] = useState('')
  const [budget, setBudget] = useState<number | null>(null)
  if (!open) return null
  const clash = db.categories.some((c) => c.name.toLowerCase() === name.trim().toLowerCase())
  const save = () => {
    const n = name.trim()
    if (!n || clash) return
    const id = uid('cat-')
    update((d) => {
      d.categories.push({ id, name: n, kind: 'expense', color: NEW_COLORS[d.categories.filter((c) => c.kind === 'expense').length % NEW_COLORS.length] })
      if (budget && budget > 0) d.budgets.push({ id: uid('bud-'), categoryId: id, amount: round2(budget) })
    })
    toast(`Kategorie „${n}“ angelegt`)
    setName('')
    setBudget(null)
    onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title="Neue Kategorie"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={!name.trim() || clash} onClick={save}>Anlegen</Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label="Name" error={clash ? 'Diese Kategorie gibt es schon.' : null}>
          <TextInput value={name} onChange={setName} autoFocus placeholder="z. B. Haustier, Geschenke" />
        </Field>
        <Field label="Monatliches Budget (optional)" hint="Wird in „Plan & Budget“ als variables Budget geführt.">
          <MoneyInput value={budget} onChange={setBudget} />
        </Field>
      </div>
    </Sheet>
  )
}
