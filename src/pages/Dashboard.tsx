import { useMemo, useState, type ReactNode } from 'react'
import { Area, ComposedChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDB } from '../db/store'
import { addMonthKey, diffDays, monthEnd, monthKey, today } from '../lib/dates'
import { fmtDate, fmtMonth, fmtMonthShort } from '../lib/format'
import { expenseTable } from '../domain/budget'
import { avgCashRate, goalStatuses, nextGoal } from '../domain/goals'
import { ledgerOf } from '../domain/ledger'
import { activePhase, allocationFor, isBooked, realContext, simulate } from '../domain/savingsPlan'
import { decompose, history, RANGES, rangeStart, totalsAt, type Range } from '../domain/wealth'
import { axisProps, C, eurTick, Legend, TipBox } from '../ui/charts'
import { NavIcon } from '../ui/icons'
import { Badge, Button, Card, Grid, Money, Note, Page, Pct, Progress, Row, Segmented, cx } from '../ui/kit'
import { openQuickExpense, openQuickIncome } from '../ui/quick'
import { go } from '../ui/router'

function Action({ icon, label, sub, onClick, primary, wide, pos }: { icon: ReactNode; label: string; sub?: ReactNode; onClick: () => void; primary?: boolean; wide?: boolean; pos?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        'flex min-h-[60px] rounded-[var(--radius-card)] border text-left transition-colors',
        wide ? 'flex-row items-center gap-3 px-4 py-3' : 'flex-col items-start gap-2 p-3 xl:flex-row xl:items-center xl:gap-3 xl:px-4',
        primary ? 'border-gold/50 bg-gold/10 hover:bg-gold/15' : 'border-line bg-surface hover:border-line-strong',
      )}
    >
      <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', primary ? 'bg-gold text-[#16130c]' : pos ? 'bg-pos/15 text-pos' : 'bg-surface-2 text-gold')}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[13.5px] font-medium leading-snug text-ink">{label}</span>
        {sub && <span className={cx('truncate text-xs text-faint', wide ? 'block' : 'hidden xl:block')}>{sub}</span>}
      </span>
    </button>
  )
}

export default function Dashboard() {
  const db = useDB()
  const now = today()
  const k = monthKey(now)
  const L = ledgerOf(db)
  const t = totalsAt(db, now)
  const prevMonthEnd = monthEnd(addMonthKey(k, -1))
  const prev = totalsAt(db, prevMonthEnd)
  const tracked = L.startDate !== null && L.startDate <= prevMonthEnd
  const change = t.net - prev.net

  // this month
  const table = useMemo(() => expenseTable(db, [k]), [db, k])
  const cats = db.categories.filter((c) => c.kind === 'expense')
  const spent = table.monthExpenses(k)
  const planned = cats.reduce((s, c) => s + (table.plan[c.id] ?? 0), 0)
  const top = cats
    .map((c) => ({ c, v: table.cells[c.id]?.[k] ?? 0, plan: table.plan[c.id] ?? 0 }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v)
  const saved = table.monthSaved(k)

  // savings plan + goals
  const ctx = realContext(db, now)
  const phase = activePhase(db, ctx)
  const alloc = allocationFor(db, ctx)
  const booked = isBooked(db, k)
  const sim = useMemo(() => simulate(db, 180, { annualReturn: db.settings.defaultReturn, cashInterest: avgCashRate(db) }, now), [db, now])
  const goals = useMemo(() => goalStatuses(db, now, sim), [db, now, sim])
  const next = nextGoal(goals)
  const shownGoals = goals.filter((g) => !g.goal.archived).slice(0, 3)

  // history only makes sense with some recorded time
  const trackedDays = L.startDate ? diffDays(L.startDate, now) : 0
  const accounts = db.accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order)
  const greeting = db.settings.displayName ? `Hallo ${db.settings.displayName}` : 'Übersicht'

  return (
    <Page title={greeting} subtitle={`Stand ${fmtDate(now)}`}>
      {/* net worth + accounts */}
      <Card>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <div className="text-[12px] font-medium uppercase tracking-[0.08em] text-muted">Nettovermögen</div>
            <div className="num mt-1.5 text-[34px] font-semibold leading-none tracking-tight text-ink md:text-[40px]">
              <Money v={t.net} />
            </div>
            <div className="mt-2 text-[13px] text-muted">
              {tracked ? (
                <>
                  <Money v={change} signed tone /> <span className="text-faint">·</span> <Pct v={prev.net ? change / Math.abs(prev.net) : null} signed tone /> seit {fmtMonth(monthKey(prevMonthEnd))}
                </>
              ) : (
                'Vergleich zum Vormonat ab dem ersten vollen Monat'
              )}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-surface-2/70 px-3 py-2.5">
                <div className="text-[11.5px] text-faint">Liquide</div>
                <div className="num text-[15px] font-medium"><Money v={t.liquid} /></div>
              </div>
              <div className="rounded-xl bg-surface-2/70 px-3 py-2.5">
                <div className="text-[11.5px] text-faint">Investiert</div>
                <div className="num text-[15px] font-medium"><Money v={t.invested} /></div>
              </div>
            </div>
          </div>
          <div className="lg:border-l lg:border-line lg:pl-6">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[12px] font-medium uppercase tracking-[0.08em] text-muted">Konten</span>
              <Button size="sm" variant="ghost" onClick={() => go('konten')}>Verwalten</Button>
            </div>
            {accounts.map((a) => {
              const v = t.byAccount[a.id] ?? 0
              const below = a.minBalance !== undefined && v < a.minBalance
              return (
                <button key={a.id} onClick={() => go('konten')} className="flex w-full items-center justify-between gap-3 border-b border-line py-2.5 text-left last:border-b-0">
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-ink">{a.name}</span>
                    <span className="block truncate text-[11.5px] text-faint">{a.institution}{a.lastSyncError ? ' · Importfehler' : ''}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <Money v={a.kind === 'liability' ? -v : v} className={cx('text-sm', below && 'text-warn')} />
                    {below && <span className="block text-[11px] text-warn">unter <Money v={a.minBalance} whole /></span>}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </Card>

      {/* quick actions */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="grid grid-cols-1 gap-3">
          <Action wide pos icon={<NavIcon id="plus" />} label="Einnahme eintragen" sub="z. B. Nebenjob, Geschenk, Rückzahlung" onClick={() => openQuickIncome()} />
          <Action wide primary icon={<NavIcon id="plus" />} label="Ausgabe eintragen" sub="Betrag und Kategorie" onClick={() => openQuickExpense()} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Action icon={<NavIcon id="cashflow" />} label="Ausgaben-Tabelle" sub={`${fmtMonth(k)} nach Kategorien`} onClick={() => go('cashflow', 'tabelle')} />
          <Action icon={<NavIcon id="konten" />} label="Kontostände" sub="aus der Banking-App übernehmen" onClick={() => go('konten')} />
          <Action icon={<NavIcon id="prognose" />} label={booked ? 'Sparrate gebucht' : 'Sparrate buchen'} sub={phase?.name ?? 'Sparplan'} onClick={() => go('prognose', 'sparplan')} />
        </div>
      </div>

      <Grid cols="lg:grid-cols-[1.25fr_1fr]">
        {/* this month */}
        <Card title={`Ausgaben ${fmtMonth(k)}`} action={<Button size="sm" variant="ghost" onClick={() => go('cashflow', 'tabelle')}>Alle Kategorien</Button>}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="num text-2xl font-semibold"><Money v={spent} /></div>
              <div className="text-xs text-faint">{planned > 0 ? <>von <Money v={planned} /> geplant (Budgets + Fixkosten)</> : 'noch kein Budget geplant'}</div>
            </div>
            {planned > 0 && (
              <div className="text-right">
                <div className={cx('num text-sm font-medium', spent > planned ? 'text-neg' : 'text-pos')}><Money v={Math.abs(planned - spent)} /></div>
                <div className="text-xs text-faint">{spent > planned ? 'über Plan' : 'noch übrig'}</div>
              </div>
            )}
          </div>
          {planned > 0 && <Progress value={Math.min(1, spent / planned)} tone={spent > planned ? 'neg' : 'gold'} className="mt-3" />}
          <div className="mt-4">
            {top.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line px-4 py-5 text-center">
                <div className="text-sm text-ink-2">Diesen Monat noch nichts eingetragen.</div>
                <Button size="sm" variant="primary" className="mt-3" onClick={() => openQuickExpense()}>Erste Ausgabe eintragen</Button>
              </div>
            ) : (
              top.slice(0, 6).map(({ c, v, plan }) => (
                <button key={c.id} onClick={() => openQuickExpense({ categoryId: c.id })} className="block w-full border-b border-line py-2 text-left last:border-b-0" aria-label={`${c.name}: weitere Ausgabe eintragen`}>
                  <span className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />
                      <span className="truncate text-ink-2">{c.name}</span>
                    </span>
                    <span className="num shrink-0">
                      <Money v={v} />
                      {plan > 0 && <span className="text-xs text-faint"> / <Money v={plan} whole /></span>}
                    </span>
                  </span>
                  {plan > 0 && <Progress value={Math.min(1, v / plan)} tone={v > plan ? 'neg' : 'gold'} className="mt-1.5" />}
                </button>
              ))
            )}
          </div>
          {saved > 0 && (
            <div className="mt-3 flex items-center justify-between rounded-xl bg-pos/10 px-3 py-2 text-[13px]">
              <span className="text-ink-2">Gespart & investiert</span>
              <Money v={saved} className="font-medium text-pos" />
            </div>
          )}
        </Card>

        <div className="space-y-5 md:space-y-6">
          {/* savings plan */}
          <Card title="Sparplan diesen Monat" action={<Badge tone={booked ? 'pos' : 'gold'}>{booked ? 'gebucht' : 'offen'}</Badge>}>
            <div className="mb-2 text-sm font-medium text-ink">{phase?.name ?? 'Keine aktive Phase'}</div>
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
            <Button size="sm" variant={booked || !alloc.lines.length ? 'secondary' : 'primary'} className="mt-3 w-full" onClick={() => go('prognose', 'sparplan')}>
              {booked || !alloc.lines.length ? 'Sparplan ansehen' : 'Sparrate buchen'}
            </Button>
          </Card>

          {/* goals */}
          <Card title="Ziele" action={<Button size="sm" variant="ghost" onClick={() => go('prognose', 'ziele')}>Alle</Button>}>
            {shownGoals.length === 0 && <Note>Noch keine Ziele angelegt.</Note>}
            <div className="space-y-4">
              {shownGoals.map((g) => (
                <div key={g.goal.id}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate text-ink-2">{g.goal.name}</span>
                    <span className="num shrink-0">
                      <Money v={g.current} whole /> <span className="text-faint">/ <Money v={g.goal.target} whole /></span>
                    </span>
                  </div>
                  <Progress value={g.progress} tone={g.reached ? 'pos' : 'gold'} className="mt-1.5" />
                  <div className="mt-1 text-xs text-faint">{g.reached ? 'Erreicht' : g.estimate ? `Voraussichtlich ${fmtDate(g.estimate)}` : 'Kein Termin absehbar'}</div>
                </div>
              ))}
            </div>
            {!next && shownGoals.length > 0 && <div className="mt-3 text-xs text-pos">Alle Ziele erreicht.</div>}
          </Card>
        </div>
      </Grid>

      {trackedDays >= 14 ? (
        <History />
      ) : (
        <Note>
          Der Vermögensverlauf erscheint hier, sobald WEALTH mindestens zwei Wochen Daten hat
          {L.startDate ? ` (Aufzeichnung seit ${fmtDate(L.startDate)})` : ''}. Pflege dafür regelmäßig deine Kontostände – am einfachsten im Weekly Review am Sonntag.
        </Note>
      )}
    </Page>
  )
}

function History() {
  const db = useDB()
  const now = today()
  const L = ledgerOf(db)
  const [range, setRange] = useState<Range>('6M')
  const [details, setDetails] = useState(false)
  const from = rangeStart(range, now, L.startDate)
  const hist = useMemo(() => history(db, from, now), [db, from, now])
  const dec = useMemo(() => decompose(db, from, now), [db, from, now])
  const rows = [
    { key: 'savings', label: 'Eigene Sparleistung', v: dec.savings, color: C.deposit, tone: false },
    { key: 'third', label: 'Einzahlungen der Eltern (Deka)', v: dec.thirdParty, color: C.third, tone: false },
    { key: 'interest', label: 'Zinsen', v: dec.interest, color: C.interest, tone: true },
    { key: 'gain', label: 'Kursgewinne & Ausschüttungen', v: dec.marketGain, color: C.gain, tone: true },
    { key: 'loss', label: 'Kursverluste', v: dec.marketLoss, color: C.loss, tone: true },
    { key: 'fees', label: 'Gebühren & Steuern', v: -dec.feesTaxes, color: C.other, tone: true },
    { key: 'other', label: 'Sonstige Veränderungen', v: dec.other, color: C.other, tone: true },
  ].filter((r) => r.v !== 0)
  return (
    <Card title="Vermögensentwicklung" sub={<>Veränderung im Zeitraum: <Money v={dec.change} signed tone /></>}>
      <div className="mb-3">
        <Segmented size="sm" value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r.id, label: r.label }))} />
      </div>
      <div className="h-[240px] md:h-[300px]">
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
            <YAxis {...axisProps} width={62} tickFormatter={eurTick} domain={['auto', 'auto']} />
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
        <Legend items={[{ label: 'Nettovermögen', color: C.line }, { label: 'Eingezahlt & Anfangsbestand', color: C.deposit, dashed: true }]} />
      </div>
      {rows.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <button className="flex h-9 items-center gap-1 text-[13px] text-muted hover:text-ink" onClick={() => setDetails((v) => !v)} aria-expanded={details}>
            {details ? '▾' : '▸'} Woher kommt die Veränderung?
          </button>
          {details &&
            rows.map((r) => (
              <Row key={r.key} label={<span className="flex items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: r.color }} />{r.label}</span>}>
                <Money v={r.v} signed tone={r.tone} />
              </Row>
            ))}
        </div>
      )}
      {L.startDate && from < L.startDate && <div className="mt-3 text-xs text-faint">Aufzeichnung seit {fmtDate(L.startDate)}; davor zeigt die Grafik die Anfangsbestände.</div>}
    </Card>
  )
}
