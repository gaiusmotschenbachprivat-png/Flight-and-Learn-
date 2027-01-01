// Expense table: one row per category, enter what was spent, see the month or the whole year at a glance.
// Entries are ordinary bookings, so they count everywhere else (overview, budget, analysis, balances).
import { Fragment, useMemo, useState } from 'react'
import type { Transaction } from '../../db/schema'
import { update, useDB } from '../../db/store'
import { addMonthKey, monthEnd, monthKey, monthRange, today, type MonthKey } from '../../lib/dates'
import { fmtDate, fmtMonth, fmtMonthShort, round2 } from '../../lib/format'
import { uid } from '../../lib/id'
import { expenseTable, SAVE_ROWS } from '../../domain/budget'
import { blankTx } from '../../ui/forms'
import { openQuickExpense } from '../../ui/quick'
import { BudgetSheet } from '../../ui/budgetSheet'
import { go } from '../../ui/router'
import { Button, Card, Field, Money, MoneyInput, Progress, Segmented, Sheet, TextInput, cx, toast, useConfirm } from '../../ui/kit'

type TxDraft = ReturnType<typeof blankTx>

const NEW_COLORS = ['#c9a96e', '#7fb49a', '#8c9fd1', '#d09a73', '#b98ab3', '#6fb2b8', '#c78f8f', '#a7b86f', '#7fa0c9', '#9b9488']

function MonthNav({ value, onChange, year }: { value: MonthKey; onChange: (k: MonthKey) => void; year: boolean }) {
  const step = year ? 12 : 1
  return (
    <div className="flex items-center gap-1">
      <Button size="sm" variant="ghost" aria-label="Zurück" onClick={() => onChange(addMonthKey(value, -step))}>
        ‹
      </Button>
      <span className="min-w-[104px] text-center text-sm font-medium">{year ? value.slice(0, 4) : fmtMonth(value)}</span>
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

export default function ExpenseTable({ onEditTx }: { onEditTx: (t: TxDraft) => void }) {
  const db = useDB()
  const confirm = useConfirm()
  const [mode, setMode] = useState<'month' | 'year'>('month')
  const [k, setK] = useState<MonthKey>(monthKey(today()))
  const [open, setOpen] = useState<string | null>(null)
  const [newCat, setNewCat] = useState(false)
  const [budgetFor, setBudgetFor] = useState<string | null>(null)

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
    openQuickExpense({ categoryId: rowId, date })
  }
  const remove = (t: Transaction) =>
    confirm.ask(`Eintrag „${t.note || t.counterparty || catName(t.category ?? '')}“ über ${t.amount.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} löschen?${t.recurringId ? ' Die monatliche Buchung selbst läuft weiter (stoppen unter Budget › Fixkosten).' : ''}`, () => {
      update((d) => void (d.transactions = d.transactions.filter((x) => x.id !== t.id)))
      toast('Eintrag gelöscht')
    })

  const autoCount = db.fixedCosts.filter((f) => f.active && f.autoBook).length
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
    const budget = db.budgets.find((b) => b.categoryId === id)?.amount ?? 0
    const fixedHere = round2(db.fixedCosts.filter((f) => f.active && f.categoryId === id).reduce((a, f) => a + f.amount, 0))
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
                  <span className="min-w-0 flex-1 truncate text-ink-2">
                    {t.recurringId && <span className="mr-1 text-gold" title="Monatliche Buchung">↻</span>}
                    {t.note || t.counterparty || '—'}
                  </span>
                  <span className="num shrink-0 text-ink">
                    <Money v={t.amount + (t.type === 'buy' ? (t.fee ?? 0) : 0)} />
                  </span>
                </button>
                <button className="flex h-8 w-8 shrink-0 items-center justify-center text-muted hover:text-neg" onClick={() => remove(t)} aria-label="Eintrag löschen">
                  ✕
                </button>
              </div>
            ))}
            {!save && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-2 pt-2 text-[12.5px]">
                <span className="text-faint">
                  {budget ? <>Budget <Money v={budget} /> / Monat</> : 'Kein Budget festgelegt'}
                  {fixedHere > 0 && <> · Fixkosten <Money v={fixedHere} /></>}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setBudgetFor(id)}>
                  {budget ? 'Budget ändern' : '+ Budget festlegen'}
                </Button>
              </div>
            )}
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
          <Card>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-[11.5px] uppercase tracking-[0.06em] text-faint">Ausgegeben im {fmtMonth(k)}</div>
                <div className="num mt-1 text-2xl font-semibold"><Money v={monthTotal} /></div>
                <div className="text-xs text-faint">{monthPlan > 0 ? <>von <Money v={monthPlan} /> geplant</> : 'kein Budget geplant'}</div>
              </div>
              {monthPlan > 0 && (
                <div className="text-right">
                  <div className={cx('num text-lg font-semibold', monthPlan < monthTotal ? 'text-neg' : 'text-pos')}><Money v={Math.abs(monthPlan - monthTotal)} /></div>
                  <div className="text-xs text-faint">{monthPlan >= monthTotal ? 'noch übrig' : 'über Plan'}</div>
                </div>
              )}
            </div>
            {monthPlan > 0 && <Progress value={Math.min(1, monthTotal / monthPlan)} tone={monthPlan < monthTotal ? 'neg' : 'gold'} className="mt-3" />}
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[13px]">
              <span className="text-muted">Gespart & investiert <span className="text-faint">(keine Ausgabe)</span></span>
              <Money v={table.monthSaved(k)} className="font-medium text-pos" />
            </div>
          </Card>

          <Card title="Ausgaben nach Kategorie" sub="+ trägt etwas ein · Zeile antippen zeigt Einträge und Budget" action={<Button size="sm" variant="ghost" onClick={() => setNewCat(true)}>+ Kategorie</Button>}>
            <div>
              {cats.map((c) => (
                <Row key={c.id} id={c.id} name={c.name} color={c.color} />
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-line-strong pt-3 text-sm font-semibold">
              <span>Summe Ausgaben</span>
              <span className="num"><Money v={monthTotal} /></span>
            </div>
            <button className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-left text-[13px] hover:bg-surface-2" onClick={() => go('cashflow', 'plan')}>
              <span className="min-w-0">
                <span className="block text-ink-2"><span className="text-gold">↻</span> Monatliche Buchungen ({autoCount})</span>
                <span className="block truncate text-xs text-faint">{autoCount ? db.fixedCosts.filter((f) => f.active && f.autoBook).map((f) => f.name).join(', ') : 'Miete, Abos & Co. automatisch jeden Monat eintragen'}</span>
              </span>
              <span className="shrink-0 text-faint">Verwalten ›</span>
            </button>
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

      <NewCategory open={newCat} onClose={() => setNewCat(false)} />
      {budgetFor && <BudgetSheet categoryId={budgetFor} onClose={() => setBudgetFor(null)} />}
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
        <Field label="Monatliches Budget (optional)" hint="Lässt sich später jederzeit ändern.">
          <MoneyInput value={budget} onChange={setBudget} />
        </Field>
      </div>
    </Sheet>
  )
}
