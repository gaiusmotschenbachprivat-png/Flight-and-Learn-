import { useMemo, useState } from 'react'
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDB } from '../db/store'
import { addDays, addMonthKey, monthEnd, monthKey, today } from '../lib/dates'
import { fmtDate, fmtMonth, fmtMonthShort, fmtPct } from '../lib/format'
import { monthlyPlan, savingsStats } from '../domain/budget'
import { avgCashRate, goalStatuses, nextGoal } from '../domain/goals'
import { positionStats } from '../domain/investments'
import { ledgerOf } from '../domain/ledger'
import { activePhase, allocationFor, isBooked, realContext, simulate } from '../domain/savingsPlan'
import { decompose, GROUP_LABEL, history, monthlyChanges, RANGES, rangeStart, totalsAt, type Group, type Range } from '../domain/wealth'
import { axisProps, C, eurTick, Legend, TipBox } from '../ui/charts'
import { Badge, Button, Card, Disclaimer, Grid, KpiCard, Money, Note, Page, Pct, Progress, Row, Segmented, Stat } from '../ui/kit'
import { go } from '../ui/router'

const GROUPS: Group[] = ['checking', 'cash', 'etf', 'fund', 'other']
const GROUP_COLOR: Record<Group, string> = { checking: '#8a91a2', cash: C.interest, etf: C.gain, fund: C.third, other: C.deposit, liability: C.loss }

export default function Dashboard() {
  const db = useDB()
  const now = today()
  const [range, setRange] = useState<Range>('6M')
  const L = ledgerOf(db)
  const t = totalsAt(db, now)
  const prevMonthEnd = monthEnd(addMonthKey(monthKey(now), -1))
  const prev = totalsAt(db, prevMonthEnd)
  const tracked = L.startDate !== null && L.startDate <= prevMonthEnd
  const change = t.net - prev.net
  const plan = monthlyPlan(db)
  const stats = savingsStats(db, now)

  const from = rangeStart(range, now, L.startDate)
  const hist = useMemo(() => history(db, from, now), [db, from, now])
  const dec = useMemo(() => decompose(db, from, now), [db, from, now])
  const months = useMemo(() => monthlyChanges(db, monthKey(addDays(from, 1)), monthKey(now)), [db, from, now])

  const sim = useMemo(() => simulate(db, 180, { annualReturn: db.settings.defaultReturn, cashInterest: avgCashRate(db) }, now), [db, now])
  const goals = useMemo(() => goalStatuses(db, now, sim), [db, now, sim])
  const next = nextGoal(goals)
  const emergency = goals.find((g) => g.goal.id === 'goal-emergency') ?? goals.find((g) => /notgroschen/i.test(g.goal.name))

  const etfStats = db.positions.filter((p) => !p.archived).map((p) => positionStats(db, p, now))
  const totalGain = etfStats.reduce((s, x) => s + x.gain, 0)
  const etfDeposits = db.positions.filter((p) => p.assetType === 'etf').map((p) => positionStats(db, p, now)).reduce((s, x) => s + x.totalDeposits, 0)

  const ctx = realContext(db, now)
  const phase = activePhase(db, ctx)
  const alloc = allocationFor(db, ctx)
  const booked = isBooked(db, monthKey(now))

  const decRows = [
    { key: 'savings', label: 'Eigene Sparleistung', v: dec.savings, color: C.deposit },
    { key: 'third', label: 'Einzahlungen Dritter (Eltern → Deka)', v: dec.thirdParty, color: C.third },
    { key: 'interest', label: 'Zinsen', v: dec.interest, color: C.interest },
    { key: 'gain', label: 'Kursgewinne & Ausschüttungen', v: dec.marketGain, color: C.gain },
    { key: 'loss', label: 'Kursverluste', v: dec.marketLoss, color: C.loss },
    { key: 'fees', label: 'Gebühren & Steuern', v: -dec.feesTaxes, color: C.other },
    { key: 'other', label: 'Sonstige Veränderungen', v: dec.other, color: C.other },
  ]
  const greeting = db.settings.displayName ? `Hallo ${db.settings.displayName}` : 'Übersicht'

  return (
    <Page title={greeting} subtitle={`Stand ${fmtDate(now)}`} actions={<Button size="sm" onClick={() => go('review')}>Weekly Review</Button>}>
      {/* hero */}
      <Card>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <Stat
              size="lg"
              label="Nettovermögen"
              value={<Money v={t.net} />}
              hint={
                tracked ? (
                  <span className="text-[13px]">
                    <Money v={change} signed tone /> <span className="text-faint">·</span> <Pct v={prev.net ? change / Math.abs(prev.net) : null} signed tone /> <span className="text-faint">seit {fmtMonth(monthKey(prevMonthEnd))}</span>
                  </span>
                ) : (
                  <span className="text-[13px]">Vergleich zum Vormonat ab dem ersten vollen Monat</span>
                )
              }
            />
            <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              <Stat size="sm" label="Gesamtvermögen" value={<Money v={t.gross} />} />
              <Stat size="sm" label="Liquide" value={<Money v={t.liquid} />} />
              <Stat size="sm" label="Investiert" value={<Money v={t.invested} />} />
              <Stat size="sm" label="Verbindlichkeiten" value={<Money v={t.liabilities} />} />
            </div>
          </div>
          <div className="space-y-2.5 lg:border-l lg:border-line lg:pl-6">
            {GROUPS.filter((g) => t.groups[g] !== 0 || g !== 'other').map((g) => (
              <div key={g}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="flex items-center gap-2 text-ink-2">
                    <span className="h-2 w-2 rounded-[3px]" style={{ background: GROUP_COLOR[g] }} />
                    {GROUP_LABEL[g]}
                  </span>
                  <span>
                    <Money v={t.groups[g]} /> <span className="num ml-1 text-xs text-faint">{t.gross > 0 ? fmtPct(t.groups[g] / t.gross) : ''}</span>
                  </span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full" style={{ width: `${t.gross > 0 ? Math.max(0, (t.groups[g] / t.gross) * 100) : 0}%`, background: GROUP_COLOR[g] }} />
                </div>
              </div>
            ))}
            {t.liabilities > 0 && (
              <div className="flex items-baseline justify-between border-t border-line pt-2 text-sm">
                <span className="text-ink-2">Verbindlichkeiten (abgezogen)</span>
                <Money v={-t.liabilities} className="text-neg" />
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <KpiCard label="Geplante Sparleistung / Monat" value={<Money v={plan.savings} />} hint={<>Sparquote {fmtPct(plan.savingsRate)} · ohne Deka-Rate der Eltern</>} />
        <KpiCard
          label="Ø Sparleistung (tatsächlich)"
          value={stats.avgMonthlySavings === null ? <span className="text-faint">–</span> : <Money v={stats.avgMonthlySavings} />}
          hint={stats.months ? `Ø der letzten ${stats.months} Monat${stats.months > 1 ? 'e' : ''} · Quote ${stats.avgSavingsRate === null ? '–' : fmtPct(stats.avgSavingsRate)}` : 'Sobald ein Monat mit Buchungen abgeschlossen ist'}
        />
        <KpiCard label="ETF-Einzahlungen gesamt" value={<Money v={etfDeposits} />} hint="Summe aller ETF-Käufe" />
        <KpiCard label="Gewinn/Verlust Investments" value={<Money v={totalGain} signed tone />} hint="Unrealisiert, alle Positionen" />
      </div>

      {/* history chart */}
      <Card
        title="Vermögensentwicklung"
        action={<Segmented size="sm" value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r.id, label: r.label }))} />}
      >
        <div className="h-[260px] md:h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={hist} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="nw" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.line} stopOpacity={0.16} />
                  <stop offset="100%" stopColor={C.line} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={C.grid} />
              <XAxis dataKey="date" {...axisProps} tickFormatter={(d: string) => (range === '1M' || range === '3M' ? `${d.slice(8, 10)}.${d.slice(5, 7)}.` : fmtMonthShort(d.slice(0, 7)))} minTickGap={28} />
              <YAxis {...axisProps} width={58} tickFormatter={eurTick} domain={['auto', 'auto']} />
              <Tooltip
                cursor={{ stroke: '#3a4458', strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null
                  const p = payload[0].payload as (typeof hist)[number]
                  return (
                    <TipBox
                      title={fmtDate(p.date)}
                      rows={[
                        { name: 'Nettovermögen', value: p.net, color: C.line },
                        { name: 'Einzahlungen & Bestand', value: p.contributed, color: C.deposit },
                        { name: 'Performance (Zins/Kurs)', value: p.performance, color: p.performance >= 0 ? C.gain : C.loss },
                        { name: 'Liquide', value: p.liquid },
                        { name: 'Investiert', value: p.invested },
                      ]}
                      footer={p.beforeStart ? 'Vor Beginn der Aufzeichnung' : undefined}
                    />
                  )
                }}
              />
              <Area type="monotone" dataKey="net" stroke={C.line} strokeWidth={2} fill="url(#nw)" isAnimationActive={false} />
              <Line type="monotone" dataKey="contributed" stroke={C.deposit} strokeWidth={1.5} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3">
          <Legend items={[{ label: 'Nettovermögen', color: C.line }, { label: 'Einzahlungen & Anfangsbestand', color: C.deposit, dashed: true }]} />
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 border-t border-line pt-5 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-[13px] text-muted">Veränderung im Zeitraum</span>
              <Money v={dec.change} signed tone className="text-sm font-medium" />
            </div>
            {decRows.map((r) => (
              <Row key={r.key} label={<span className="flex items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: r.color }} />{r.label}</span>}>
                <Money v={r.v} signed tone={r.key !== 'savings' && r.key !== 'third'} className={r.key === 'savings' || r.key === 'third' ? 'text-ink' : ''} />
              </Row>
            ))}
          </div>
          <div className="min-w-0">
            <div className="mb-2 text-[13px] text-muted">Monatliche Zusammensetzung</div>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={months.map((m) => ({ ...m, fees: -m.feesTaxes }))} stackOffset="sign" margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
                  <CartesianGrid vertical={false} stroke={C.grid} />
                  <XAxis dataKey="month" {...axisProps} tickFormatter={fmtMonthShort} minTickGap={8} />
                  <YAxis {...axisProps} width={58} tickFormatter={eurTick} />
                  <ReferenceLine y={0} stroke="#3a4458" />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const m = payload[0].payload as (typeof months)[number]
                      return (
                        <TipBox
                          title={fmtMonth(m.month)}
                          rows={[
                            { name: 'Eigene Sparleistung', value: m.savings, color: C.deposit },
                            { name: 'Zinsen', value: m.interest, color: C.interest },
                            { name: 'Kursgewinne', value: m.marketGain, color: C.gain },
                            { name: 'Dritte (Eltern)', value: m.thirdParty, color: C.third },
                            { name: 'Kursverluste', value: m.marketLoss, color: C.loss },
                            { name: 'Gebühren/Steuern', value: -m.feesTaxes },
                            { name: 'Sonstige', value: m.other, color: C.other },
                          ]}
                          footer={<span>Veränderung gesamt: <Money v={m.change} signed /></span>}
                        />
                      )
                    }}
                  />
                  <Bar dataKey="savings" stackId="a" fill={C.deposit} isAnimationActive={false} stroke={C.surface} strokeWidth={1} />
                  <Bar dataKey="interest" stackId="a" fill={C.interest} isAnimationActive={false} stroke={C.surface} strokeWidth={1} />
                  <Bar dataKey="marketGain" stackId="a" fill={C.gain} isAnimationActive={false} stroke={C.surface} strokeWidth={1} />
                  <Bar dataKey="thirdParty" stackId="a" fill={C.third} isAnimationActive={false} stroke={C.surface} strokeWidth={1} />
                  <Bar dataKey="marketLoss" stackId="a" fill={C.loss} isAnimationActive={false} stroke={C.surface} strokeWidth={1} />
                  <Bar dataKey="fees" stackId="a" fill={C.other} isAnimationActive={false} stroke={C.surface} strokeWidth={1} />
                  <Bar dataKey="other" stackId="a" fill="#454d5e" isAnimationActive={false} stroke={C.surface} strokeWidth={1} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2">
              <Legend items={[{ label: 'Sparleistung', color: C.deposit }, { label: 'Zinsen', color: C.interest }, { label: 'Kursgewinne', color: C.gain }, { label: 'Dritte', color: C.third }, { label: 'Kursverluste', color: C.loss }, { label: 'Sonstige', color: '#454d5e' }]} />
            </div>
          </div>
        </div>
        {L.startDate && from < L.startDate && <div className="mt-4 text-xs text-faint">Die Aufzeichnung beginnt am {fmtDate(L.startDate)}; davor zeigt die Grafik die Anfangsbestände.</div>}
      </Card>

      <Grid cols="lg:grid-cols-3">
        {/* savings plan this month */}
        <Card title="Sparplan diesen Monat" action={<Badge tone={booked ? 'pos' : 'gold'}>{booked ? 'gebucht' : 'offen'}</Badge>}>
          <div className="mb-3 text-sm font-medium text-ink">{phase?.name ?? 'Keine aktive Phase'}</div>
          {alloc.lines.length ? (
            alloc.lines.map((l) => (
              <Row key={l.allocation.id} label={l.allocation.label} sub={l.note}>
                <Money v={l.amount} />
              </Row>
            ))
          ) : (
            <p className="text-[13px] leading-relaxed text-muted">{phase?.description ?? 'Keine Sparplan-Phase aktiv.'}</p>
          )}
          {alloc.keptOnSource > 0 && (
            <Row label="Bleibt auf dem Girokonto (Puffer)">
              <Money v={alloc.keptOnSource} />
            </Row>
          )}
          {alloc.lines.length > 0 && alloc.difference !== 0 && (
            <div className="mt-2 text-xs text-faint">
              {alloc.difference > 0 ? <>Überschuss von <Money v={alloc.difference} /> bleibt auf dem Cash-Konto.</> : <>Plan übersteigt die geplante Sparleistung um <Money v={-alloc.difference} />.</>}
            </div>
          )}
          <Button size="sm" className="mt-4 w-full" onClick={() => go('prognose', 'sparplan')}>
            {booked || !alloc.lines.length ? 'Sparplan ansehen' : 'Sparrate buchen'}
          </Button>
        </Card>

        {/* goals */}
        <Card title="Ziele" action={<Button size="sm" variant="ghost" onClick={() => go('ziele')}>Alle</Button>}>
          {emergency && (
            <div className="mb-5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-ink-2">Notgroschen</span>
                <span>
                  <Money v={emergency.current} whole /> <span className="text-faint">/ <Money v={emergency.goal.target} whole /></span>
                </span>
              </div>
              <Progress value={emergency.progress} tone={emergency.reached ? 'pos' : 'gold'} className="mt-2" />
              <div className="mt-1.5 text-xs text-faint">{emergency.reached ? 'Erreicht' : emergency.estimate ? `Voraussichtlich ${fmtDate(emergency.estimate)}` : 'Kein Termin absehbar'}</div>
            </div>
          )}
          {next && next.goal.id !== emergency?.goal.id && (
            <div>
              <div className="flex items-baseline justify-between text-sm">
                <span className="truncate text-ink-2">Nächstes Ziel: {next.goal.name}</span>
                <Pct v={next.progress} />
              </div>
              <Progress value={next.progress} className="mt-2" />
              <div className="mt-1.5 text-xs text-faint">
                Es fehlen <Money v={next.missing} whole />
                {next.estimate ? ` · voraussichtlich ${fmtDate(next.estimate)}` : ''}
              </div>
            </div>
          )}
          {!next && <Note>Alle Ziele erreicht – Zeit für neue Ziele.</Note>}
        </Card>

        {/* forecast */}
        <Card title="Prognose" sub={`Modellrechnung: Sparplan-Phasen, ${fmtPct(db.settings.defaultReturn)} p. a. auf Investments, ${fmtPct(avgCashRate(db))} Cash-Zins`}>
          {[5, 10, 15].map((y) => {
            const m = sim[y * 12 - 1]
            return (
              <Row key={y} label={`In ${y} Jahren`}>
                <div>
                  <Money v={m?.net} whole className="font-medium" />
                  <div className="text-xs text-faint">
                    <Money v={m?.invested} whole /> investiert
                  </div>
                </div>
              </Row>
            )
          })}
          <div className="mt-3">
            <Disclaimer>Keine Garantie – reale Renditen schwanken. Szenarien unter Vermögensprognose.</Disclaimer>
          </div>
        </Card>
      </Grid>

      {/* accounts quick view */}
      <Card title="Konten" action={<Button size="sm" variant="ghost" onClick={() => go('konten')}>Verwalten</Button>}>
        <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
          {db.accounts
            .filter((a) => !a.archived)
            .sort((a, b) => a.order - b.order)
            .map((a) => {
              const v = t.byAccount[a.id] ?? 0
              const below = a.minBalance !== undefined && v < a.minBalance
              return (
                <Row key={a.id} label={`${a.institution} · ${a.name}`} sub={a.lastSyncError ? <span className="text-neg">Sync-Fehler</span> : a.lastSyncAt ? `aktualisiert ${fmtDate(a.lastSyncAt.slice(0, 10))}` : 'noch nicht aktualisiert'}>
                  <Money v={a.kind === 'liability' ? -v : v} className={below ? 'text-warn' : ''} />
                  {below && <div className="text-[11px] text-warn">unter <Money v={a.minBalance} whole /></div>}
                </Row>
              )
            })}
        </div>
      </Card>
    </Page>
  )
}
