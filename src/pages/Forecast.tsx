import { lazy, Suspense, useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Allocation, PhaseCondition, PlanPhase, Scenario, ScenarioSegment } from '../db/schema'
import { update, useDB } from '../db/store'
import { monthKey, today } from '../lib/dates'
import { fmtDate, fmtEUR0, fmtMonth, fmtPct } from '../lib/format'
import { uid } from '../lib/id'
import { monthlyPlan } from '../domain/budget'
import { avgCashRate } from '../domain/goals'
import { isDepot, ledgerOf } from '../domain/ledger'
import { compound, runScenario, type ContributionPhase } from '../domain/projection'
import { activePhase, allocationFor, bookingFor, isBooked, nextPhase, realContext, simulate, sortedPhases } from '../domain/savingsPlan'
import { axisProps, C, eurTick, Legend, TipBox } from '../ui/charts'
import { Badge, Button, Card, DateInput, Disclaimer, Field, Grid, IconButton, KpiCard, Money, MoneyInput, Note, NumberInput, Page, PercentInput, Row, Segmented, Select, Table, Tabs, TextInput, Toggle, td, tdFirst, toast, useConfirm, cx } from '../ui/kit'
import { useSubTab } from '../ui/router'

const TABS = ['sparplan', 'ziele', 'zinseszins', 'szenario', 'fi'] as const
const Goals = lazy(() => import('./Goals'))
const Independence = lazy(() => import('./Independence'))
type Tab = (typeof TABS)[number]
const RATES = [0.03, 0.05, 0.07, 0.1]

// ---- compound interest calculator ---------------------------------------------------------------
function Calculator() {
  const db = useDB()
  const t = ledgerOf(db)
  const invested = db.positions.filter((p) => (p.planPayer ?? 'self') === 'self').reduce((s, p) => s + t.positionValue(p.id, today()), 0)
  const [start, setStart] = useState<number | null>(Math.round(invested * 100) / 100)
  const [monthly, setMonthly] = useState<number | null>(250)
  const [yearly, setYearly] = useState<number | null>(0)
  const [years, setYears] = useState<number | null>(20)
  const [rateSel, setRateSel] = useState('0.07')
  const [custom, setCustom] = useState(0.06)
  const [ter, setTer] = useState(0.0019)
  const [inflation, setInflation] = useState(db.settings.inflation)
  const [withTax, setWithTax] = useState(true)
  const [usePhases, setUsePhases] = useState(false)
  const [phases, setPhases] = useState<ContributionPhase[]>([
    { fromYear: 1, toYear: 5, monthly: 350 },
    { fromYear: 6, toYear: 8, monthly: 4000 },
    { fromYear: 9, toYear: 10, monthly: 1000 },
  ])
  const rate = rateSel === 'custom' ? custom : Number(rateSel)
  const tax = withTax ? { rate: db.settings.capitalGainsTax, partialExemption: 0.3, allowance: db.settings.sparerPauschbetrag } : null
  const input = { start: start ?? 0, monthly: monthly ?? 0, yearly: yearly ?? 0, years: Math.max(1, Math.min(60, years ?? 1)), annualReturn: rate, ter, inflation, phases: usePhases ? phases : undefined, tax }
  const res = useMemo(() => compound(input), [JSON.stringify(input)]) // eslint-disable-line react-hooks/exhaustive-deps
  const compare = useMemo(() => [...new Set([...RATES, rate])].sort((a, b) => a - b).map((r) => ({ r, f: compound({ ...input, annualReturn: r }).final })), [JSON.stringify(input)]) // eslint-disable-line react-hooks/exhaustive-deps
  const f = res.final

  return (
    <div className="space-y-5 md:space-y-6">
      <Card title="Annahmen">
        <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
          <Field label="Startkapital"><MoneyInput value={start} onChange={setStart} /></Field>
          <Field label="Monatliche Sparrate"><MoneyInput value={monthly} onChange={setMonthly} /></Field>
          <Field label="Jährliche Zusatzzahlung"><MoneyInput value={yearly} onChange={setYearly} /></Field>
          <Field label="Anlagedauer"><NumberInput value={years} onChange={setYears} suffix="J." min={1} max={60} /></Field>
          <Field label="Rendite p. a. (vor Kosten)" className="col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <Segmented value={rateSel} onChange={setRateSel} options={[...RATES.map((r) => ({ value: String(r), label: fmtPct(r).replace(',00', '') })), { value: 'custom', label: 'Eigene' }]} />
              {rateSel === 'custom' && <PercentInput value={custom} onChange={setCustom} className="w-28" min={-20} max={30} />}
            </div>
          </Field>
          <Field label="Kosten (TER) p. a."><PercentInput value={ter} onChange={setTer} min={0} max={5} /></Field>
          <Field label="Inflation p. a."><PercentInput value={inflation} onChange={setInflation} min={0} max={20} /></Field>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2">
          <Toggle checked={withTax} onChange={setWithTax} label="Steuern bei Verkauf berücksichtigen" hint={`Abgeltungsteuer ${fmtPct(db.settings.capitalGainsTax)}, 30 % Teilfreistellung, ${fmtEUR0(db.settings.sparerPauschbetrag)} Freibetrag – einmalig am Ende.`} />
          <Toggle checked={usePhases} onChange={setUsePhases} label="Phasen mit unterschiedlichen Sparraten" hint="Überschreibt die monatliche Sparrate für die angegebenen Jahre." />
        </div>
        {usePhases && (
          <div className="mt-3 space-y-2">
            {phases.map((p, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_1.4fr_auto] items-end gap-2">
                <Field label="Ab Jahr"><NumberInput value={p.fromYear} onChange={(v) => setPhases(phases.map((x, j) => (j === i ? { ...x, fromYear: v ?? 1 } : x)))} min={1} max={60} /></Field>
                <Field label="Bis Jahr"><NumberInput value={p.toYear} onChange={(v) => setPhases(phases.map((x, j) => (j === i ? { ...x, toYear: v ?? 1 } : x)))} min={1} max={60} /></Field>
                <Field label="Monatlich"><MoneyInput value={p.monthly} onChange={(v) => setPhases(phases.map((x, j) => (j === i ? { ...x, monthly: v ?? 0 } : x)))} /></Field>
                <IconButton label="Entfernen" onClick={() => setPhases(phases.filter((_, j) => j !== i))}>×</IconButton>
              </div>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setPhases([...phases, { fromYear: (phases.at(-1)?.toYear ?? 0) + 1, toYear: (phases.at(-1)?.toYear ?? 0) + 5, monthly: monthly ?? 0 }])}>+ Phase</Button>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <KpiCard label="Eingezahlt" value={<Money v={f.deposits} whole />} />
        <KpiCard label="Zinsen & Kursgewinne" value={<Money v={f.gains} whole />} hint={`${f.deposits > 0 ? fmtPct(f.gains / f.deposits) : '–'} auf die Einzahlungen`} />
        <KpiCard label={`Endkapital nach ${input.years} J.`} value={<span className="text-gold-soft"><Money v={f.value} whole /></span>} hint={withTax ? <>nach Steuern <Money v={f.afterTax} whole /></> : undefined} />
        <KpiCard label="Kaufkraft heute" value={<Money v={f.real} whole />} hint={`real, bei ${fmtPct(inflation)} Inflation`} />
      </div>

      <Card title="Entwicklung" sub={`Netto-Rendite nach Kosten ${fmtPct(res.netReturn)} p. a., real ${fmtPct(res.realReturn)} p. a. – monatliche Einzahlung zu Monatsbeginn, monatliche Verzinsung.`}>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={res.rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={C.grid} />
              <XAxis dataKey="year" {...axisProps} tickFormatter={(y: number) => `${y} J.`} />
              <YAxis {...axisProps} width={58} tickFormatter={eurTick} />
              <Tooltip cursor={{ stroke: '#3a4458' }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const r = payload[0].payload as (typeof res.rows)[number]
                return <TipBox title={`Jahr ${r.year}`} rows={[{ name: 'Einzahlungen', value: r.deposits, color: C.deposit }, { name: 'Zinsen & Kursgewinne', value: r.gains, color: C.gain }, { name: 'Gesamt', value: r.value }, { name: 'Kaufkraft (real)', value: r.real, color: C.interest }]} />
              }} />
              <Area type="monotone" dataKey="deposits" stackId="a" stroke={C.deposit} fill={C.deposit} fillOpacity={0.55} strokeWidth={1.5} isAnimationActive={false} />
              <Area type="monotone" dataKey="gains" stackId="a" stroke={C.gain} fill={C.gain} fillOpacity={0.35} strokeWidth={1.5} isAnimationActive={false} />
              <Line type="monotone" dataKey="real" stroke={C.interest} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3"><Legend items={[{ label: 'Einzahlungen', color: C.deposit }, { label: 'Zinsen & Kursgewinne', color: C.gain }, { label: 'Kaufkraft heute (real)', color: C.interest, dashed: true }]} /></div>
      </Card>

      <Grid cols="lg:grid-cols-[1fr_1.4fr]">
        <Card title="Szenario-Vergleich">
          <Table head={['Rendite', 'Endkapital', 'real']}>
            {compare.map(({ r, f }) => (
              <tr key={r} className={cx('border-b border-line last:border-0', r === rate && 'text-gold-soft')}>
                <td className={tdFirst}>{fmtPct(r)}{r === 0.1 && <span className="ml-1 text-xs text-warn">optimistisch</span>}</td>
                <td className={td}><Money v={f.value} whole /></td>
                <td className={td}><Money v={f.real} whole /></td>
              </tr>
            ))}
          </Table>
          <p className="mt-3 text-xs leading-relaxed text-faint">Breite Aktien-ETFs erzielten historisch langfristig grob 5–8 % p. a. nominal – mit Jahren deutlicher Verluste. 10 % ist ein optimistisches Szenario, keine Erwartung.</p>
        </Card>
        <Card title="Jahrestabelle">
          <div className="max-h-[420px] overflow-y-auto scrollbar-thin">
            <Table head={['Jahr', 'Einzahlung', 'Eingezahlt', 'Gewinne', 'Gesamt', 'Real']}>
              {res.rows.slice(1).map((r) => (
                <tr key={r.year} className="border-b border-line last:border-0">
                  <td className={tdFirst}>{r.year}</td>
                  <td className={td}><Money v={r.depositsThisYear} whole /></td>
                  <td className={td}><Money v={r.deposits} whole /></td>
                  <td className={td}><Money v={r.gains} whole /></td>
                  <td className={td}><Money v={r.value} whole /></td>
                  <td className={td}><Money v={r.real} whole /></td>
                </tr>
              ))}
            </Table>
          </div>
        </Card>
      </Grid>
      <Disclaimer />
    </div>
  )
}

// ---- savings plan phases --------------------------------------------------------------------------
function condLabel(c: PhaseCondition, db: ReturnType<typeof useDB>) {
  if (c.kind === 'date') return `ab ${fmtDate(c.date)}`
  if (c.kind === 'balance') return `${db.accounts.find((a) => a.id === c.accountId)?.name ?? 'Konto'} ≥ ${fmtEUR0(c.min)}`
  return `${db.incomes.find((i) => i.id === c.incomeId)?.name ?? 'Einnahme'} aktiv`
}

function PhaseEditor({ phase }: { phase: PlanPhase }) {
  const db = useDB()
  const confirm = useConfirm()
  const set = (fn: (p: PlanPhase) => void) => update((d) => fn(d.plan.phases.find((p) => p.id === phase.id)!))
  const targets = [
    ...db.accounts.filter((a) => !a.archived && !isDepot(a) && a.kind !== 'liability').map((a) => ({ value: `account:${a.id}`, label: `Konto: ${a.institution} ${a.name}` })),
    ...db.positions.filter((p) => !p.archived && (p.planPayer ?? 'self') === 'self').map((p) => ({ value: `position:${p.id}`, label: `ETF/Fonds: ${p.name}` })),
  ]
  const tKey = (a: Allocation) => (a.target.kind === 'account' ? `account:${a.target.accountId}` : `position:${a.target.positionId}`)
  const total = phase.allocations.reduce((s, a) => s + a.amount, 0)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="Name"><TextInput value={phase.name} onChange={(v) => set((p) => void (p.name = v))} /></Field>
        <Field label="Beschreibung"><TextInput value={phase.description ?? ''} onChange={(v) => set((p) => void (p.description = v))} /></Field>
      </div>
      <div>
        <div className="mb-2 text-[12px] font-medium text-muted">Bedingungen (alle müssen erfüllt sein)</div>
        {phase.conditions.length === 0 && <div className="mb-2 text-xs text-faint">Keine – gilt immer, solange keine spätere Phase aktiv ist.</div>}
        {phase.conditions.map((c, i) => (
          <div key={i} className="mb-2 grid grid-cols-[130px_1fr_auto] items-center gap-2">
            <Select value={c.kind} onChange={(kind) => set((p) => void (p.conditions[i] = kind === 'date' ? { kind, date: today() } : kind === 'balance' ? { kind, accountId: db.accounts[0].id, min: 0 } : { kind, incomeId: db.incomes[0]?.id ?? '' }))} options={[{ value: 'date', label: 'Datum' }, { value: 'balance', label: 'Kontostand' }, { value: 'incomeActive', label: 'Einnahme aktiv' }]} />
            {c.kind === 'date' && <DateInput value={c.date} onChange={(v) => set((p) => void ((p.conditions[i] as { date: string }).date = v))} />}
            {c.kind === 'balance' && (
              <div className="grid grid-cols-2 gap-2">
                <Select value={c.accountId} onChange={(v) => set((p) => void ((p.conditions[i] as { accountId: string }).accountId = v))} options={db.accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name }))} />
                <MoneyInput value={c.min} onChange={(v) => set((p) => void ((p.conditions[i] as { min: number }).min = v ?? 0))} />
              </div>
            )}
            {c.kind === 'incomeActive' && <Select value={c.incomeId} onChange={(v) => set((p) => void ((p.conditions[i] as { incomeId: string }).incomeId = v))} options={db.incomes.map((x) => ({ value: x.id, label: x.name }))} />}
            <IconButton label="Bedingung entfernen" onClick={() => set((p) => void p.conditions.splice(i, 1))}>×</IconButton>
          </div>
        ))}
        <Button size="sm" variant="ghost" onClick={() => set((p) => void p.conditions.push({ kind: 'date', date: today() }))}>+ Bedingung</Button>
      </div>
      <div>
        <div className="mb-2 text-[12px] font-medium text-muted">Monatliche Aufteilung</div>
        {phase.allocations.map((a, i) => (
          <div key={a.id} className="mb-2 grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_1.4fr_130px_auto]">
            <TextInput value={a.label} onChange={(v) => set((p) => void (p.allocations[i].label = v))} />
            <Select value={tKey(a)} onChange={(v) => set((p) => { const [kind, id] = v.split(':'); p.allocations[i].target = kind === 'account' ? { kind: 'account', accountId: id } : { kind: 'position', positionId: id } })} options={targets} />
            <MoneyInput value={a.amount} onChange={(v) => set((p) => void (p.allocations[i].amount = v ?? 0))} />
            <IconButton label="Entfernen" onClick={() => set((p) => void p.allocations.splice(i, 1))}>×</IconButton>
          </div>
        ))}
        <div className="flex items-center justify-between">
          <Button size="sm" variant="ghost" onClick={() => set((p) => void p.allocations.push({ id: uid('al-'), label: 'Neue Rate', target: { kind: 'account', accountId: db.plan.surplusAccountId }, amount: 0 }))}>+ Rate</Button>
          <span className="text-sm text-muted">Summe <Money v={total} /></span>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <Toggle checked={phase.enabled} onChange={(v) => set((p) => void (p.enabled = v))} label="Phase aktiviert" />
        <Button size="sm" variant="danger" onClick={() => confirm.ask(`Phase „${phase.name}“ löschen?`, () => update((d) => void (d.plan.phases = d.plan.phases.filter((p) => p.id !== phase.id))))}>Phase löschen</Button>
      </div>
      {confirm.ui}
    </div>
  )
}

function SavingsPlan() {
  const db = useDB()
  const now = today()
  const month = monthKey(now)
  const ctx = realContext(db, now)
  const phase = activePhase(db, ctx)
  const alloc = allocationFor(db, ctx)
  const next = nextPhase(db, ctx)
  const booked = isBooked(db, month)
  const plan = monthlyPlan(db)
  const [date, setDate] = useState(now)
  const [open, setOpen] = useState<string | null>(null)
  const sim = useMemo(() => simulate(db, 60, { annualReturn: db.settings.defaultReturn, cashInterest: avgCashRate(db) }, now), [db, now])
  const timeline = useMemo(() => {
    const out: { phaseId: string | null; date: string }[] = []
    for (const m of sim) if (!out.length || out[out.length - 1].phaseId !== m.phaseId) out.push({ phaseId: m.phaseId, date: m.date })
    return out
  }, [sim])
  const ps = db.plan.prestart
  const cash = db.accounts.filter((a) => !a.archived && !isDepot(a) && a.kind !== 'liability')
  const phaseName = (id: string | null) => db.plan.phases.find((p) => p.id === id)?.name ?? 'ohne Phase'

  const book = () => {
    const txs = bookingFor(db, month, alloc, date)
    update((d) => void d.transactions.push(...txs))
    toast(`Sparrate gebucht: ${txs.length} Buchungen`)
  }

  return (
    <div className="space-y-5 md:space-y-6">
      <Grid cols="lg:grid-cols-[1.3fr_1fr]">
        <Card title={`Diesen Monat · ${fmtMonth(month)}`} action={<Badge tone={booked ? 'pos' : 'gold'}>{booked ? 'gebucht' : 'offen'}</Badge>}>
          <div className="mb-1 text-base font-semibold">{phase?.name ?? 'Keine Phase aktiv'}</div>
          <div className="mb-4 text-[13px] text-muted">{phase?.description}</div>
          {alloc.lines.map((l) => (
            <Row key={l.allocation.id} label={l.allocation.label} sub={l.note}><Money v={l.amount} /></Row>
          ))}
          {alloc.keptOnSource > 0 && <Row label="Bleibt auf dem Girokonto (Pufferregel)"><Money v={alloc.keptOnSource} /></Row>}
          <Row label={<span className="font-medium text-ink">Summe Sparplan</span>}><Money v={alloc.total + alloc.keptOnSource} className="font-medium" /></Row>
          <Row label="Geplante Sparleistung laut Monatsplan"><Money v={plan.savings} /></Row>
          {alloc.lines.length > 0 && (
            <div className={cx('mt-2 text-xs', alloc.difference < 0 ? 'text-warn' : 'text-faint')}>
              {alloc.difference < 0 ? <>Der Sparplan liegt <Money v={-alloc.difference} /> über der geplanten Sparleistung – die Differenz kommt aus dem Girokonto-Puffer bzw. variablen Budgets.</> : alloc.difference > 0 ? <>Überschuss <Money v={alloc.difference} /> bleibt auf {db.accounts.find((a) => a.id === db.plan.surplusAccountId)?.name}.</> : 'Sparplan entspricht genau der Sparleistung.'}
            </div>
          )}
          {alloc.lines.length > 0 && (
            <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-line pt-4">
              <Field label="Buchungsdatum" className="w-44"><DateInput value={date} onChange={setDate} /></Field>
              <Button variant="primary" disabled={booked} onClick={book}>{booked ? 'Bereits gebucht' : 'Sparrate buchen'}</Button>
              <p className="w-full text-xs text-faint">Legt Umbuchungen (Girokonto → Cash) und ETF-Käufe an, so wie sie tatsächlich ausgeführt werden. Bei späterem CSV-Import werden diese Buchungen als bereits erfasst erkannt.</p>
            </div>
          )}
        </Card>
        <div className="space-y-5 md:space-y-6">
          <Card title="Phasenwechsel">
            {next ? (
              <div className="text-sm">
                <div className="text-ink">{next.phase.name}</div>
                <div className="mt-1 text-xs text-muted">fehlt noch: {next.missing.map((c) => condLabel(c, db)).join(', ')}</div>
              </div>
            ) : (
              <div className="text-sm text-muted">Keine weitere Phase ausstehend.</div>
            )}
            <div className="mt-4 text-[12px] font-medium text-muted">Voraussichtlicher Verlauf (Modell, 5 Jahre)</div>
            {timeline.map((x, i) => (
              <Row key={i} label={phaseName(x.phaseId)}><span className="text-xs text-muted">ab {fmtMonth(monthKey(x.date))}</span></Row>
            ))}
            <p className="mt-2 text-xs text-faint">Der Minijob-Schritt (Phase 3) erscheint erst, wenn die Einnahme aktiviert ist.</p>
          </Card>
          <Card title="Regeln">
            <Toggle checked={db.plan.bufferRule.enabled} onChange={(v) => update((d) => void (d.plan.bufferRule.enabled = v))} label="Pufferregel Girokonto" hint={`Solange ${db.accounts.find((a) => a.id === db.plan.bufferRule.accountId)?.name} unter ${fmtEUR0(db.plan.bufferRule.min)} liegt, bleiben ${fmtEUR0(db.plan.bufferRule.amount)} der Cash-Rate dort.`} />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label="Mindestbestand"><MoneyInput value={db.plan.bufferRule.min} onChange={(v) => update((d) => void (d.plan.bufferRule.min = v ?? 0))} /></Field>
              <Field label="Betrag"><MoneyInput value={db.plan.bufferRule.amount} onChange={(v) => update((d) => void (d.plan.bufferRule.amount = v ?? 0))} /></Field>
            </div>
            <Field label="Überschuss bleibt auf" className="mt-3">
              <Select value={db.plan.surplusAccountId} onChange={(v) => update((d) => void (d.plan.surplusAccountId = v))} options={cash.map((a) => ({ value: a.id, label: `${a.institution} ${a.name}` }))} />
            </Field>
            <div className="mt-4 border-t border-line pt-3">
              <Toggle checked={ps.enabled} onChange={(v) => update((d) => void (d.plan.prestart.enabled = v))} label={`Vorab-Einzahlung (Phase 0)`} hint={`Optional ${fmtEUR0(ps.amount)} am ${fmtDate(ps.date)} auf ${db.accounts.find((a) => a.id === ps.accountId)?.name}.`} />
              {ps.enabled && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <MoneyInput value={ps.amount} onChange={(v) => update((d) => void (d.plan.prestart.amount = v ?? 0))} />
                  <DateInput value={ps.date} onChange={(v) => update((d) => void (d.plan.prestart.date = v))} />
                  <Button
                    size="sm"
                    className="col-span-2"
                    disabled={ps.booked}
                    onClick={() =>
                      update((d) => {
                        d.transactions.push({ id: uid('tx-'), date: ps.date, type: 'transfer', amount: ps.amount, accountId: d.plan.sourceAccountId, toAccountId: ps.accountId, note: 'Vorab-Einzahlung Phase 0', planKey: `prestart:${ps.date}`, createdAt: new Date().toISOString() })
                        d.plan.prestart.booked = true
                      })
                    }
                  >
                    {ps.booked ? 'Vorab-Einzahlung gebucht' : 'Als Umbuchung buchen'}
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      </Grid>

      <Card title="Phasen" action={<Button size="sm" variant="ghost" onClick={() => update((d) => void d.plan.phases.push({ id: uid('phase-'), name: `Phase ${d.plan.phases.length}`, order: Math.max(0, ...d.plan.phases.map((p) => p.order)) + 1, enabled: true, conditions: [], allocations: [] }))}>+ Phase</Button>}>
        <div className="space-y-3">
          {sortedPhases(db).map((p) => (
            <div key={p.id} className={cx('rounded-xl border', p.id === phase?.id ? 'border-gold/40' : 'border-line')}>
              <button className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left" onClick={() => setOpen(open === p.id ? null : p.id)}>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-medium text-ink">
                    {p.name}
                    {p.id === phase?.id && <Badge tone="gold">aktiv</Badge>}
                    {!p.enabled && <Badge>deaktiviert</Badge>}
                  </span>
                  <span className="mt-0.5 block text-xs text-faint">
                    {p.conditions.map((c) => condLabel(c, db)).join(' · ') || 'ohne Bedingung'} · {p.allocations.map((a) => `${a.label} ${fmtEUR0(a.amount)}`).join(', ') || 'keine Raten'}
                  </span>
                </span>
                <span className="text-muted">{open === p.id ? '–' : '+'}</span>
              </button>
              {open === p.id && <div className="border-t border-line px-4 py-4"><PhaseEditor phase={p} /></div>}
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-faint">Aktiv ist die letzte aktivierte Phase, deren Bedingungen alle erfüllt sind – geprüft mit deinen tatsächlich gespeicherten Kontoständen.</p>
      </Card>
    </div>
  )
}

// ---- long-term scenario ----------------------------------------------------------------------------
function Scenarios() {
  const db = useDB()
  const confirm = useConfirm()
  const [id, setId] = useState(db.scenarios[0]?.id ?? '')
  const sc = db.scenarios.find((s) => s.id === id) ?? db.scenarios[0]
  const rows = useMemo(() => (sc ? runScenario(db, sc) : []), [db, sc])
  const cmp = useMemo(() => (sc ? RATES.map((r) => ({ r, y: runScenario(db, { ...sc, annualReturn: r }).at(-1)! })) : []), [db, sc])
  if (!sc)
    return <Button variant="primary" onClick={() => update((d) => void d.scenarios.push({ id: uid('sc-'), name: 'Neues Szenario', annualReturn: 0.05, cashInterest: 0.02, segments: [{ id: uid('seg-'), fromYear: 1, toYear: 10, mode: 'plan', monthlyInvest: 0, monthlyCash: 0 }] }))}>Szenario anlegen</Button>
  const set = (fn: (s: Scenario) => void) => update((d) => fn(d.scenarios.find((s) => s.id === sc.id)!))
  const setSeg = (i: number, p: Partial<ScenarioSegment>) => set((s) => void Object.assign(s.segments[i], p))
  const last = rows.at(-1)
  return (
    <div className="space-y-5 md:space-y-6">
      <Note tone="gold">Szenario – keine Planung mit Garantie. Die Jahre 6–10 sind bewusst als Annahme markiert und jederzeit änderbar.</Note>
      <Card title="Szenario" action={
        <div className="flex gap-2">
          <Select value={sc.id} onChange={setId} options={db.scenarios.map((s) => ({ value: s.id, label: s.name }))} className="!h-8 !w-44 text-xs" />
          <Button size="sm" variant="ghost" onClick={() => { const nid = uid('sc-'); update((d) => void d.scenarios.push({ ...structuredClone(sc), id: nid, name: `${sc.name} (Kopie)` })); setId(nid) }}>Duplizieren</Button>
          {db.scenarios.length > 1 && <Button size="sm" variant="ghost" onClick={() => confirm.ask(`Szenario „${sc.name}“ löschen?`, () => { update((d) => void (d.scenarios = d.scenarios.filter((s) => s.id !== sc.id))); setId('') })}>Löschen</Button>}
        </div>
      }>
        <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
          <Field label="Name"><TextInput value={sc.name} onChange={(v) => set((s) => void (s.name = v))} /></Field>
          <Field label="Rendite Investments p. a."><PercentInput value={sc.annualReturn} onChange={(v) => set((s) => void (s.annualReturn = v))} min={-20} max={30} /></Field>
          <Field label="Cash-Zins p. a."><PercentInput value={sc.cashInterest} onChange={(v) => set((s) => void (s.cashInterest = v))} min={0} max={20} /></Field>
          <Field label="Minijob angenommen ab" hint="Nur im Szenario"><DateInput value={sc.minijobFrom ?? ''} onChange={(v) => set((s) => void (s.minijobFrom = v))} /></Field>
        </div>
        <div className="mt-5 space-y-2">
          <div className="text-[12px] font-medium text-muted">Abschnitte</div>
          {sc.segments.map((g, i) => (
            <div key={g.id} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-[80px_80px_1.3fr_1fr_1fr_auto]">
              <Field label="Jahr von"><NumberInput value={g.fromYear} onChange={(v) => setSeg(i, { fromYear: v ?? 1 })} min={1} max={60} /></Field>
              <Field label="bis"><NumberInput value={g.toYear} onChange={(v) => setSeg(i, { toYear: v ?? 1 })} min={1} max={60} /></Field>
              <Field label="Modus"><Select value={g.mode} onChange={(mode) => setSeg(i, { mode })} options={[{ value: 'plan', label: 'Sparplan-Phasen' }, { value: 'fixed', label: 'Feste Beträge' }]} /></Field>
              {g.mode === 'fixed' ? (
                <>
                  <Field label="ETF / Monat"><MoneyInput value={g.monthlyInvest} onChange={(v) => setSeg(i, { monthlyInvest: v ?? 0 })} /></Field>
                  <Field label="Cash / Monat"><MoneyInput value={g.monthlyCash} onChange={(v) => setSeg(i, { monthlyCash: v ?? 0 })} /></Field>
                </>
              ) : (
                <div className="col-span-2 self-center text-xs text-faint">folgt den Phasen 1–3 inkl. Pufferregel</div>
              )}
              <IconButton label="Abschnitt entfernen" onClick={() => set((s) => void s.segments.splice(i, 1))}>×</IconButton>
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => set((s) => { const to = Math.max(0, ...s.segments.map((x) => x.toYear)); s.segments.push({ id: uid('seg-'), fromYear: to + 1, toYear: to + 5, mode: 'fixed', monthlyInvest: 500, monthlyCash: 0 }) })}>+ Abschnitt</Button>
        </div>
      </Card>

      {last && (
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          <KpiCard label={`Investiert nach ${last.year} J.`} value={<span className="text-gold-soft"><Money v={last.invested} whole /></span>} />
          <KpiCard label="Davon eingezahlt (ETF)" value={<Money v={last.contributedInvest} whole />} />
          <KpiCard label="Liquide" value={<Money v={last.liquid} whole />} />
          <KpiCard label="Nettovermögen" value={<Money v={last.net} whole />} hint={`am ${fmtDate(last.date)}`} />
        </div>
      )}

      <Card title="Verlauf (Modellrechnung)">
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={C.grid} />
              <XAxis dataKey="year" {...axisProps} tickFormatter={(y: number) => `J${y}`} />
              <YAxis {...axisProps} width={58} tickFormatter={eurTick} />
              <Tooltip cursor={{ stroke: '#3a4458' }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const r = payload[0].payload as (typeof rows)[number]
                return <TipBox title={`Jahr ${r.year} · ${fmtDate(r.date)}`} rows={[{ name: 'Investiert', value: r.invested, color: C.gain }, { name: 'Liquide', value: r.liquid, color: C.interest }, { name: 'Nettovermögen', value: r.net }, { name: 'ETF-Rate Ø/Monat', value: r.investPerMonth }]} />
              }} />
              <Area type="monotone" dataKey="liquid" stackId="a" stroke={C.interest} fill={C.interest} fillOpacity={0.3} isAnimationActive={false} />
              <Area type="monotone" dataKey="invested" stackId="a" stroke={C.gain} fill={C.gain} fillOpacity={0.35} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3"><Legend items={[{ label: 'Liquide', color: C.interest }, { label: 'Investiert', color: C.gain }]} /></div>
      </Card>

      <Grid cols="lg:grid-cols-[1.4fr_1fr]">
        <Card title="Jahre">
          <Table head={['Jahr', 'ETF-Rate Ø', 'Eingezahlt ETF', 'Investiert', 'Liquide', 'Netto']}>
            {rows.map((r) => {
              const seg = sc.segments.find((s) => r.year >= s.fromYear && r.year <= s.toYear)
              return (
                <tr key={r.year} className="border-b border-line last:border-0">
                  <td className={tdFirst}>{r.year}{seg?.mode === 'fixed' && <span className="ml-1.5 text-[10px] text-warn">Szenario</span>}</td>
                  <td className={td}><Money v={r.investPerMonth} whole /></td>
                  <td className={td}><Money v={r.contributedInvest} whole /></td>
                  <td className={td}><Money v={r.invested} whole /></td>
                  <td className={td}><Money v={r.liquid} whole /></td>
                  <td className={td}><Money v={r.net} whole /></td>
                </tr>
              )
            })}
          </Table>
        </Card>
        <Card title="Rendite-Vergleich" sub="Gleiche Einzahlungen, andere Rendite">
          {cmp.map(({ r, y }) => (
            <Row key={r} label={`${fmtPct(r)} p. a.`}><Money v={y.invested} whole /> <span className="text-xs text-faint">investiert</span></Row>
          ))}
        </Card>
      </Grid>
      <Disclaimer />
      {confirm.ui}
    </div>
  )
}

export default function Forecast() {
  const [tab, setTab] = useSubTab<Tab>(TABS, 'sparplan')
  return (
    <Page title="Planung & Ziele" subtitle="Sparplan, Ziele und Prognosen – alles Modellrechnungen, keine Garantie.">
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'sparplan', label: 'Sparplan' },
          { value: 'ziele', label: 'Ziele' },
          { value: 'zinseszins', label: 'Zinseszins' },
          { value: 'szenario', label: 'Langfrist' },
          { value: 'fi', label: 'Unabhängigkeit' },
        ]}
      />
      <Suspense fallback={<div className="min-h-[40vh]" />}>
        {tab === 'zinseszins' && <Calculator />}
        {tab === 'sparplan' && <SavingsPlan />}
        {tab === 'szenario' && <Scenarios />}
        {tab === 'ziele' && <Goals />}
        {tab === 'fi' && <Independence />}
      </Suspense>
    </Page>
  )
}
