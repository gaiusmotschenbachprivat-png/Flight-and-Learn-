import { useState } from 'react'
import { update, useDB } from '../../db/store'
import { today } from '../../lib/dates'
import { fmtDate, fmtPct } from '../../lib/format'
import { uid } from '../../lib/id'
import { monthlyPlan } from '../../domain/budget'
import { Badge, Button, Card, DateInput, Field, Grid, IconButton, Money, MoneyInput, Note, Row, Select, Sheet, TextInput, toast, useConfirm } from '../../ui/kit'

const X = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
)

const PALETTE = ['#c9ab6e', '#4d8fe0', '#2fae78', '#9887ef', '#e06363', '#d9a74a', '#5fb3c4', '#b07fc9', '#8a91a2']

function SavingsRateCalc({ income, spend }: { income: number; spend: number }) {
  const [inc, setInc] = useState<number | null>(income)
  const [out, setOut] = useState<number | null>(spend)
  const [extra, setExtra] = useState<number | null>(50)
  const i = inc ?? 0
  const o = out ?? 0
  const save = i - o
  const save2 = save + (extra ?? 0)
  return (
    <Card title="Sparquoten-Rechner" sub="Was-wäre-wenn – ändert deinen Plan nicht.">
      <div className="grid grid-cols-3 gap-3">
        <Field label="Einnahmen / Monat"><MoneyInput value={inc} onChange={setInc} /></Field>
        <Field label="Ausgaben / Monat"><MoneyInput value={out} onChange={setOut} /></Field>
        <Field label="Weniger ausgeben"><MoneyInput value={extra} onChange={setExtra} /></Field>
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

export default function PlanTab() {
  const db = useDB()
  const p = monthlyPlan(db)
  const confirm = useConfirm()
  const [activate, setActivate] = useState<string | null>(null)
  const [actDate, setActDate] = useState(today())
  const [newCat, setNewCat] = useState<{ name: string; kind: 'income' | 'expense' } | null>(null)
  const incomeCats = db.categories.filter((c) => c.kind === 'income')
  const expenseCats = db.categories.filter((c) => c.kind === 'expense')
  const catName = (id: string) => db.categories.find((c) => c.id === id)?.name ?? '—'

  return (
    <div className="space-y-5 md:space-y-6">
      <Card title="Monatsrechnung">
        <div className="grid grid-cols-1 gap-x-10 md:grid-cols-2">
          <div>
            <Row label="Einnahmen (aktiv)"><Money v={p.income} /></Row>
            <Row label="− Fixkosten"><Money v={-p.fixed} /></Row>
            <Row label={<span className="font-medium text-ink">= Verfügbar</span>}><Money v={p.available} className="font-medium" /></Row>
          </div>
          <div>
            <Row label="− Variable Budgets"><Money v={-p.variable} /></Row>
            <Row label={<span className="font-medium text-gold-soft">= Sparleistung</span>}><Money v={p.savings} className="font-semibold text-gold-soft" /></Row>
            <Row label="Sparquote"><span className="num">{fmtPct(p.savingsRate)}</span></Row>
          </div>
        </div>
        <p className="mt-3 text-xs text-faint">Die Deka-Sparrate der Eltern (25 €) läuft separat und ist hier bewusst nicht enthalten.</p>
      </Card>

      <Grid cols="lg:grid-cols-2">
        <Card title="Einnahmen" action={<Button size="sm" variant="ghost" onClick={() => update((d) => void d.incomes.push({ id: uid('inc-'), name: 'Neue Einnahme', amount: 0, categoryId: incomeCats[0]?.id ?? 'cat-income-other', accountId: d.plan.sourceAccountId, active: true }))}>+ Einnahme</Button>}>
          <div className="space-y-3">
            {db.incomes.map((i) => (
              <div key={i.id} className="rounded-xl border border-line p-3">
                <div className="grid grid-cols-[1fr_120px_auto] items-center gap-2">
                  <TextInput value={i.name} onChange={(v) => update((d) => void (d.incomes.find((x) => x.id === i.id)!.name = v))} />
                  <MoneyInput value={i.amount} onChange={(v) => update((d) => void (d.incomes.find((x) => x.id === i.id)!.amount = v ?? 0))} />
                  <IconButton label="Entfernen" onClick={() => confirm.ask(`Einnahme „${i.name}“ entfernen?`, () => update((d) => void (d.incomes = d.incomes.filter((x) => x.id !== i.id))))}>
                    <X />
                  </IconButton>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <Select value={i.categoryId} onChange={(v) => update((d) => void (d.incomes.find((x) => x.id === i.id)!.categoryId = v))} options={incomeCats.map((c) => ({ value: c.id, label: c.name }))} className="!h-8 !w-auto text-xs" />
                  {i.active ? <Badge tone="pos">aktiv{i.activatedAt ? ` seit ${fmtDate(i.activatedAt)}` : ''}</Badge> : <Badge tone="warn">geplant – nicht eingerechnet</Badge>}
                  <span className="ml-auto">
                    {i.active ? (
                      <Button size="sm" variant="ghost" onClick={() => update((d) => void Object.assign(d.incomes.find((x) => x.id === i.id)!, { active: false, activatedAt: undefined }))}>
                        Pausieren
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => (setActDate(today()), setActivate(i.id))}>
                        Aktivieren
                      </Button>
                    )}
                  </span>
                </div>
                {i.note && !i.active && <div className="mt-2 text-xs text-faint">{i.note}</div>}
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-5 md:space-y-6">
          <Card title="Fixkosten" action={<Button size="sm" variant="ghost" onClick={() => update((d) => void d.fixedCosts.push({ id: uid('fix-'), name: 'Neue Fixkosten', amount: 0, categoryId: 'cat-subs', accountId: d.plan.sourceAccountId, active: true }))}>+ Fixkosten</Button>}>
            {db.fixedCosts.map((f) => (
              <div key={f.id} className="grid grid-cols-[1fr_110px_auto_auto] items-center gap-2 border-b border-line py-2 last:border-0">
                <div className="min-w-0">
                  <TextInput value={f.name} onChange={(v) => update((d) => void (d.fixedCosts.find((x) => x.id === f.id)!.name = v))} className={f.active ? '' : 'opacity-50'} />
                  <div className="mt-1 text-[11px] text-faint">{catName(f.categoryId)}</div>
                </div>
                <MoneyInput value={f.amount} onChange={(v) => update((d) => void (d.fixedCosts.find((x) => x.id === f.id)!.amount = v ?? 0))} />
                <button className="text-[11px] text-muted hover:text-ink" onClick={() => update((d) => void (d.fixedCosts.find((x) => x.id === f.id)!.active = !f.active))}>
                  {f.active ? 'aktiv' : 'pausiert'}
                </button>
                <IconButton label="Entfernen" onClick={() => confirm.ask(`„${f.name}“ entfernen?`, () => update((d) => void (d.fixedCosts = d.fixedCosts.filter((x) => x.id !== f.id))))}>
                  <X />
                </IconButton>
              </div>
            ))}
            <div className="mt-2 flex justify-between text-sm"><span className="text-muted">Summe</span><Money v={p.fixed} className="font-medium" /></div>
          </Card>

          <Card title="Variable Budgets" action={<Button size="sm" variant="ghost" onClick={() => { const free = expenseCats.find((c) => !db.budgets.some((b) => b.categoryId === c.id)); if (free) update((d) => void d.budgets.push({ id: uid('bud-'), categoryId: free.id, amount: 0 })) }}>+ Budget</Button>}>
            {db.budgets.map((b) => (
              <div key={b.id} className="grid grid-cols-[1fr_110px_auto] items-center gap-2 border-b border-line py-2 last:border-0">
                <Select value={b.categoryId} onChange={(v) => update((d) => void (d.budgets.find((x) => x.id === b.id)!.categoryId = v))} options={expenseCats.map((c) => ({ value: c.id, label: c.name }))} />
                <MoneyInput value={b.amount} onChange={(v) => update((d) => void (d.budgets.find((x) => x.id === b.id)!.amount = v ?? 0))} />
                <IconButton label="Entfernen" onClick={() => update((d) => void (d.budgets = d.budgets.filter((x) => x.id !== b.id)))}>
                  <X />
                </IconButton>
              </div>
            ))}
            <div className="mt-2 flex justify-between text-sm"><span className="text-muted">Summe</span><Money v={p.variable} className="font-medium" /></div>
          </Card>
        </div>
      </Grid>

      <SavingsRateCalc income={p.income} spend={p.fixed + p.variable} />

      <Grid cols="lg:grid-cols-2">
        <Card title="Kategorien" action={<Button size="sm" variant="ghost" onClick={() => setNewCat({ name: '', kind: 'expense' })}>+ Kategorie</Button>}>
          <div className="flex flex-wrap gap-2">
            {db.categories.map((c) => {
              const used = db.transactions.some((t) => t.category === c.id) || db.budgets.some((b) => b.categoryId === c.id) || db.incomes.some((i) => i.categoryId === c.id) || db.fixedCosts.some((f) => f.categoryId === c.id)
              return (
                <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full border border-line py-1 pl-2.5 pr-1.5 text-xs text-ink-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                  {c.name}
                  <span className="text-faint">{c.kind === 'income' ? '↑' : '↓'}</span>
                  {!used && (
                    <button aria-label="Kategorie löschen" className="text-faint hover:text-neg" onClick={() => update((d) => void (d.categories = d.categories.filter((x) => x.id !== c.id)))}>
                      ×
                    </button>
                  )}
                </span>
              )
            })}
          </div>
        </Card>
        <Card title="Kategorie-Regeln" sub="Text im Empfänger/Verwendungszweck → Kategorie. Vorschläge bleiben korrigierbar.">
          <div className="max-h-[300px] overflow-y-auto scrollbar-thin">
            {db.rules.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 border-b border-line py-1.5 text-sm last:border-0">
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

      <Sheet
        open={!!activate}
        onClose={() => setActivate(null)}
        title="Einnahme aktivieren"
        footer={
          <>
            <Button variant="ghost" onClick={() => setActivate(null)}>Abbrechen</Button>
            <Button
              variant="primary"
              onClick={() => {
                update((d) => void Object.assign(d.incomes.find((x) => x.id === activate)!, { active: true, activatedAt: actDate }))
                toast('Einnahme aktiviert – Monatsplan und Sparplan-Phase aktualisiert')
                setActivate(null)
              }}
            >
              Aktivieren
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Aktiv seit">
            <DateInput value={actDate} onChange={setActDate} />
          </Field>
          <Note>Ab jetzt zählt die Einnahme im Monatsplan. Ist es der Minijob, wird Phase 3 des Sparplans aktiv (+500 € ETF, +80 € Cash).</Note>
        </div>
      </Sheet>

      <Sheet
        open={!!newCat}
        onClose={() => setNewCat(null)}
        title="Neue Kategorie"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewCat(null)}>Abbrechen</Button>
            <Button
              variant="primary"
              disabled={!newCat?.name.trim()}
              onClick={() => {
                update((d) => void d.categories.push({ id: uid('cat-'), name: newCat!.name.trim(), kind: newCat!.kind, color: PALETTE[d.categories.length % PALETTE.length] }))
                setNewCat(null)
              }}
            >
              Anlegen
            </Button>
          </>
        }
      >
        {newCat && (
          <div className="grid grid-cols-2 gap-3.5">
            <Field label="Name">
              <TextInput value={newCat.name} onChange={(name) => setNewCat({ ...newCat, name })} autoFocus />
            </Field>
            <Field label="Art">
              <Select value={newCat.kind} onChange={(kind) => setNewCat({ ...newCat, kind })} options={[{ value: 'expense', label: 'Ausgabe' }, { value: 'income', label: 'Einnahme' }]} />
            </Field>
          </div>
        )}
      </Sheet>
      {confirm.ui}
    </div>
  )
}
