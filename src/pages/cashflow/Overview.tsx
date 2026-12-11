import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDB } from '../../db/store'
import { addMonthKey, monthKey, monthRange, today } from '../../lib/dates'
import { fmtMonth, fmtMonthShort, fmtPct } from '../../lib/format'
import { budgetVsActual, monthActual, monthlyPlan } from '../../domain/budget'
import { axisProps, C, eurTick, Legend, TipBox } from '../../ui/charts'
import { Button, Card, Empty, Grid, KpiCard, Money, Pct, Progress, Row, Segmented, cx } from '../../ui/kit'

function MonthNav({ value, onChange, year }: { value: string; onChange: (k: string) => void; year: boolean }) {
  const step = year ? 12 : 1
  const label = year ? value.slice(0, 4) : fmtMonth(value)
  return (
    <div className="flex items-center gap-1">
      <Button size="sm" variant="ghost" aria-label="Zurück" onClick={() => onChange(addMonthKey(value, -step))}>
        ‹
      </Button>
      <span className="min-w-[120px] text-center text-sm font-medium">{label}</span>
      <Button size="sm" variant="ghost" aria-label="Weiter" onClick={() => onChange(addMonthKey(value, step))}>
        ›
      </Button>
    </div>
  )
}

export default function Overview({ onAdd }: { onAdd: () => void }) {
  const db = useDB()
  const [mode, setMode] = useState<'month' | 'year'>('month')
  const [k, setK] = useState(monthKey(today()))
  const plan = monthlyPlan(db)
  const cat = (id: string) => db.categories.find((c) => c.id === id)

  const months = useMemo(() => (mode === 'year' ? monthRange(`${k.slice(0, 4)}-01`, `${k.slice(0, 4)}-12`) : [k]), [mode, k])
  const actuals = useMemo(() => months.map((m) => monthActual(db, m)), [db, months])
  const income = actuals.reduce((s, a) => s + a.income, 0)
  const expenses = actuals.reduce((s, a) => s + a.expenses, 0)
  const savings = income - expenses
  const n = months.filter((m) => m <= monthKey(today())).length || 1
  const planSavings = plan.savings * (mode === 'year' ? n : 1)
  const byCat: Record<string, number> = {}
  for (const a of actuals) for (const [c, v] of Object.entries(a.byCategory)) byCat[c] = (byCat[c] ?? 0) + v
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1])
  const budget = mode === 'month' ? budgetVsActual(db, k) : []
  const count = actuals.reduce((s, a) => s + a.count, 0)

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'month', label: 'Monat' }, { value: 'year', label: 'Jahr' }]} />
        <MonthNav value={k} onChange={setK} year={mode === 'year'} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <KpiCard label="Einnahmen" value={<Money v={income} />} hint={mode === 'month' ? <>Plan <Money v={plan.income} /></> : `${n} Monate`} />
        <KpiCard label="Ausgaben" value={<Money v={expenses} />} hint={mode === 'month' ? <>Plan <Money v={plan.fixed + plan.variable} /></> : <>Ø <Money v={expenses / n} /> / Monat</>} />
        <KpiCard label="Gespart" value={<Money v={savings} tone />} hint={<>Plan <Money v={planSavings} /></>} />
        <KpiCard label="Sparquote" value={<Pct v={income > 0 ? savings / income : null} />} hint={`Plan ${fmtPct(plan.savingsRate)}`} />
      </div>

      {count === 0 ? (
        <Empty title={`Keine Buchungen für ${mode === 'year' ? k.slice(0, 4) : fmtMonth(k)}`} action={<Button variant="primary" onClick={onAdd}>Buchung erfassen</Button>}>
          Erfasse Einnahmen und Ausgaben manuell oder importiere den CSV-Export deiner Sparkasse im Tab „Import“. Umbuchungen zwischen eigenen Konten zählen nicht als Ausgabe.
        </Empty>
      ) : (
        <Grid cols="lg:grid-cols-2">
          {mode === 'month' ? (
            <Card title="Budget vs. Ist" sub="Fixkosten und variable Budgets; die Markierung zeigt das anteilige Monatstempo.">
              {budget.length === 0 && <div className="text-sm text-muted">Keine Budgets angelegt.</div>}
              <div className="space-y-4">
                {budget.map((b) => {
                  const over = b.budget > 0 && b.actual > b.budget
                  const ahead = !over && b.budget > 0 && b.actual > b.pace * 1.15 && b.actual - b.pace > 10
                  return (
                    <div key={b.category.id}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="flex items-center gap-2 text-ink-2">
                          <span className="h-2 w-2 rounded-[3px]" style={{ background: b.category.color }} />
                          {b.category.name}
                        </span>
                        <span className="num">
                          <Money v={b.actual} className={over ? 'text-neg' : ''} /> <span className="text-faint">/ <Money v={b.budget} whole /></span>
                        </span>
                      </div>
                      <div className="relative mt-1.5">
                        <Progress value={b.budget > 0 ? b.actual / b.budget : b.actual > 0 ? 1 : 0} tone={over ? 'neg' : ahead ? 'gold' : 'pos'} />
                        {b.budget > 0 && b.pace > 0 && b.pace < b.budget && <span className="absolute -top-0.5 h-2.5 w-px bg-ink/50" style={{ left: `${(b.pace / b.budget) * 100}%` }} />}
                      </div>
                      {(over || ahead) && <div className={cx('mt-1 text-xs', over ? 'text-neg' : 'text-warn')}>{over ? <>überschritten um <Money v={b.actual - b.budget} /></> : <>über dem Monatstempo (anteilig <Money v={b.pace} />)</>}</div>}
                    </div>
                  )
                })}
              </div>
            </Card>
          ) : (
            <Card title="Monate im Vergleich">
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={actuals.map((a) => ({ month: a.month, income: a.income, expenses: -a.expenses, savings: a.savings }))} stackOffset="sign" margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap="25%">
                    <CartesianGrid vertical={false} stroke={C.grid} />
                    <XAxis dataKey="month" {...axisProps} tickFormatter={fmtMonthShort} />
                    <YAxis {...axisProps} width={58} tickFormatter={eurTick} />
                    <ReferenceLine y={0} stroke="#3a4458" />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null
                        const p = payload[0].payload as { month: string; income: number; expenses: number; savings: number }
                        return <TipBox title={fmtMonth(p.month)} rows={[{ name: 'Einnahmen', value: p.income, color: C.gain }, { name: 'Ausgaben', value: -p.expenses, color: C.loss }, { name: 'Gespart', value: p.savings, color: C.deposit }]} />
                      }}
                    />
                    <Bar dataKey="income" stackId="a" fill={C.gain} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="expenses" stackId="a" fill={C.loss} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2">
                <Legend items={[{ label: 'Einnahmen', color: C.gain }, { label: 'Ausgaben', color: C.loss }]} />
              </div>
            </Card>
          )}

          <Card title="Ausgaben nach Kategorie">
            {cats.length === 0 && <div className="text-sm text-muted">Keine Ausgaben.</div>}
            {cats.map(([id, v]) => (
              <Row key={id} label={<span className="flex items-center gap-2"><span className="h-2 w-2 rounded-[3px]" style={{ background: cat(id)?.color ?? '#6f7789' }} />{cat(id)?.name ?? 'Ohne Kategorie'}</span>}>
                <Money v={v} /> <span className="num ml-2 text-xs text-faint">{expenses > 0 ? fmtPct(v / expenses) : ''}</span>
              </Row>
            ))}
            {Object.keys(actuals.reduce((s, a) => ({ ...s, ...a.incomeByCategory }), {})).length > 0 && (
              <div className="mt-5">
                <div className="mb-1 text-[12px] font-medium uppercase tracking-[0.08em] text-muted">Einnahmen</div>
                {Object.entries(
                  actuals.reduce<Record<string, number>>((s, a) => {
                    for (const [c, v] of Object.entries(a.incomeByCategory)) s[c] = (s[c] ?? 0) + v
                    return s
                  }, {}),
                )
                  .sort((a, b) => b[1] - a[1])
                  .map(([id, v]) => (
                    <Row key={id} label={cat(id)?.name ?? 'Sonstige Einnahmen'}>
                      <Money v={v} />
                    </Row>
                  ))}
              </div>
            )}
          </Card>
        </Grid>
      )}
    </div>
  )
}
