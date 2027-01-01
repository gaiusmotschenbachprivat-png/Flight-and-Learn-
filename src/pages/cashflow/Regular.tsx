// "Regelmäßig": the user's own list of regular incomes and expenses – what, how much, when, from/to
// which account. Only entries made here count in the plan; nothing is pre-planned.
import { useState } from 'react'
import type { FixedCost, ID, IncomeSource } from '../../db/schema'
import { runRecurring, update, useDB } from '../../db/store'
import { SEED_IDS } from '../../db/defaults'
import { addMonthKey, monthKey, today } from '../../lib/dates'
import { fmtDate, fmtPct, round2 } from '../../lib/format'
import { uid } from '../../lib/id'
import { monthlyPlan } from '../../domain/budget'
import { isDepot } from '../../domain/ledger'
import { bookingDate, dueInMonth, initialBookedThrough, monthlyEquivalent, RHYTHMS, rhythmLabel } from '../../domain/recurring'
import { go } from '../../ui/router'
import { Badge, Button, Card, DateInput, Field, Grid, Money, MoneyInput, Row, Select, Sheet, TextInput, Toggle, cx, toast, useConfirm } from '../../ui/kit'

type Kind = 'income' | 'expense'
type Entry = (IncomeSource | FixedCost) & { kind: Kind }

/** Next date the entry is due (today or later), within two years. */
function nextDue(x: FixedCost | IncomeSource, from = today()): string | null {
  let m = monthKey(from)
  for (let i = 0; i < 26; i++, m = addMonthKey(m, 1)) {
    if (!dueInMonth(x, m)) continue
    if (x.autoBook && x.bookedThrough && m <= x.bookedThrough) continue
    const d = bookingDate(m, x.dayOfMonth ?? 1)
    if (d < from && !x.autoBook) continue
    return d
  }
  return null
}

function EntryRow({ e, seed, onClick }: { e: Entry; seed: boolean; onClick: () => void }) {
  const next = e.active ? nextDue(e) : null
  const every = e.every ?? 1
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between gap-3 border-t border-line py-3 text-left first:border-t-0 hover:bg-surface-2/40">
      <span className="min-w-0">
        <span className={cx('flex items-center gap-2 text-sm', e.active ? 'text-ink' : 'text-faint')}>
          <span className="truncate">{e.name}</span>
          {!e.active && <Badge tone="warn">pausiert</Badge>}
          {seed && <Badge>vorbelegt</Badge>}
        </span>
        <span className="block text-[11.5px] leading-snug text-faint">
          {rhythmLabel(e)}
          {e.autoBook && e.active ? <span className="text-gold"> · ↻ automatisch</span> : ''}
        </span>
        {next && <span className="block text-[11.5px] leading-snug text-muted">nächstes Mal {fmtDate(next)}</span>}
      </span>
      <span className="shrink-0 text-right">
        <Money v={e.amount} className={cx('text-sm', e.kind === 'income' ? 'text-pos' : 'text-ink', !e.active && 'text-faint line-through decoration-1')} />
        {every > 1 && <span className="block text-[11px] text-faint">≈ <Money v={monthlyEquivalent(e)} /> / Monat</span>}
      </span>
    </button>
  )
}

export default function Regular() {
  const db = useDB()
  const p = monthlyPlan(db)
  const confirm = useConfirm()
  const [edit, setEdit] = useState<Partial<Entry> & { kind: Kind } | null>(null)
  const seeds = db.settings.seedReviewed ? [] : [...db.incomes, ...db.fixedCosts, ...db.budgets].filter((x) => SEED_IDS.includes(x.id))
  const isSeed = (id: string) => seeds.some((s) => s.id === id)
  const incomes: Entry[] = db.incomes.map((i) => ({ ...i, kind: 'income' }))
  const expenses: Entry[] = db.fixedCosts.map((f) => ({ ...f, kind: 'expense' }))
  const sorted = (l: Entry[]) => [...l].sort((a, b) => Number(b.active) - Number(a.active) || (nextDue(a) ?? '9').localeCompare(nextDue(b) ?? '9'))
  const seedName = (x: { id: string }) => ('name' in x ? (x as { name: string }).name : `Budget ${db.categories.find((c) => c.id === (x as unknown as { categoryId: string }).categoryId)?.name ?? ''}`)

  return (
    <div className="space-y-5 md:space-y-6">
      {seeds.length > 0 && (
        <div className="rounded-[var(--radius-card)] border border-gold/40 bg-gold/5 p-4 text-[13.5px]">
          <div className="font-medium text-ink">Diese Einträge hat WEALTH am Anfang vorbelegt:</div>
          <div className="mt-1 text-ink-2">{seeds.map(seedName).join(', ')}</div>
          <div className="mt-1 text-xs text-faint">Damit nur zählt, was du selbst eingetragen hast, kannst du sie mit einem Tipp entfernen. Bereits gebuchte Beträge bleiben erhalten.</div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() =>
                confirm.ask(`${seeds.length} vorbelegte Einträge entfernen?`, () => {
                  update((d) => {
                    d.incomes = d.incomes.filter((x) => !SEED_IDS.includes(x.id))
                    d.fixedCosts = d.fixedCosts.filter((x) => !SEED_IDS.includes(x.id))
                    d.budgets = d.budgets.filter((x) => !SEED_IDS.includes(x.id))
                    d.settings.seedReviewed = true
                  })
                  toast('Vorbelegte Einträge entfernt – jetzt zählt nur noch deins')
                }, 'Entfernen')
              }
            >
              Vorbelegte entfernen
            </Button>
            <Button size="sm" onClick={() => update((d) => void (d.settings.seedReviewed = true))}>
              Stimmen so – behalten
            </Button>
          </div>
        </div>
      )}

      <Grid cols="lg:grid-cols-2">
        <Card
          title="Einnahmen"
          sub="Was du wann bekommst"
          action={<Button size="sm" variant="primary" onClick={() => setEdit({ kind: 'income', active: true, autoBook: true, every: 1 })}>+ Anlegen</Button>}
        >
          {incomes.length === 0 ? (
            <Empty text="Noch keine Einnahmen eingetragen." hint="z. B. BAföG am 1., Gehalt am 28., Kindergeld …" />
          ) : (
            sorted(incomes).map((e) => <EntryRow key={e.id} e={e} seed={isSeed(e.id)} onClick={() => setEdit({ ...e })} />)
          )}
          <div className="mt-1 flex justify-between border-t border-line-strong pt-3 text-sm">
            <span className="text-muted">Pro Monat</span>
            <Money v={p.income} className="font-semibold text-pos" />
          </div>
        </Card>

        <Card
          title="Ausgaben"
          sub="Was wann abgeht – Miete, Abos …"
          action={<Button size="sm" variant="primary" onClick={() => setEdit({ kind: 'expense', active: true, autoBook: true, every: 1 })}>+ Anlegen</Button>}
        >
          {expenses.length === 0 ? (
            <Empty text="Noch keine regelmäßigen Ausgaben eingetragen." hint="z. B. Miete am 1., Handy am 15., Versicherung jährlich …" />
          ) : (
            sorted(expenses).map((e) => <EntryRow key={e.id} e={e} seed={isSeed(e.id)} onClick={() => setEdit({ ...e })} />)
          )}
          <div className="mt-1 flex justify-between border-t border-line-strong pt-3 text-sm">
            <span className="text-muted">Pro Monat</span>
            <Money v={p.fixed} className="font-semibold" />
          </div>
        </Card>
      </Grid>

      <Card title="Was im Monat übrig bleibt" sub="Nur aus deinen Einträgen berechnet. Jährliche oder vierteljährliche Beträge zählen anteilig.">
        <Row label="Regelmäßige Einnahmen"><Money v={p.income} className="text-pos" /></Row>
        <Row label="− Regelmäßige Ausgaben"><Money v={-p.fixed} /></Row>
        {p.variable > 0 && (
          <Row label={<button className="underline-offset-2 hover:underline" onClick={() => go('cashflow', 'plan')}>− Budgets für Alltag (Essen, Auto …)</button>}>
            <Money v={-p.variable} />
          </Row>
        )}
        <div className="mt-1 flex items-baseline justify-between border-t border-line-strong pt-3">
          <span className="text-sm font-medium text-gold-soft">= Bleibt zum Sparen</span>
          <span className="text-right">
            <Money v={p.savings} className={cx('text-lg font-semibold', p.savings < 0 ? 'text-neg' : 'text-gold-soft')} />
            {p.income > 0 && <span className="block text-xs text-faint">Sparquote {fmtPct(p.savingsRate)}</span>}
          </span>
        </div>
        {p.variable === 0 && (
          <p className="mt-3 text-xs text-faint">
            Tipp: Für schwankende Ausgaben wie Essen oder Tanken kannst du unter{' '}
            <button className="underline underline-offset-2 hover:text-ink" onClick={() => go('cashflow', 'plan')}>Budget</button> ein Monatsbudget festlegen.
          </p>
        )}
      </Card>

      {edit && (
        <EntryEditor
          key={edit.id ?? 'new-' + edit.kind}
          initial={edit}
          onClose={() => setEdit(null)}
          onDelete={(e) =>
            confirm.ask(`„${e.name}“ entfernen? Bereits gebuchte Beträge bleiben erhalten.`, () => {
              update((d) => {
                if (e.kind === 'income') d.incomes = d.incomes.filter((x) => x.id !== e.id)
                else d.fixedCosts = d.fixedCosts.filter((x) => x.id !== e.id)
              })
              setEdit(null)
            }, 'Entfernen')
          }
        />
      )}
      {confirm.ui}
    </div>
  )
}

function Empty({ text, hint }: { text: string; hint: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-4 py-5 text-center">
      <div className="text-sm text-ink-2">{text}</div>
      <div className="mt-1 text-xs text-faint">{hint}</div>
    </div>
  )
}

function EntryEditor({ initial, onClose, onDelete }: { initial: Partial<Entry> & { kind: Kind }; onClose: () => void; onDelete: (e: Entry) => void }) {
  const db = useDB()
  const income = initial.kind === 'income'
  const cats = db.categories.filter((c) => c.kind === initial.kind)
  const accounts = db.accounts.filter((a) => !a.archived && !isDepot(a) && a.kind !== 'liability')
  const startDate = initial.id ? (nextDue(initial as FixedCost) ?? bookingDate(initial.startMonth ?? monthKey(today()), initial.dayOfMonth ?? 1)) : today()
  const [name, setName] = useState(initial.name ?? '')
  const [amount, setAmount] = useState<number | null>(initial.amount ?? null)
  const [every, setEvery] = useState(String(initial.every ?? 1))
  const [date, setDate] = useState(startDate)
  const [categoryId, setCategoryId] = useState<ID>(initial.categoryId ?? cats.find((c) => /sonstig/i.test(c.name))?.id ?? cats[0]?.id ?? '')
  const [accountId, setAccountId] = useState<ID>(initial.accountId ?? accounts.find((a) => a.kind === 'checking')?.id ?? accounts[0]?.id ?? '')
  const [autoBook, setAutoBook] = useState(initial.autoBook ?? true)
  const [active, setActive] = useState(initial.active ?? true)
  const ok = name.trim().length > 0 && !!amount && amount > 0 && !!categoryId && !!accountId && !!date
  const once = every === '0'

  const save = () => {
    if (!ok) return
    const changedSchedule = !initial.id || initial.every !== Number(every) || initial.dayOfMonth !== Number(date.slice(8, 10)) || !initial.autoBook || !initial.active || (initial.startMonth ?? '') !== monthKey(date)
    update((d) => {
      const list = (income ? d.incomes : d.fixedCosts) as (IncomeSource | FixedCost)[]
      const prev = list.find((x) => x.id === initial.id)
      const v: FixedCost & IncomeSource = {
        ...(prev as FixedCost & IncomeSource),
        id: initial.id ?? uid(income ? 'inc-' : 'fix-'),
        name: name.trim(),
        amount: round2(amount!),
        categoryId,
        accountId,
        active,
        autoBook,
        every: Number(every),
        startMonth: monthKey(date),
        dayOfMonth: Number(date.slice(8, 10)),
      }
      if (income && active && !prev?.active) v.activatedAt = today()
      if (autoBook && active && changedSchedule) v.bookedThrough = initialBookedThrough(d, v, today(), initial.kind)
      const i = list.findIndex((x) => x.id === v.id)
      if (i >= 0) list[i] = v
      else list.push(v)
    })
    const made = runRecurring()
    toast(made.length ? `Gespeichert – ${made.length === 1 ? 'Buchung' : `${made.length} Buchungen`} für heute eingetragen` : 'Gespeichert')
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial.id ? (income ? 'Einnahme bearbeiten' : 'Ausgabe bearbeiten') : income ? 'Regelmäßige Einnahme' : 'Regelmäßige Ausgabe'}
      footer={
        <>
          {initial.id && (
            <Button variant="danger" className="mr-auto" onClick={() => onDelete(initial as Entry)}>
              Entfernen
            </Button>
          )}
          <Button variant="ghost" className={initial.id ? 'hidden sm:inline-flex' : ''} onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" disabled={!ok} onClick={save}>
            Speichern
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <Field label="Was?">
          <TextInput value={name} onChange={setName} autoFocus={!initial.id} placeholder={income ? 'z. B. BAföG, Gehalt, Kindergeld' : 'z. B. Miete, Handy, Netflix'} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Wie viel?">
            <MoneyInput value={amount} onChange={setAmount} />
          </Field>
          <Field label="Wie oft?">
            <Select value={every} onChange={setEvery} options={RHYTHMS} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={once ? 'Wann?' : initial.id ? 'Nächstes Mal am' : 'Erstes Mal am'} hint={once ? undefined : `danach ${rhythmLabel({ every: Number(every), dayOfMonth: Number(date.slice(8, 10)) }).replace(/ ab .*/, '')}`}>
            <DateInput value={date} onChange={setDate} />
          </Field>
          <Field label={income ? 'Auf Konto' : 'Von Konto'}>
            <Select value={accountId} onChange={setAccountId} options={accounts.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
        </div>
        <Field label="Kategorie">
          <Select value={categoryId} onChange={setCategoryId} options={cats.map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
        <div className="rounded-xl border border-line px-3 py-1.5">
          <Toggle checked={autoBook} onChange={setAutoBook} label="Automatisch als Buchung eintragen" hint={autoBook ? 'Am Fälligkeitstag trägt WEALTH den Betrag selbst ein. Kommt die echte Buchung per CSV-Import, ersetzt sie die automatische.' : 'Aus: zählt nur im Monatsplan, du trägst die Buchung selbst ein.'} />
          <Toggle checked={active} onChange={setActive} label="Aktiv" hint={income ? 'Aus = kommt erst später (z. B. ein Minijob, der noch nicht begonnen hat). Zählt dann nicht.' : 'Aus = pausiert, zählt nicht und wird nicht gebucht.'} />
        </div>
        {initial.id && (initial as IncomeSource).activatedAt && <div className="text-xs text-faint">Aktiv seit {fmtDate((initial as IncomeSource).activatedAt!)}</div>}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  )
}
