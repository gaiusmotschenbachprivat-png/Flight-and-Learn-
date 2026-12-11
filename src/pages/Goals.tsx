import { useMemo, useState } from 'react'
import type { Goal, GoalMetric } from '../db/schema'
import { update, useDB } from '../db/store'
import { today } from '../lib/dates'
import { fmtDate, fmtPct } from '../lib/format'
import { uid } from '../lib/id'
import { avgCashRate, goalStatuses, METRIC_LABEL } from '../domain/goals'
import { simulate } from '../domain/savingsPlan'
import { Badge, Button, Card, DateInput, Disclaimer, Field, Money, MoneyInput, Page, Progress, Select, Sheet, TextInput, toast, useConfirm, cx } from '../ui/kit'

function GoalEditor({ initial, onClose }: { initial: Partial<Goal>; onClose: () => void }) {
  const db = useDB()
  const [g, setG] = useState(initial)
  const set = (p: Partial<Goal>) => setG((x) => ({ ...x, ...p }))
  const needsAccounts = g.metric === 'account' || g.metric === 'accounts' || g.metric === 'invested'
  const save = () => {
    if (!g.name?.trim() || !(g.target! > 0)) return
    update((d) => {
      const clean: Goal = { id: g.id ?? uid('goal-'), name: g.name!.trim(), target: g.target!, metric: g.metric ?? 'networth', accountIds: needsAccounts ? (g.accountIds ?? []) : [], targetDate: g.targetDate || undefined, order: g.order ?? d.goals.length, note: g.note?.trim() || undefined, archived: g.archived }
      const i = d.goals.findIndex((x) => x.id === clean.id)
      if (i >= 0) d.goals[i] = clean
      else d.goals.push(clean)
    })
    toast('Ziel gespeichert')
    onClose()
  }
  const toggleAcc = (id: string) => set({ accountIds: g.accountIds?.includes(id) ? g.accountIds.filter((x) => x !== id) : [...(g.accountIds ?? []), id] })
  return (
    <Sheet open onClose={onClose} title={g.id ? 'Ziel bearbeiten' : 'Neues Ziel'} footer={<><Button variant="ghost" onClick={onClose}>Abbrechen</Button><Button variant="primary" disabled={!g.name?.trim() || !(g.target! > 0)} onClick={save}>Speichern</Button></>}>
      <div className="grid grid-cols-2 gap-3.5">
        <Field label="Name" className="col-span-2"><TextInput value={g.name ?? ''} onChange={(name) => set({ name })} autoFocus={!g.id} /></Field>
        <Field label="Zielbetrag"><MoneyInput value={g.target ?? null} onChange={(v) => set({ target: v ?? 0 })} /></Field>
        <Field label="Zieldatum (optional)"><DateInput value={g.targetDate ?? ''} onChange={(targetDate) => set({ targetDate })} /></Field>
        <Field label="Gemessen an" className="col-span-2">
          <Select<GoalMetric> value={g.metric ?? 'networth'} onChange={(metric) => set({ metric })} options={(Object.keys(METRIC_LABEL) as GoalMetric[]).map((k) => ({ value: k, label: METRIC_LABEL[k] }))} />
        </Field>
        {needsAccounts && (
          <div className="col-span-2">
            <div className="mb-1.5 text-[12px] font-medium text-muted">{g.metric === 'invested' ? 'Depots (leer = alle)' : 'Konten'}</div>
            <div className="flex flex-wrap gap-2">
              {db.accounts.filter((a) => !a.archived && (g.metric === 'invested' ? a.kind === 'etf' || a.kind === 'fund' : true)).map((a) => (
                <button key={a.id} type="button" onClick={() => toggleAcc(a.id)} className={cx('rounded-full border px-3 py-1 text-xs', g.accountIds?.includes(a.id) ? 'border-gold/60 bg-gold/10 text-gold-soft' : 'border-line text-muted')}>
                  {a.institution} {a.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label="Notiz" className="col-span-2"><TextInput value={g.note ?? ''} onChange={(note) => set({ note })} /></Field>
      </div>
    </Sheet>
  )
}

export default function Goals() {
  const db = useDB()
  const now = today()
  const [edit, setEdit] = useState<Partial<Goal> | null>(null)
  const confirm = useConfirm()
  const sim = useMemo(() => simulate(db, 12 * 45, { annualReturn: db.settings.defaultReturn, cashInterest: avgCashRate(db) }, now), [db, now])
  const list = useMemo(() => goalStatuses(db, now, sim), [db, now, sim])
  const archived = db.goals.filter((g) => g.archived)
  const move = (id: string, dir: -1 | 1) =>
    update((d) => {
      const s = [...d.goals].sort((a, b) => a.order - b.order)
      const i = s.findIndex((g) => g.id === id)
      const j = i + dir
      if (j < 0 || j >= s.length) return
      ;[s[i], s[j]] = [s[j], s[i]]
      s.forEach((g, k) => (d.goals.find((x) => x.id === g.id)!.order = k))
    })

  return (
    <Page title="Finanzielle Ziele" subtitle={`Schätzungen: Sparplan-Phasen mit ${fmtPct(db.settings.defaultReturn)} p. a. auf Investments (Modell)`} actions={<Button size="sm" variant="primary" onClick={() => setEdit({ metric: 'networth', accountIds: [] })}>Ziel hinzufügen</Button>}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {list.map((s, i) => (
          <Card key={s.goal.id} className={s.reached ? 'border-pos/25' : ''}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[16px] font-semibold text-ink">{s.goal.name}</span>
                  {s.reached && <Badge tone="pos">erreicht</Badge>}
                </div>
                <div className="mt-0.5 text-xs text-faint">{METRIC_LABEL[s.goal.metric]}{s.goal.accountIds.length ? ` · ${s.goal.accountIds.map((id) => db.accounts.find((a) => a.id === id)?.name).filter(Boolean).join(', ')}` : ''}</div>
              </div>
              <Money v={s.goal.target} whole className="text-lg font-semibold text-gold-soft" />
            </div>
            <div className="mt-4 flex items-baseline justify-between text-sm">
              <Money v={s.current} />
              <span className="num text-muted">{fmtPct(s.progress)}</span>
            </div>
            <Progress value={s.progress} tone={s.reached ? 'pos' : 'gold'} className="mt-2" />
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div><div className="text-xs text-muted">Fehlt</div><Money v={s.missing} whole /></div>
              <div><div className="text-xs text-muted">Voraussichtlich</div>{s.reached ? <span className="text-pos">erreicht</span> : s.estimate ? <span className="num">{fmtDate(s.estimate)}</span> : <span className="text-faint">nicht in 45 J.</span>}</div>
              {s.goal.targetDate && !s.reached && (
                <div>
                  <div className="text-xs text-muted">Nötig bis {fmtDate(s.goal.targetDate)}</div>
                  {s.requiredMonthly !== null ? <><Money v={s.requiredMonthly} /> <span className="text-xs text-faint">/ Mon.</span></> : '–'}
                  {s.estimate && s.estimate > s.goal.targetDate && <div className="text-[11px] text-warn">Plan reicht nicht ganz</div>}
                </div>
              )}
            </div>
            {s.goal.note && <p className="mt-3 text-xs text-faint">{s.goal.note}</p>}
            <div className="mt-4 flex flex-wrap gap-1 border-t border-line pt-3">
              <Button size="sm" variant="ghost" onClick={() => setEdit({ ...s.goal })}>Bearbeiten</Button>
              <Button size="sm" variant="ghost" onClick={() => update((d) => void (d.goals.find((g) => g.id === s.goal.id)!.archived = true))}>Archivieren</Button>
              <Button size="sm" variant="ghost" onClick={() => confirm.ask(`Ziel „${s.goal.name}“ löschen?`, () => update((d) => void (d.goals = d.goals.filter((g) => g.id !== s.goal.id))))}>Löschen</Button>
              <span className="ml-auto flex">
                <Button size="sm" variant="ghost" aria-label="Nach oben" disabled={i === 0} onClick={() => move(s.goal.id, -1)}>↑</Button>
                <Button size="sm" variant="ghost" aria-label="Nach unten" disabled={i === list.length - 1} onClick={() => move(s.goal.id, 1)}>↓</Button>
              </span>
            </div>
          </Card>
        ))}
      </div>
      {archived.length > 0 && (
        <Card title="Archiviert">
          {archived.map((g) => (
            <div key={g.id} className="flex items-center justify-between border-b border-line py-2 text-sm last:border-0">
              <span className="text-muted">{g.name} · <Money v={g.target} whole /></span>
              <Button size="sm" variant="ghost" onClick={() => update((d) => void (d.goals.find((x) => x.id === g.id)!.archived = false))}>Reaktivieren</Button>
            </div>
          ))}
        </Card>
      )}
      <Disclaimer>Voraussichtliche Termine stammen aus einer Monats-Simulation deines Sparplans (inkl. Pufferregel und Phasenwechsel) – reale Renditen schwanken. Die benötigte Monatsrate ist eine Rentenrechnung mit Zahlung zu Monatsbeginn.</Disclaimer>
      {edit && <GoalEditor initial={edit} onClose={() => setEdit(null)} />}
      {confirm.ui}
    </Page>
  )
}
