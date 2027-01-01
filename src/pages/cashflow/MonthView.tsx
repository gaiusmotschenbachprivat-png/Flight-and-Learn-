// "Monat": one window with every income and every expense of a month side by side – what was booked
// and what is still coming from the regular entries – plus the month's result.
import { useMemo, useState } from 'react'
import type { FixedCost, IncomeSource, Transaction } from '../../db/schema'
import { useDB } from '../../db/store'
import { addMonthKey, monthKey, today, type MonthKey } from '../../lib/dates'
import { fmtDate, fmtMonth, round2 } from '../../lib/format'
import { SAVE_ROWS, tableRowOf } from '../../domain/budget'
import { bookingDate, dueInMonth } from '../../domain/recurring'
import { TX_LABEL } from '../../domain/labels'
import { blankTx } from '../../ui/forms'
import { openQuickExpense, openQuickIncome } from '../../ui/quick'
import { go } from '../../ui/router'
import { Button, Card, Money, cx } from '../../ui/kit'

type TxDraft = ReturnType<typeof blankTx>
const INCOME_TYPES = new Set(['income', 'interest', 'dividend'])
const SAVE_IDS = new Set<string>(SAVE_ROWS.map((r) => r.id))

interface Line {
  key: string
  date: string
  title: string
  sub: string
  amount: number
  regular: boolean
  planned: boolean
  tx?: Transaction
}

/** Regular entries due in month k that are not booked yet (shown as "kommt noch"). */
function upcoming(list: (FixedCost | IncomeSource)[], booked: Transaction[], k: MonthKey, catName: (id: string) => string): Line[] {
  if (k < monthKey(today())) return []
  return list
    .filter((x) => x.active && dueInMonth(x, k))
    .filter((x) => !booked.some((t) => t.recurringId === x.id))
    .filter((x) => !(x.autoBook && x.bookedThrough && x.bookedThrough >= k))
    .map((x) => ({ key: 'p-' + x.id, date: bookingDate(k, x.dayOfMonth ?? 1), title: x.name, sub: `${catName(x.categoryId)} · ${x.autoBook ? 'wird automatisch gebucht' : 'geplant'}`, amount: x.amount, regular: true, planned: true }))
}

function List({ lines, tone, empty, onEdit }: { lines: Line[]; tone: 'pos' | 'ink'; empty: string; onEdit: (t: Transaction) => void }) {
  if (!lines.length) return <div className="rounded-xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">{empty}</div>
  return (
    <div>
      {lines.map((l) => (
        <button
          key={l.key}
          disabled={!l.tx}
          onClick={() => l.tx && onEdit(l.tx)}
          className={cx('flex w-full items-center gap-3 border-t border-line py-2.5 text-left first:border-t-0', l.tx ? 'hover:bg-surface-2/40' : 'cursor-default', l.planned && 'opacity-60')}
        >
          <span className="num w-11 shrink-0 text-[12px] text-faint">{fmtDate(l.date).slice(0, 6)}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-sm text-ink">
              {l.regular && <span className="text-gold" title="regelmäßig">↻</span>}
              <span className="truncate">{l.title}</span>
            </span>
            <span className="block truncate text-[11.5px] text-faint">{l.planned ? `kommt noch · ${l.sub}` : l.sub}</span>
          </span>
          <Money v={l.amount} className={cx('shrink-0 text-sm', tone === 'pos' ? 'text-pos' : 'text-ink', l.planned && 'italic')} />
        </button>
      ))}
    </div>
  )
}

export default function MonthView({ onEditTx }: { onEditTx: (t: TxDraft) => void }) {
  const db = useDB()
  const [k, setK] = useState<MonthKey>(monthKey(today()))
  const catName = (id?: string) => db.categories.find((c) => c.id === id)?.name ?? SAVE_ROWS.find((r) => r.id === id)?.name ?? ''
  const accName = (id?: string) => db.accounts.find((a) => a.id === id)?.name ?? ''

  const data = useMemo(() => {
    const inMonth = db.transactions.filter((t) => monthKey(t.date) === k)
    const sort = (a: Line, b: Line) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)
    const incomeTx = inMonth.filter((t) => INCOME_TYPES.has(t.type))
    const expenseTx = inMonth.filter((t) => { const r = tableRowOf(db, t); return r && !SAVE_IDS.has(r) })
    const saveTx = inMonth.filter((t) => { const r = tableRowOf(db, t); return r && SAVE_IDS.has(r) })
    const toLine = (t: Transaction, row?: string | null): Line => ({
      key: t.id,
      date: t.date,
      title: t.counterparty || t.note || catName(row ?? t.category) || TX_LABEL[t.type],
      sub: [catName(row ?? t.category) || TX_LABEL[t.type], accName(t.accountId)].filter(Boolean).join(' · '),
      amount: t.amount + (t.type === 'buy' ? (t.fee ?? 0) : 0),
      regular: !!t.recurringId,
      planned: false,
      tx: t,
    })
    const incomes = incomeTx.map((t) => toLine(t))
    const expenses = expenseTx.map((t) => toLine(t, tableRowOf(db, t)))
    const saves = saveTx.map((t) => toLine(t, tableRowOf(db, t)))
    const incUp = upcoming(db.incomes, incomeTx, k, catName)
    const expUp = upcoming(db.fixedCosts, expenseTx, k, catName)
    const sum = (l: Line[]) => round2(l.reduce((s, x) => s + x.amount, 0))
    return {
      incomes: [...incUp.sort(sort), ...incomes.sort(sort)],
      expenses: [...expUp.sort(sort), ...expenses.sort(sort)],
      saves: saves.sort(sort),
      inSum: sum(incomes),
      outSum: sum(expenses),
      saveSum: sum(saves),
      inUp: sum(incUp),
      outUp: sum(expUp),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, k])

  const result = round2(data.inSum - data.outSum)
  const forecast = round2(data.inSum + data.inUp - data.outSum - data.outUp)
  const edit = (t: Transaction) => onEditTx({ ...t })

  return (
    <div className="space-y-5 md:space-y-6">
      <Card>
        <div className="flex items-center justify-between gap-2">
          <Button size="sm" variant="ghost" aria-label="Vormonat" onClick={() => setK(addMonthKey(k, -1))}>‹</Button>
          <div className="text-center">
            <div className="text-[15px] font-semibold text-ink">{fmtMonth(k)}</div>
            {k !== monthKey(today()) && <button className="text-xs text-muted underline-offset-2 hover:underline" onClick={() => setK(monthKey(today()))}>zum aktuellen Monat</button>}
          </div>
          <Button size="sm" variant="ghost" aria-label="Nächster Monat" onClick={() => setK(addMonthKey(k, 1))}>›</Button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-pos/10 px-2 py-3">
            <div className="text-[11px] uppercase tracking-[0.06em] text-muted">Einnahmen</div>
            <Money v={data.inSum} className="num mt-0.5 block text-[15px] font-semibold sm:text-[17px] text-pos" />
          </div>
          <div className="rounded-xl bg-surface-2 px-2 py-3">
            <div className="text-[11px] uppercase tracking-[0.06em] text-muted">Ausgaben</div>
            <Money v={data.outSum} className="num mt-0.5 block text-[15px] font-semibold sm:text-[17px]" />
          </div>
          <div className={cx('rounded-xl px-2 py-3', result < 0 ? 'bg-neg/10' : 'bg-gold/10')}>
            <div className="text-[11px] uppercase tracking-[0.06em] text-muted">Übrig</div>
            <Money v={result} className={cx('num mt-0.5 block text-[15px] font-semibold sm:text-[17px]', result < 0 ? 'text-neg' : 'text-gold-soft')} />
          </div>
        </div>
        {(data.inUp > 0 || data.outUp > 0) && (
          <p className="mt-3 text-center text-xs text-faint">
            Mit allem, was diesen Monat noch kommt (<span className="text-pos">+<Money v={data.inUp} /></span> / −<Money v={data.outUp} />), bleiben voraussichtlich <Money v={forecast} className={forecast < 0 ? 'text-neg' : 'text-ink-2'} /> übrig.
          </p>
        )}
        {data.saveSum > 0 && <p className="mt-2 text-center text-xs text-faint">Zusätzlich gespart & investiert: <Money v={data.saveSum} className="text-pos" /> (zählt nicht als Ausgabe)</p>}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 md:gap-6">
        <Card title="Einnahmen" sub={`${data.incomes.filter((l) => !l.planned).length} Eingänge`} action={<Button size="sm" variant="primary" onClick={() => openQuickIncome({ date: k === monthKey(today()) ? today() : `${k}-01` })}>+ Einnahme</Button>}>
          <List lines={data.incomes} tone="pos" empty="In diesem Monat noch keine Einnahmen." onEdit={edit} />
          <div className="mt-1 flex justify-between border-t border-line-strong pt-3 text-sm">
            <span className="text-muted">Summe</span>
            <Money v={data.inSum} className="font-semibold text-pos" />
          </div>
        </Card>
        <Card title="Ausgaben" sub={`${data.expenses.filter((l) => !l.planned).length} Ausgaben`} action={<Button size="sm" variant="primary" onClick={() => openQuickExpense({ date: k === monthKey(today()) ? today() : `${k}-01` })}>+ Ausgabe</Button>}>
          <List lines={data.expenses} tone="ink" empty="In diesem Monat noch keine Ausgaben." onEdit={edit} />
          <div className="mt-1 flex justify-between border-t border-line-strong pt-3 text-sm">
            <span className="text-muted">Summe</span>
            <Money v={data.outSum} className="font-semibold" />
          </div>
        </Card>
      </div>

      {data.saves.length > 0 && (
        <Card title="Gespart & investiert" sub="Umbuchungen aufs Cash-Konto und Wertpapierkäufe">
          <List lines={data.saves} tone="pos" empty="" onEdit={edit} />
        </Card>
      )}

      <button onClick={() => go('cashflow', 'regelmaessig')} className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3 text-left hover:border-line-strong">
        <span>
          <span className="block text-sm text-ink"><span className="text-gold">↻</span> Regelmäßige Einnahmen & Ausgaben</span>
          <span className="block text-xs text-faint">BAföG, Gehalt, Miete, Abos … einmal anlegen – mit Tag und Rhythmus</span>
        </span>
        <span className="text-faint">›</span>
      </button>
    </div>
  )
}
