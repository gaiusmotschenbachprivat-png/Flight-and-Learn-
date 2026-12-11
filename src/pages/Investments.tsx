import { useMemo, useState } from 'react'
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Payer, Position } from '../db/schema'
import { update, useDB } from '../db/store'
import { addMonthKey, monthKey, today } from '../lib/dates'
import { fmtDate, fmtMonth, fmtMonthShort, fmtNum, fmtPct } from '../lib/format'
import { uid } from '../lib/id'
import { investedSeries, performance, positionSeries, positionStats } from '../domain/investments'
import { isDepot, ledgerOf } from '../domain/ledger'
import { PAYER_LABEL, TX_LABEL } from '../domain/labels'
import { taxOverview, vorabpauschale } from '../domain/tax'
import { RANGES, rangeStart, sampleDates, type Range } from '../domain/wealth'
import { axisProps, C, eurTick, Legend, TipBox } from '../ui/charts'
import { blankTx, TransactionSheet, ValuationSheet } from '../ui/forms'
import { Badge, Button, Card, Disclaimer, Empty, Field, Grid, KpiCard, Money, MoneyInput, Note, NumberInput, Page, Pct, PercentInput, Progress, Row, Segmented, Select, Sheet, Table, Tabs, TextInput, td, tdFirst, toast, useConfirm } from '../ui/kit'
import { useSubTab } from '../ui/router'

const TABS = ['positionen', 'entwicklung', 'performance', 'steuern'] as const
type Tab = (typeof TABS)[number]

function PositionEditor({ initial, onClose }: { initial: Partial<Position>; onClose: () => void }) {
  const db = useDB()
  const [p, setP] = useState(initial)
  const set = (x: Partial<Position>) => setP((s) => ({ ...s, ...x }))
  const depots = db.accounts.filter((a) => isDepot(a) && !a.archived)
  const cash = db.accounts.filter((a) => !isDepot(a) && a.kind !== 'liability' && !a.archived)
  const save = () => {
    if (!p.name?.trim() || !p.accountId) return
    update((d) => {
      const clean: Position = {
        id: p.id ?? uid('pos-'),
        accountId: p.accountId!,
        name: p.name!.trim(),
        isin: p.isin?.trim().toUpperCase() || undefined,
        wkn: p.wkn?.trim().toUpperCase() || undefined,
        assetType: p.assetType ?? 'etf',
        ter: p.ter,
        partialExemption: p.partialExemption ?? 0,
        fundingAccountId: p.fundingAccountId || undefined,
        monthlyPlan: p.monthlyPlan || undefined,
        planPayer: p.planPayer ?? 'self',
        openingShares: p.openingShares ?? undefined,
        openingCost: p.openingCost ?? undefined,
        archived: p.archived,
        createdAt: p.createdAt ?? new Date().toISOString(),
      }
      const i = d.positions.findIndex((x) => x.id === clean.id)
      if (i >= 0) d.positions[i] = clean
      else d.positions.push(clean)
    })
    toast('Position gespeichert')
    onClose()
  }
  return (
    <Sheet open onClose={onClose} title={p.id ? 'Position bearbeiten' : 'Neue Position'} wide footer={<><Button variant="ghost" onClick={onClose}>Abbrechen</Button><Button variant="primary" disabled={!p.name?.trim() || !p.accountId} onClick={save}>Speichern</Button></>}>
      <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3">
        <Field label="Name" className="col-span-2 md:col-span-3">
          <TextInput value={p.name ?? ''} onChange={(name) => set({ name })} />
        </Field>
        <Field label="ISIN" hint="Für die Zuordnung beim CSV-Import">
          <TextInput value={p.isin ?? ''} onChange={(isin) => set({ isin })} />
        </Field>
        <Field label="WKN">
          <TextInput value={p.wkn ?? ''} onChange={(wkn) => set({ wkn })} />
        </Field>
        <Field label="Depot">
          <Select value={p.accountId ?? ''} onChange={(accountId) => set({ accountId })} options={[{ value: '', label: 'Bitte wählen' }, ...depots.map((a) => ({ value: a.id, label: `${a.institution} ${a.name}` }))]} />
        </Field>
        <Field label="Art">
          <Select value={p.assetType ?? 'etf'} onChange={(assetType) => set({ assetType, partialExemption: assetType === 'stock' ? 0 : (p.partialExemption ?? 0.3) })} options={[{ value: 'etf', label: 'ETF' }, { value: 'fund', label: 'Fonds' }, { value: 'stock', label: 'Aktie' }, { value: 'other', label: 'Sonstiges' }]} />
        </Field>
        <Field label="Laufende Kosten (TER)">
          <PercentInput value={p.ter ?? 0} onChange={(ter) => set({ ter })} min={0} max={5} />
        </Field>
        <Field label="Teilfreistellung" hint="Aktienfonds/-ETF: 30 %">
          <PercentInput value={p.partialExemption ?? 0} onChange={(partialExemption) => set({ partialExemption })} min={0} max={100} />
        </Field>
        <Field label="Sparrate / Monat" hint="Informativ – die Sparplan-Phasen steuern die Raten">
          <MoneyInput value={p.monthlyPlan ?? null} onChange={(v) => set({ monthlyPlan: v ?? undefined })} />
        </Field>
        <Field label="Sparrate bezahlt von">
          <Select<Payer> value={p.planPayer ?? 'self'} onChange={(planPayer) => set({ planPayer })} options={(Object.keys(PAYER_LABEL) as Payer[]).map((k) => ({ value: k, label: PAYER_LABEL[k] }))} />
        </Field>
        <Field label="Verrechnungskonto">
          <Select value={p.fundingAccountId ?? ''} onChange={(v) => set({ fundingAccountId: v || undefined })} options={[{ value: '', label: 'Keines / extern' }, ...cash.map((a) => ({ value: a.id, label: `${a.institution} ${a.name}` }))]} />
        </Field>
        <Field label="Anfangsbestand Anteile" hint="Bestand vor Beginn der Aufzeichnung">
          <NumberInput value={p.openingShares ?? null} onChange={(v) => set({ openingShares: v ?? undefined })} />
        </Field>
        <Field label="Einstand Anfangsbestand" hint="Leer = Wert bei Einrichtung">
          <MoneyInput value={p.openingCost ?? null} onChange={(v) => set({ openingCost: v ?? undefined })} />
        </Field>
      </div>
      {p.planPayer && p.planPayer !== 'self' && p.monthlyPlan ? <Note className="mt-4">Die Sparrate wird in Prognosen automatisch fortgeführt, zählt aber nicht zu deiner eigenen Sparleistung.</Note> : null}
    </Sheet>
  )
}

function Positions() {
  const db = useDB()
  const L = ledgerOf(db)
  const [edit, setEdit] = useState<Partial<Position> | null>(null)
  const [valFor, setValFor] = useState<string | null>(null)
  const [tx, setTx] = useState<ReturnType<typeof blankTx> | null>(null)
  const confirm = useConfirm()
  const positions = db.positions.filter((p) => !p.archived)
  const stats = positions.map((p) => positionStats(db, p))
  const total = stats.reduce((s, x) => s + x.value, 0)
  const own = stats.reduce((s, x) => s + x.investedSelf, 0)
  const other = stats.reduce((s, x) => s + x.investedOther, 0)
  const gain = stats.reduce((s, x) => s + x.gain, 0)
  const cost = stats.reduce((s, x) => s + x.costBasis, 0)
  const monthly = positions.filter((p) => (p.planPayer ?? 'self') === 'self').reduce((s, p) => s + (p.monthlyPlan ?? 0), 0)
  const own_ = stats.filter((s) => (s.position.planPayer ?? 'self') === 'self')
  const parents = stats.filter((s) => s.position.planPayer && s.position.planPayer !== 'self')

  const card = (s: (typeof stats)[number]) => {
    const p = s.position
    const acc = db.accounts.find((a) => a.id === p.accountId)
    const trades = db.transactions.filter((t) => t.positionId === p.id).sort((a, b) => (a.date < b.date ? 1 : -1))
    const stale = s.lastValuation && s.lastValuation < addMonthKey(monthKey(today()), -1) + '-01'
    return (
      <Card key={p.id}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-faint">{acc?.institution} · {acc?.name}</div>
            <div className="text-[16px] font-semibold leading-snug text-ink">{p.name}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {p.isin && <Badge>ISIN {p.isin}</Badge>}
              {p.wkn && <Badge>WKN {p.wkn}</Badge>}
              {p.ter ? <Badge>TER {fmtPct(p.ter)}</Badge> : null}
              {p.planPayer && p.planPayer !== 'self' && <Badge tone="gold">Sparrate: {PAYER_LABEL[p.planPayer]}</Badge>}
            </div>
          </div>
          <div className="text-right">
            <Money v={s.value} className="text-xl font-semibold" />
            <div className="text-sm"><Money v={s.gain} signed tone /> <Pct v={s.gainPct} signed tone className="text-xs" /></div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-6 sm:grid-cols-3">
          <Row label="Eigene Einzahlungen"><Money v={s.investedSelf} /></Row>
          <Row label="Einzahlungen Dritter"><Money v={s.investedOther} /></Row>
          <Row label="Einstand"><Money v={s.costBasis} /></Row>
          <Row label="Sparrate / Monat"><Money v={p.monthlyPlan ?? 0} /></Row>
          <Row label="Anteile">{s.shares !== null ? <span className="num">{fmtNum(s.shares, 4)}</span> : <span className="text-faint">–</span>}</Row>
          <Row label="Ø Kaufkurs"><Money v={s.avgPrice} /></Row>
          <Row label="Letzter Kurs"><Money v={s.lastPrice} /></Row>
          <Row label="Realisiert"><Money v={s.realized} signed tone /></Row>
          <Row label="Bewertet am"><span className={stale ? 'text-warn' : 'text-ink-2'}>{s.lastValuation ? fmtDate(s.lastValuation) : '–'}</span></Row>
        </div>
        {stale && <div className="mt-2 text-xs text-warn">Letzte Bewertung ist älter als ein Monat – Wert aktualisieren, damit Gewinne und Prognosen stimmen.</div>}
        {trades.length > 0 && (
          <details className="mt-3 border-t border-line pt-2">
            <summary className="cursor-pointer py-1 text-xs text-muted hover:text-ink">{trades.length} Buchungen</summary>
            <div className="max-h-56 overflow-y-auto scrollbar-thin">
              {trades.map((t) => (
                <button key={t.id} className="flex w-full justify-between gap-3 py-1.5 text-left text-[13px] hover:text-ink" onClick={() => setTx(t)}>
                  <span className="text-muted">{fmtDate(t.date)} · {TX_LABEL[t.type]}{t.payer && t.payer !== 'self' ? ` (${PAYER_LABEL[t.payer]})` : ''}{t.shares ? ` · ${fmtNum(t.shares, 4)} Stk.` : ''}</span>
                  <Money v={t.type === 'sell' ? -t.amount : t.amount} />
                </button>
              ))}
            </div>
          </details>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={() => setValFor(p.id)}>Wert / Kurs aktualisieren</Button>
          <Button size="sm" onClick={() => setTx({ ...blankTx(db, 'buy'), positionId: p.id, accountId: p.accountId, cashAccountId: p.planPayer && p.planPayer !== 'self' ? undefined : p.fundingAccountId, payer: p.planPayer ?? 'self', amount: p.monthlyPlan ?? 0 })}>Kauf erfassen</Button>
          <Button size="sm" variant="ghost" onClick={() => setTx({ ...blankTx(db, 'sell'), positionId: p.id, accountId: p.accountId, cashAccountId: p.fundingAccountId })}>Verkauf</Button>
          <Button size="sm" variant="ghost" onClick={() => setEdit({ ...p })}>Bearbeiten</Button>
          {!trades.length && (
            <Button size="sm" variant="ghost" onClick={() => confirm.ask(`Position „${p.name}“ löschen?`, () => update((d) => { d.positions = d.positions.filter((x) => x.id !== p.id); d.valuations = d.valuations.filter((v) => v.positionId !== p.id) }))}>Löschen</Button>
          )}
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <KpiCard label="Depotwert gesamt" value={<Money v={total} />} hint={`Stand ${fmtDate(today())}`} />
        <KpiCard label="Eingezahlt (eigene / Dritte)" value={<Money v={own + other} />} hint={<><Money v={own} whole /> eigen · <Money v={other} whole /> Dritte</>} />
        <KpiCard label="Gewinn / Verlust" value={<Money v={gain} signed tone />} hint={<Pct v={cost > 0 ? gain / cost : null} signed tone />} />
        <KpiCard label="Eigene Sparraten / Monat" value={<Money v={monthly} />} hint="laut Positionen; Phasen siehe Prognose" />
      </div>
      {positions.length === 0 && <Empty title="Keine Positionen" action={<Button variant="primary" onClick={() => setEdit({ assetType: 'etf', partialExemption: 0.3, planPayer: 'self' })}>Position anlegen</Button>} />}
      {own_.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-[13px] font-medium uppercase tracking-[0.08em] text-muted">Eigener Vermögensaufbau</h3>
          <Grid cols="xl:grid-cols-2">{own_.map(card)}</Grid>
        </div>
      )}
      {parents.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-[13px] font-medium uppercase tracking-[0.08em] text-muted">Separat geführt – Sparrate durch Dritte</h3>
          <Note>Die Deka-Sparrate der Eltern wird getrennt ausgewiesen: Sie erhöht dein Vermögen, zählt aber nicht zu deiner eigenen Sparleistung oder Sparquote.</Note>
          <Grid cols="xl:grid-cols-2">{parents.map(card)}</Grid>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setEdit({ assetType: 'etf', partialExemption: 0.3, planPayer: 'self', accountId: db.accounts.find(isDepot)?.id })}>+ Position</Button>
        <span className="self-center text-xs text-faint">Depotwerte: {db.accounts.filter(isDepot).map((a) => `${a.name} ${new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(L.accountValue(a.id, today()))}`).join(' · ')}</span>
      </div>
      {edit && <PositionEditor initial={edit} onClose={() => setEdit(null)} />}
      {valFor && <ValuationSheet positionId={valFor} onClose={() => setValFor(null)} />}
      <TransactionSheet open={!!tx} initial={tx} onClose={() => setTx(null)} />
      {confirm.ui}
    </div>
  )
}

function Development() {
  const db = useDB()
  const L = ledgerOf(db)
  const [range, setRange] = useState<Range>('1J')
  const [pos, setPos] = useState('all')
  const ids = pos === 'all' ? db.positions.map((p) => p.id) : [pos]
  const now = today()
  const from = rangeStart(range, now, L.startDate)
  const data = useMemo(() => {
    const dates = sampleDates(from, now)
    const vals = positionSeries(db, ids, dates)
    const inv = investedSeries(db, ids, dates)
    return dates.map((d, i) => ({ date: d, value: vals[i].total as number, invested: inv[i], perf: (vals[i].total as number) - inv[i] }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, from, now, pos])
  const alloc = db.positions.filter((p) => !p.archived).map((p) => ({ p, v: L.positionValue(p.id, now) })).sort((a, b) => b.v - a.v)
  const total = alloc.reduce((s, x) => s + x.v, 0)
  const colors = [C.gain, C.third, C.interest, C.deposit, C.loss]
  const last = data[data.length - 1]

  return (
    <div className="space-y-5 md:space-y-6">
      <Card title="Wert und Einzahlungen" action={<div className="flex flex-wrap gap-2"><Select value={pos} onChange={setPos} options={[{ value: 'all', label: 'Alle Positionen' }, ...db.positions.map((p) => ({ value: p.id, label: p.name }))]} className="!h-8 !w-56 text-xs" /><Segmented size="sm" value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r.id, label: r.label }))} /></div>}>
        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="iv" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.gain} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={C.gain} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={C.grid} />
              <XAxis dataKey="date" {...axisProps} tickFormatter={(d: string) => fmtMonthShort(d.slice(0, 7))} minTickGap={28} />
              <YAxis {...axisProps} width={58} tickFormatter={eurTick} />
              <Tooltip cursor={{ stroke: '#3a4458' }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const p = payload[0].payload as (typeof data)[number]
                return <TipBox title={fmtDate(p.date)} rows={[{ name: 'Depotwert', value: p.value, color: C.gain }, { name: 'Eingezahlt (Einstand)', value: p.invested, color: C.deposit }, { name: 'Wertentwicklung', value: p.perf, color: p.perf >= 0 ? C.gain : C.loss }]} />
              }} />
              <Area type="monotone" dataKey="value" stroke={C.gain} strokeWidth={2} fill="url(#iv)" isAnimationActive={false} />
              <Line type="stepAfter" dataKey="invested" stroke={C.deposit} strokeWidth={1.5} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <Legend items={[{ label: 'Depotwert', color: C.gain }, { label: 'Einzahlungen (Einstand)', color: C.deposit, dashed: true }]} />
          {last && <span className="text-sm text-muted">Wertentwicklung: <Money v={last.perf} signed tone /></span>}
        </div>
      </Card>
      <Card title="Aufteilung">
        {alloc.map(({ p, v }, i) => (
          <div key={p.id} className="py-2">
            <div className="flex justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2 truncate text-ink-2"><span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: colors[i % colors.length] }} />{p.name}</span>
              <span><Money v={v} /> <span className="num ml-1 text-xs text-faint">{total > 0 ? fmtPct(v / total) : ''}</span></span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3"><div className="h-full rounded-full" style={{ width: `${total > 0 ? (v / total) * 100 : 0}%`, background: colors[i % colors.length] }} /></div>
          </div>
        ))}
      </Card>
    </div>
  )
}

function Performance() {
  const db = useDB()
  const L = ledgerOf(db)
  const [period, setPeriod] = useState<'month' | 'year'>('month')
  const [pos, setPos] = useState('all')
  const ids = pos === 'all' ? db.positions.map((p) => p.id) : [pos]
  const now = today()
  const start = L.startDate ? monthKey(L.startDate) : monthKey(now)
  const fromM = period === 'month' ? (addMonthKey(monthKey(now), -11) > start ? addMonthKey(monthKey(now), -11) : start) : start
  const rows = useMemo(() => performance(db, ids, period, fromM, monthKey(now), now), [db, period, fromM, now, pos]) // eslint-disable-line react-hooks/exhaustive-deps
  const label = (k: string) => (period === 'month' ? fmtMonthShort(k) : k)
  return (
    <div className="space-y-5 md:space-y-6">
      <Card title="Wertentwicklung ohne Einzahlungen" sub="Gewinn = Endwert − Anfangswert − Netto-Käufe. Rendite nach Modified Dietz (zeitgewichtete Einzahlungen)." action={<div className="flex flex-wrap gap-2"><Select value={pos} onChange={setPos} options={[{ value: 'all', label: 'Alle' }, ...db.positions.map((p) => ({ value: p.id, label: p.name }))]} className="!h-8 !w-48 text-xs" /><Segmented size="sm" value={period} onChange={setPeriod} options={[{ value: 'month', label: 'Monate' }, { value: 'year', label: 'Jahre' }]} /></div>}>
        <div className="h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="25%">
              <CartesianGrid vertical={false} stroke={C.grid} />
              <XAxis dataKey="key" {...axisProps} tickFormatter={label} />
              <YAxis {...axisProps} width={58} tickFormatter={eurTick} />
              <ReferenceLine y={0} stroke="#3a4458" />
              <Tooltip cursor={{ fill: 'rgba(255,255,255,0.03)' }} content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const r = payload[0].payload as (typeof rows)[number]
                return <TipBox title={period === 'month' ? fmtMonth(r.key) : r.key} rows={[{ name: 'Gewinn/Verlust', value: r.gain, color: r.gain >= 0 ? C.gain : C.loss }, ...(r.pct !== null ? [{ name: 'Rendite', value: r.pct, pct: true }] : []), { name: 'Netto-Käufe', value: r.flows }, { name: 'Wert am Ende', value: r.end }]} />
              }} />
              <Bar dataKey="gain" radius={[3, 3, 3, 3]} isAnimationActive={false}>
                {rows.map((r) => <Cell key={r.key} fill={r.gain >= 0 ? C.gain : C.loss} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Tabelle">
        <Table head={[period === 'month' ? 'Monat' : 'Jahr', 'Anfang', 'Netto-Käufe', 'Ende', 'Gewinn/Verlust', 'Rendite']}>
          {[...rows].reverse().map((r) => (
            <tr key={r.key} className="border-b border-line last:border-0">
              <td className={tdFirst}>{period === 'month' ? fmtMonth(r.key) : r.key}</td>
              <td className={td}><Money v={r.start} /></td>
              <td className={td}><Money v={r.flows} /></td>
              <td className={td}><Money v={r.end} /></td>
              <td className={td}><Money v={r.gain} signed tone /></td>
              <td className={td}><Pct v={r.pct} signed tone /></td>
            </tr>
          ))}
        </Table>
        <p className="mt-3 text-xs text-faint">Genau so aktuell wie die erfassten Depotwerte: Monate ohne neue Bewertung zeigen keine Kursänderung.</p>
      </Card>
    </div>
  )
}

function Taxes() {
  const db = useDB()
  const now = today()
  const [year, setYear] = useState(Number(now.slice(0, 4)))
  const o = taxOverview(db, year, now)
  const vp = db.positions.filter((p) => p.assetType !== 'stock').map((p) => vorabpauschale(db, p, year, now))
  const years = Array.from({ length: 6 }, (_, i) => Number(now.slice(0, 4)) - 4 + i)
  return (
    <div className="space-y-5 md:space-y-6">
      <div className="flex items-center gap-3">
        <Select value={String(year)} onChange={(v) => setYear(Number(v))} options={years.map((y) => ({ value: String(y), label: String(y) }))} className="!w-32" />
        <span className="text-sm text-muted">Vereinfachte Übersicht – keine Steuerberatung.</span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <KpiCard label="Realisierte Gewinne" value={<Money v={o.realized} signed tone />} hint={<>steuerpflichtig <Money v={o.realizedTaxable} /></>} />
        <KpiCard label="Unrealisierte Gewinne" value={<Money v={o.unrealized} signed tone />} hint="erst bei Verkauf steuerrelevant" />
        <KpiCard label="Steuerpflichtige Erträge" value={<Money v={o.taxableTotal} />} hint={<>nach Teilfreistellung</>} />
        <KpiCard label="Geschätzte Steuer" value={<Money v={o.estimatedTax} />} hint={<>gezahlt erfasst: <Money v={o.taxPaid} /></>} />
      </div>
      <Grid cols="lg:grid-cols-2">
        <Card title={`Kapitalerträge ${year}`}>
          <Row label="Zinsen"><Money v={o.interest} /></Row>
          <Row label="Ausschüttungen" sub={<>steuerpflichtig nach Teilfreistellung: <Money v={o.dividendsTaxable} /></>}><Money v={o.dividends} /></Row>
          <Row label="Realisierte Gewinne/Verluste" sub="Durchschnittskostenmethode"><Money v={o.realized} signed /></Row>
          <Row label={`Vorabpauschale ${year - 1} (fließt Anfang ${year} zu)`}><Money v={o.vorabPrevYear} /></Row>
          <Row label={<span className="font-medium text-ink">Summe steuerpflichtig</span>}><Money v={o.taxableTotal} className="font-medium" /></Row>
          <Row label={`Sparer-Pauschbetrag`} sub={<>genutzt <Money v={o.allowanceUsed} /></>}><Money v={o.allowance} /></Row>
          <Row label="Verbleibender Freibetrag"><Money v={o.allowanceLeft} className="text-pos" /></Row>
          <Row label={`Geschätzte Steuer (${fmtPct(db.settings.capitalGainsTax)})`}><Money v={o.estimatedTax} /></Row>
        </Card>
        <Card title="Freistellungsaufträge" action={<Button size="sm" variant="ghost" onClick={() => update((d) => void d.settings.exemptionOrders.push({ institution: 'Neue Bank', amount: 0 }))}>+ Auftrag</Button>}>
          {db.settings.exemptionOrders.map((e, i) => (
            <div key={i} className="grid grid-cols-[1fr_120px_auto] items-center gap-2 border-b border-line py-2 last:border-0">
              <TextInput value={e.institution} onChange={(v) => update((d) => void (d.settings.exemptionOrders[i].institution = v))} />
              <MoneyInput value={e.amount} onChange={(v) => update((d) => void (d.settings.exemptionOrders[i].amount = v ?? 0))} />
              <Button size="sm" variant="ghost" onClick={() => update((d) => void d.settings.exemptionOrders.splice(i, 1))}>×</Button>
            </div>
          ))}
          <div className="mt-3">
            <div className="flex justify-between text-sm"><span className="text-muted">Verteilt</span><span><Money v={o.ordersTotal} /> / <Money v={o.allowance} whole /></span></div>
            <Progress value={o.allowance ? o.ordersTotal / o.allowance : 0} tone={o.ordersTotal > o.allowance ? 'neg' : 'gold'} className="mt-2" />
            {o.ordersTotal > o.allowance && <div className="mt-1 text-xs text-neg">Mehr verteilt als der Pauschbetrag erlaubt.</div>}
          </div>
        </Card>
      </Grid>
      <Card title={`Vorabpauschale ${year}`} sub="Thesaurierende Fonds: Wert 1.1. × Basiszins × 0,7, höchstens der Wertzuwachs; Käufe im Jahr anteilig. Wird Anfang des Folgejahres versteuert.">
        <Table head={['Position', 'Basiszins', 'Wert 1.1.', 'Wert 31.12.', 'Basisertrag', 'Vorabpauschale', 'steuerpflichtig']}>
          {vp.map((r) => (
            <tr key={r.position.id} className="border-b border-line last:border-0">
              <td className={tdFirst}>{r.position.name}{r.estimate && <span className="ml-1 text-xs text-faint">(Schätzung)</span>}</td>
              <td className={td}>{r.basiszins === null ? <span className="text-warn">fehlt</span> : fmtPct(r.basiszins)}</td>
              <td className={td}><Money v={r.startValue} /></td>
              <td className={td}><Money v={r.endValue} /></td>
              <td className={td}><Money v={r.basisertrag} /></td>
              <td className={td}><Money v={r.vorabpauschale} /></td>
              <td className={td}><Money v={r.taxable} /></td>
            </tr>
          ))}
        </Table>
        <p className="mt-3 text-xs text-faint">Basiszinsen (BMF): 2023 2,55 %, 2024 2,29 %, 2025 2,53 %, 2026 3,20 %. Weitere Jahre unter Einstellungen → Annahmen eintragen.</p>
      </Card>
      <Disclaimer>Vereinfachte Schätzung (Abgeltungsteuer inkl. Soli, ohne Kirchensteuer sofern nicht eingestellt, ohne Verlustverrechnungstöpfe). Maßgeblich sind die Steuerbescheinigungen deiner Banken. Keine Steuerberatung.</Disclaimer>
    </div>
  )
}

export default function Investments() {
  const [tab, setTab] = useSubTab<Tab>(TABS, 'positionen')
  return (
    <Page title="Investments">
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'positionen', label: 'Positionen' }, { value: 'entwicklung', label: 'Entwicklung' }, { value: 'performance', label: 'Performance' }, { value: 'steuern', label: 'Steuern' }]} />
      {tab === 'positionen' && <Positions />}
      {tab === 'entwicklung' && <Development />}
      {tab === 'performance' && <Performance />}
      {tab === 'steuern' && <Taxes />}
    </Page>
  )
}
