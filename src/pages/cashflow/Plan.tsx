// Budget: monthly plan (incomes − fixed costs − variable budgets = savings). Lists to read, sheets to edit.
import { useState, type ReactNode } from 'react'
import type { FixedCost, ID } from '../../db/schema'
import { update, useDB } from '../../db/store'
import { today } from '../../lib/dates'
import { fmtDate, fmtPct, round2 } from '../../lib/format'
import { uid } from '../../lib/id'
import { monthlyPlan, setBudget } from '../../domain/budget'
import { initialBookedThrough } from '../../domain/recurring'
import { isDepot } from '../../domain/ledger'
import { runRecurring } from '../../db/store'
import { Badge, Button, Card, DateInput, Field, Grid, IconButton, Money, MoneyInput, Note, Row, Select, Sheet, TextInput, Toggle, cx, toast, useConfirm } from '../../ui/kit'

const X = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
)

const PALETTE = ['#c9ab6e', '#4d8fe0', '#2fae78', '#9887ef', '#e06363', '#d9a74a', '#5fb3c4', '#b07fc9', '#8a91a2']

export function SavingsRateCalc() {
  const db = useDB()
  const p = monthlyPlan(db)
  const [inc, setInc] = useState<number | null>(p.income)
  const [out, setOut] = useState<number | null>(round2(p.fixed + p.variable))
  const [extra, setExtra] = useState<number | null>(50)
  const i = inc ?? 0
  const o = out ?? 0
  const save = i - o
  const save2 = save + (extra ?? 0)
  return (
    <Card title="Sparquoten-Rechner" sub="Was wäre, wenn … – ändert deinen Plan nicht.">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Einnahmen / Monat"><MoneyInput value={inc} onChange={setInc} /></Field>
        <Field label="Ausgaben / Monat"><MoneyInput value={out} onChange={setOut} /></Field>
        <Field label="Weniger ausgeben um"><MoneyInput value={extra} onChange={setExtra} /></Field>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-x-8 sm:grid-cols-2">
        <div>
          <Row label="Sparleistung / Monat"><Money v={save} tone /></Row>
          <Row label="Sparquote"><span className="num">{i > 0 ? fmtPct(save / i) : '–'}</span></Row>
          <Row label="Pro Jahr"><Money v={save * 12} /></Row>
        </div>
        <div>
          <Row label={<>Mit <Money v={extra ?? 0} whole /> weniger Ausgaben</>}><Money v={save2} tone /></Row>
          <Row label="Sparquote dann"><span className="num text-pos">{i > 0 ? fmtPct(save2 / i) : '–'}</span></Row>
          <Row label="Zusätzlich in 10 Jahren bei 5 %"><Money v={(extra ?? 0) * ((Math.pow(1 + 0.05 / 12, 120) - 1) / (0.05 / 12))} whole /></Row>
        </div>
      </div>
    </Card>
  )
}

/** A tappable list row: name + small line left, amount right. */
function Line({ title, sub, amount, muted, onClick, badge }: { title: ReactNode; sub?: ReactNode; amount: number; muted?: boolean; onClick: () => void; badge?: ReactNode }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between gap-3 border-b border-line py-2.5 text-left last:border-b-0 hover:bg-surface-2/40">
      <span className="min-w-0">
        <span className={cx('flex items-center gap-2 truncate text-sm', muted ? 'text-faint' : 'text-ink')}>
          <span className="truncate">{title}</span>
          {badge}
        </span>
        {sub && <span className="block truncate text-[11.5px] text-faint">{sub}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <Money v={amount} className={cx('text-sm', muted && 'text-faint line-through decoration-1')} />
        <span className="text-faint" aria-hidden>›</span>
      </span>
    </button>
  )
}

type Edit =
  | { kind: 'income'; id?: ID; name: string; amount: number | null; categoryId: ID; active: boolean; activatedAt?: string; note?: string }
  | { kind: 'fixed'; id?: ID; name: string; amount: number | null; categoryId: ID; active: boolean; autoBook?: boolean; dayOfMonth?: number; accountId?: ID }
  | { kind: 'budget'; id?: ID; categoryId: ID; amount: number | null }

export default function PlanTab() {
  const db = useDB()
  const p = monthlyPlan(db)
  const confirm = useConfirm()
  const [edit, setEdit] = useState<Edit | null>(null)
  const [newCat, setNewCat] = useState<{ id?: string; name: string; kind: 'income' | 'expense'; budget?: number | null } | null>(null)
  const incomeCats = db.categories.filter((c) => c.kind === 'income')
  const expenseCats = db.categories.filter((c) => c.kind === 'expense')
  const catName = (id: string) => db.categories.find((c) => c.id === id)?.name ?? '—'
  const budgetOf = (id: string) => db.budgets.find((b) => b.categoryId === id)?.amount ?? 0
  const dupFixed = db.fixedCosts.filter((f, i, all) => f.active && all.some((g, j) => j < i && g.active && g.categoryId === f.categoryId && Math.abs(g.amount - f.amount) < 0.01))
  const manualFixed = db.fixedCosts.filter((f) => f.active && !f.autoBook)

  return (
    <div className="space-y-5 md:space-y-6">
      <Card title="Monatsrechnung">
        <Row label="Einnahmen (aktiv)"><Money v={p.income} /></Row>
        <Row label="− Fixkosten"><Money v={-p.fixed} /></Row>
        <Row label="− Variable Budgets"><Money v={-p.variable} /></Row>
        <div className="mt-1 flex items-baseline justify-between border-t border-line-strong pt-3">
          <span className="text-sm font-medium text-gold-soft">= Sparleistung pro Monat</span>
          <span className="text-right">
            <Money v={p.savings} className="text-lg font-semibold text-gold-soft" />
            <span className="block text-xs text-faint">Sparquote {fmtPct(p.savingsRate)}</span>
          </span>
        </div>
        <p className="mt-3 text-xs text-faint">Die Deka-Sparrate der Eltern läuft separat und ist hier bewusst nicht enthalten. Antippen zum Ändern.</p>
      </Card>

      <Grid cols="lg:grid-cols-3">
        <Card title="Einnahmen" action={<Button size="sm" variant="ghost" onClick={() => setEdit({ kind: 'income', name: '', amount: null, categoryId: incomeCats[0]?.id ?? 'cat-income-other', active: true })}>+ Einnahme</Button>}>
          {db.incomes.map((i) => (
            <Line
              key={i.id}
              title={i.name}
              sub={i.active ? [catName(i.categoryId) !== i.name && catName(i.categoryId), i.activatedAt && `seit ${fmtDate(i.activatedAt)}`].filter(Boolean).join(' · ') || undefined : 'zählt noch nicht im Plan'}
              badge={!i.active ? <Badge tone="warn">geplant</Badge> : undefined}
              amount={i.amount}
              muted={!i.active}
              onClick={() => setEdit({ kind: 'income', ...i })}
            />
          ))}
          <div className="mt-2 flex justify-between text-sm"><span className="text-muted">Summe aktiv</span><Money v={p.income} className="font-medium" /></div>
        </Card>

        <Card title="Fixkosten" action={<Button size="sm" variant="ghost" onClick={() => setEdit({ kind: 'fixed', name: '', amount: null, categoryId: expenseCats[0]?.id ?? 'cat-other', active: true, autoBook: true, dayOfMonth: 1 })}>+ Fixkosten</Button>}>
          {db.fixedCosts.map((f) => (
            <Line key={f.id} title={f.name} sub={`${catName(f.categoryId)}${!f.active ? ' · pausiert' : f.autoBook ? ` · ↻ automatisch am ${f.dayOfMonth ?? 1}.` : ' · nur geplant'}`} amount={f.amount} muted={!f.active} onClick={() => setEdit({ kind: 'fixed', ...f })} />
          ))}
          {dupFixed.length > 0 && (
            <div className="mt-3 rounded-xl border border-warn/40 bg-warn/10 p-3 text-[13px] text-ink-2">
              Möglicherweise doppelt: {dupFixed.map((f) => `„${f.name}“`).join(', ')} – gleiche Kategorie und gleicher Betrag. Den überzähligen Eintrag antippen und „Entfernen“.
            </div>
          )}
          {manualFixed.length > 0 && (
            <div className="mt-3 rounded-xl border border-gold/30 bg-gold/5 p-3 text-[13px]">
              <div className="text-ink-2">{manualFixed.length === 1 ? `„${manualFixed[0].name}“ wird` : `${manualFixed.length} Fixkosten werden`} noch nicht automatisch gebucht.</div>
              <div className="mt-0.5 text-xs text-faint">Eingeschaltet trägt WEALTH sie jeden Monat selbst als Ausgabe ein (am 1., änderbar). Beim CSV-Import ersetzt die echte Bankbuchung sie automatisch.</div>
              <Button
                size="sm"
                variant="primary"
                className="mt-2"
                onClick={() => {
                  update((d) => {
                    for (const f of d.fixedCosts) if (f.active && !f.autoBook) Object.assign(f, { autoBook: true, dayOfMonth: f.dayOfMonth ?? 1, bookedThrough: initialBookedThrough(d, f) })
                  })
                  const made = runRecurring()
                  toast(made.length ? `Monatliche Buchung eingeschaltet – ${made.length} für diesen Monat eingetragen` : 'Monatliche Buchung eingeschaltet')
                }}
              >
                Alle automatisch buchen
              </Button>
            </div>
          )}
          <div className="mt-2 flex justify-between text-sm"><span className="text-muted">Summe</span><Money v={p.fixed} className="font-medium" /></div>
        </Card>

        <Card
          title="Variable Budgets"
          sub="Was du pro Monat für Alltag ausgeben willst"
          action={
            <Button size="sm" variant="ghost" disabled={expenseCats.every((c) => db.budgets.some((b) => b.categoryId === c.id))} onClick={() => setEdit({ kind: 'budget', categoryId: expenseCats.find((c) => !db.budgets.some((b) => b.categoryId === c.id))!.id, amount: null })}>
              + Budget
            </Button>
          }
        >
          {db.budgets.map((b) => (
            <Line key={b.id} title={catName(b.categoryId)} amount={b.amount} onClick={() => setEdit({ kind: 'budget', ...b })} />
          ))}
          <div className="mt-2 flex justify-between text-sm"><span className="text-muted">Summe</span><Money v={p.variable} className="font-medium" /></div>
        </Card>
      </Grid>

      <Grid cols="lg:grid-cols-2">
        <Card title="Kategorien" sub="Antippen zum Umbenennen oder um ein Budget festzulegen" action={<Button size="sm" variant="ghost" onClick={() => setNewCat({ name: '', kind: 'expense' })}>+ Kategorie</Button>}>
          <div className="flex flex-wrap gap-2">
            {db.categories.map((c) => {
              const used = db.transactions.some((t) => t.category === c.id) || db.budgets.some((b) => b.categoryId === c.id) || db.incomes.some((i) => i.categoryId === c.id) || db.fixedCosts.some((f) => f.categoryId === c.id)
              return (
                <span key={c.id} className="inline-flex items-center rounded-full border border-line text-xs text-ink-2">
                  <button className="inline-flex h-8 items-center gap-1.5 rounded-full pl-3 pr-2 hover:text-ink" onClick={() => setNewCat({ id: c.id, name: c.name, kind: c.kind, budget: db.budgets.find((b) => b.categoryId === c.id)?.amount ?? null })}>
                    <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                    {c.name}
                    {budgetOf(c.id) > 0 && <span className="num text-faint"><Money v={budgetOf(c.id)} whole /></span>}
                    <span className="text-faint">{c.kind === 'income' ? '↑' : '↓'}</span>
                  </button>
                  {!used && (
                    <button aria-label={`Kategorie ${c.name} löschen`} className="mr-1 flex h-7 w-7 items-center justify-center rounded-full text-faint hover:bg-surface-2 hover:text-neg" onClick={() => update((d) => void (d.categories = d.categories.filter((x) => x.id !== c.id)))}>
                      ×
                    </button>
                  )}
                </span>
              )
            })}
          </div>
        </Card>
        <Card title="Kategorie-Regeln" sub="Text im Empfänger/Verwendungszweck → Kategorie (für den CSV-Import)">
          {db.rules.length === 0 && <div className="text-sm text-muted">Noch keine Regeln.</div>}
          <div className="max-h-[320px] overflow-y-auto scrollbar-thin">
            {db.rules.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 border-b border-line py-1 text-sm last:border-0">
                <span className="min-w-0 truncate">
                  „{r.match}“ <span className="text-faint">→</span> {catName(r.categoryId)}
                </span>
                <IconButton label="Regel löschen" onClick={() => update((d) => void (d.rules = d.rules.filter((x) => x.id !== r.id)))}>
                  <X />
                </IconButton>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-faint">Neue Regeln entstehen beim Bearbeiten einer Buchung über „Als Regel merken“.</p>
        </Card>
      </Grid>

      {edit && <ItemEditor key={`${edit.kind}-${edit.id ?? 'new'}`} initial={edit} onClose={() => setEdit(null)} onDelete={(e) => confirm.ask(`„${e.kind === 'budget' ? catName(e.categoryId) : e.name}“ entfernen?`, () => {
        update((d) => {
          if (e.kind === 'income') d.incomes = d.incomes.filter((x) => x.id !== e.id)
          if (e.kind === 'fixed') d.fixedCosts = d.fixedCosts.filter((x) => x.id !== e.id)
          if (e.kind === 'budget') d.budgets = d.budgets.filter((x) => x.id !== e.id)
        })
        setEdit(null)
      })} />}

      <Sheet
        open={!!newCat}
        onClose={() => setNewCat(null)}
        title={newCat?.id ? 'Kategorie bearbeiten' : 'Neue Kategorie'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewCat(null)}>Abbrechen</Button>
            <Button
              variant="primary"
              disabled={!newCat?.name.trim()}
              onClick={() => {
                const n = newCat!
                update((d) => {
                  const ex = n.id && d.categories.find((x) => x.id === n.id)
                  const id = ex ? ex.id : uid('cat-')
                  if (ex) ex.name = n.name.trim()
                  else d.categories.push({ id, name: n.name.trim(), kind: n.kind, color: PALETTE[d.categories.length % PALETTE.length] })
                  if (n.kind === 'expense') setBudget(d, id, n.budget ?? null)
                })
                setNewCat(null)
              }}
            >
              {newCat?.id ? 'Speichern' : 'Anlegen'}
            </Button>
          </>
        }
      >
        {newCat && (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Name">
              <TextInput value={newCat.name} onChange={(name) => setNewCat({ ...newCat, name })} autoFocus />
            </Field>
            <Field label="Art">
              <Select value={newCat.kind} disabled={!!newCat.id} onChange={(kind) => setNewCat({ ...newCat, kind })} options={[{ value: 'expense', label: 'Ausgabe' }, { value: 'income', label: 'Einnahme' }]} />
            </Field>
            {newCat.kind === 'expense' && (
              <Field label="Monatsbudget (optional)" hint="Leer lassen = kein Budget" className="sm:col-span-2">
                <MoneyInput value={newCat.budget ?? null} onChange={(budget) => setNewCat({ ...newCat, budget })} />
              </Field>
            )}
          </div>
        )}
      </Sheet>
      {confirm.ui}
    </div>
  )
}

function ItemEditor({ initial, onClose, onDelete }: { initial: Edit; onClose: () => void; onDelete: (e: Edit) => void }) {
  const db = useDB()
  const [e, setE] = useState<Edit>(initial)
  const set = (p: Partial<Edit>) => setE((x) => ({ ...x, ...p }) as Edit)
  const cats = db.categories.filter((c) => c.kind === (e.kind === 'income' ? 'income' : 'expense'))
  const budgetCats = cats.filter((c) => c.id === initial.categoryId || !db.budgets.some((b) => b.categoryId === c.id))
  const ok = (e.amount ?? 0) >= 0 && e.amount !== null && (e.kind === 'budget' || e.name.trim().length > 0)
  const title = { income: 'Einnahme', fixed: 'Fixkosten', budget: 'Budget' }[e.kind]
  const payAccounts = db.accounts.filter((a) => !a.archived && !isDepot(a) && a.kind !== 'liability').map((a) => ({ value: a.id, label: a.name }))
  const save = () => {
    if (!ok) return
    const amount = round2(e.amount ?? 0)
    update((d) => {
      if (e.kind === 'income') {
        const v = { id: e.id ?? uid('inc-'), name: e.name.trim(), amount, categoryId: e.categoryId, accountId: d.incomes.find((x) => x.id === e.id)?.accountId ?? d.plan.sourceAccountId, active: e.active, activatedAt: e.active ? (e.activatedAt ?? today()) : undefined, note: e.note }
        const i = d.incomes.findIndex((x) => x.id === v.id)
        if (i >= 0) d.incomes[i] = { ...d.incomes[i], ...v }
        else d.incomes.push(v)
      } else if (e.kind === 'fixed') {
        const prev = d.fixedCosts.find((x) => x.id === e.id)
        const v: FixedCost = { ...prev, id: e.id ?? uid('fix-'), name: e.name.trim(), amount, categoryId: e.categoryId, accountId: e.accountId ?? prev?.accountId ?? d.plan.sourceAccountId, active: e.active, autoBook: !!e.autoBook, dayOfMonth: e.dayOfMonth ?? 1 }
        // (re)starting automatic booking: begin with this month unless it is already recorded – never backfill
        if (v.autoBook && v.active && (!prev || !prev.autoBook || !prev.active)) v.bookedThrough = initialBookedThrough(d, v)
        const i = d.fixedCosts.findIndex((x) => x.id === v.id)
        if (i >= 0) d.fixedCosts[i] = v
        else d.fixedCosts.push(v)
      } else {
        const v = { id: e.id ?? uid('bud-'), categoryId: e.categoryId, amount }
        const i = d.budgets.findIndex((x) => x.id === v.id)
        if (i >= 0) d.budgets[i] = v
        else d.budgets.push(v)
      }
    })
    if (e.kind === 'fixed') {
      const made = runRecurring()
      if (made.length) toast(`${made[0].counterparty} für diesen Monat eingetragen`)
    }
    const wasActive = initial.kind === 'income' && initial.active
    if (e.kind === 'income' && e.active && !wasActive && initial.id) toast('Einnahme aktiviert – Monatsplan und Sparplan aktualisiert')
    onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={initial.id ? `${title} bearbeiten` : `${title} hinzufügen`}
      footer={
        <>
          {initial.id && (
            <Button variant="danger" className="mr-auto" onClick={() => onDelete(initial)}>
              Entfernen
            </Button>
          )}
          <Button variant="ghost" className={initial.id ? 'hidden sm:inline-flex' : ''} onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={!ok} onClick={save}>Speichern</Button>
        </>
      }
    >
      <div className="space-y-4">
        {e.kind !== 'budget' && (
          <Field label="Name">
            <TextInput value={e.name} onChange={(name) => set({ name })} autoFocus={!initial.id} placeholder={e.kind === 'income' ? 'z. B. Minijob' : 'z. B. Handyvertrag'} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Betrag pro Monat">
            <MoneyInput value={e.amount} onChange={(amount) => set({ amount })} autoFocus={e.kind === 'budget' || !!initial.id} />
          </Field>
          <Field label="Kategorie">
            <Select value={e.categoryId} onChange={(categoryId) => set({ categoryId })} options={(e.kind === 'budget' ? budgetCats : cats).map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
        </div>
        {e.kind === 'income' && (
          <>
            <Toggle checked={e.active} onChange={(active) => set({ active })} label="Zählt im Monatsplan" hint="Aus = geplante Einnahme, z. B. ein Minijob, der erst später beginnt." />
            {e.active && (
              <Field label="Aktiv seit">
                <DateInput value={e.activatedAt ?? today()} onChange={(activatedAt) => set({ activatedAt })} />
              </Field>
            )}
            {initial.kind === 'income' && !initial.active && e.active && initial.id && /minijob/i.test(initial.name) && <Note>Mit dem Minijob wird Phase 3 des Sparplans aktiv.</Note>}
          </>
        )}
        {e.kind === 'fixed' && (
          <>
            <Toggle checked={!!e.autoBook} onChange={(autoBook) => set({ autoBook })} label="Jeden Monat automatisch buchen" hint="Trägt die Ausgabe jeden Monat am gewählten Tag selbst ein. Kommt die echte Buchung per CSV-Import, ersetzt sie die automatische." />
            {e.autoBook && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Am Tag">
                  <Select value={String(e.dayOfMonth ?? 1)} onChange={(v) => set({ dayOfMonth: Number(v) })} options={[...Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}.` })), { value: '31', label: 'Monatsende' }]} />
                </Field>
                <Field label="Von Konto">
                  <Select value={e.accountId ?? db.plan.sourceAccountId} onChange={(accountId) => set({ accountId })} options={payAccounts} />
                </Field>
              </div>
            )}
            <Toggle checked={e.active} onChange={(active) => set({ active })} label="Aktiv" hint="Pausierte Fixkosten zählen nicht im Monatsplan und werden nicht gebucht." />
          </>
        )}
      </div>
    </Sheet>
  )
}
