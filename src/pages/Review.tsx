import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { WeeklyReview } from '../db/schema'
import { update, useDB } from '../db/store'
import { addDays, today, weekday } from '../lib/dates'
import { fmtDate, fmtDateTime, round2 } from '../lib/format'
import { uid } from '../lib/id'
import { isDepot, ledgerOf } from '../domain/ledger'
import { buildReview } from '../domain/review'
import { axisProps, C, eurTick, TipBox } from '../ui/charts'
import { Badge, Button, Card, DateInput, Empty, Field, Grid, KpiCard, Money, MoneyInput, Note, Page, Progress, Row, TextArea, toast, useConfirm, cx } from '../ui/kit'
import { go } from '../ui/router'

const STEPS = ['Kontostände', 'Auswertung', 'Abschluss'] as const

function Wizard({ onDone }: { onDone: () => void }) {
  const db = useDB()
  const L = ledgerOf(db)
  const [date, setDate] = useState(today())
  const [step, setStep] = useState(0)
  const accounts = db.accounts.filter((a) => !a.archived)
  const positions = db.positions.filter((p) => !p.archived)
  const initial = useMemo(() => {
    const v: Record<string, number | null> = {}
    for (const a of accounts) if (!isDepot(a)) v[a.id] = round2(a.kind === 'liability' ? -L.accountValue(a.id, date) : L.accountValue(a.id, date))
    for (const p of positions) v[p.id] = round2(L.positionValue(p.id, date))
    return v
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date])
  const [values, setValues] = useState<Record<string, number | null>>(initial)
  const [note, setNote] = useState('')
  const draft = useMemo(() => (step > 0 ? buildReview(db, date) : null), [db, date, step])
  const unconfirmed = db.transactions.filter((t) => t.suggested).length

  const confirmBalances = () => {
    update((d) => {
      for (const a of accounts) {
        if (isDepot(a)) continue
        const v = values[a.id] ?? initial[a.id]
        if (v === null || v === undefined) continue
        const prev = d.anchors.find((x) => x.accountId === a.id && x.date === date)
        d.anchors = d.anchors.filter((x) => x !== prev)
        d.anchors.push({ id: uid('anc-'), accountId: a.id, date, value: v, source: prev?.source === 'setup' ? 'setup' : 'review' })
        const acc = d.accounts.find((x) => x.id === a.id)!
        acc.lastSyncAt = new Date().toISOString()
      }
      for (const p of positions) {
        const v = values[p.id] ?? initial[p.id]
        if (v === null || v === undefined) continue
        const prev = d.valuations.find((x) => x.positionId === p.id && x.date === date)
        if (prev && Math.abs(prev.value - v) < 0.005) continue
        d.valuations = d.valuations.filter((x) => x !== prev)
        d.valuations.push({ id: uid('val-'), positionId: p.id, date, value: v, price: prev?.price, source: prev?.source === 'setup' ? 'setup' : 'review' })
      }
    })
    setStep(1)
  }

  const finish = () => {
    if (!draft) return
    const r: WeeklyReview = {
      id: uid('rev-'),
      date,
      completedAt: new Date().toISOString(),
      balances: draft.balances,
      netWorth: draft.netWorth,
      liquid: draft.liquid,
      invested: draft.invested,
      prevNetWorth: draft.previous?.netWorth ?? draft.netWorthWeekAgo,
      weekIncome: draft.weekIncome,
      weekExpenses: draft.weekExpenses,
      investDeposits: draft.investDeposits,
      goals: draft.goals,
      summary: draft.summary,
      findings: draft.findings,
      note: note.trim() || undefined,
    }
    update((d) => {
      d.reviews = d.reviews.filter((x) => x.date !== date)
      d.reviews.push(r)
    })
    toast('Weekly Review gespeichert')
    onDone()
  }

  return (
    <Card>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {STEPS.map((s, i) => (
          <span key={s} className={cx('flex items-center gap-2 text-[13px]', i === step ? 'text-ink' : i < step ? 'text-gold-soft' : 'text-faint')}>
            <span className={cx('flex h-6 w-6 items-center justify-center rounded-full border text-xs', i === step ? 'border-gold text-gold-soft' : i < step ? 'border-gold/40 bg-gold/10' : 'border-line')}>{i < step ? '✓' : i + 1}</span>
            {s}
            {i < STEPS.length - 1 && <span className="mx-1 text-faint">—</span>}
          </span>
        ))}
      </div>

      {step === 0 && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Stichtag" className="w-44"><DateInput value={date} onChange={(d) => (setDate(d), setValues({}))} /></Field>
            <p className="max-w-xl text-[13px] leading-relaxed text-muted">Schritte 1–4: Kontostände aus Banking-App bzw. Depot übernehmen. Vorausgefüllt ist der berechnete Stand – nur Abweichungen ändern.</p>
          </div>
          {unconfirmed > 0 && <Note tone="gold">{unconfirmed} importierte Buchungen haben unbestätigte Kategorien. <button className="underline" onClick={() => go('cashflow', 'buchungen')}>Jetzt prüfen</button></Note>}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {accounts.filter((a) => !isDepot(a)).map((a, i) => (
              <div key={a.id} className="rounded-xl border border-line p-3.5">
                <div className="mb-2 flex items-center justify-between text-sm"><span className="text-ink-2"><span className="mr-2 text-faint">{i + 1}.</span>{a.institution} · {a.name}</span>{a.minBalance !== undefined && <span className="text-xs text-faint">min. <Money v={a.minBalance} whole /></span>}</div>
                <MoneyInput value={values[a.id] ?? initial[a.id]} onChange={(v) => setValues((s) => ({ ...s, [a.id]: v }))} allowNegative={a.kind !== 'liability'} />
              </div>
            ))}
            {positions.map((p, i) => (
              <div key={p.id} className="rounded-xl border border-line p-3.5">
                <div className="mb-2 text-sm text-ink-2"><span className="mr-2 text-faint">{accounts.filter((a) => !isDepot(a)).length + i + 1}.</span>{p.name} <span className="text-xs text-faint">(Depotwert)</span></div>
                <MoneyInput value={values[p.id] ?? initial[p.id]} onChange={(v) => setValues((s) => ({ ...s, [p.id]: v }))} />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onDone}>Abbrechen</Button>
            <Button variant="primary" onClick={confirmBalances}>Bestätigen & weiter</Button>
          </div>
        </div>
      )}

      {step === 1 && draft && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="5. Nettovermögen" value={<Money v={draft.netWorth} />} hint={<>liquide <Money v={draft.liquid} whole /> · investiert <Money v={draft.invested} whole /></>} />
            <KpiCard label="6. Einnahmen / Ausgaben" value={<span className="text-[17px]"><Money v={draft.weekIncome} whole /> / <Money v={draft.weekExpenses} whole /></span>} hint={`${fmtDate(addDays(draft.from, 1))} – ${fmtDate(draft.date)}`} />
            <KpiCard label="7. ETF-Einzahlungen" value={<Money v={draft.investDeposits} />} hint={<>Depot ohne Einzahlungen: <Money v={draft.depotChange} signed tone /></>} />
            <KpiCard label="8. Veränderung" value={<Money v={draft.netWorth - (draft.previous?.netWorth ?? draft.netWorthWeekAgo)} signed tone />} hint={draft.previous ? `ggü. Review vom ${fmtDate(draft.previous.date)}` : 'ggü. Vorwoche (berechnet)'} />
          </div>
          <Grid cols="lg:grid-cols-2">
            <div>
              <div className="mb-2 text-[13px] font-medium uppercase tracking-[0.08em] text-muted">9. Ziele</div>
              {draft.goals.slice(0, 6).map((g) => (
                <div key={g.goalId} className="py-1.5">
                  <div className="flex justify-between text-sm"><span className="text-ink-2">{g.name}</span><span><Money v={g.current} whole /> <span className="text-faint">/ <Money v={g.target} whole /></span></span></div>
                  <Progress value={g.target ? g.current / g.target : 0} tone={g.current >= g.target ? 'pos' : 'gold'} className="mt-1.5" />
                </div>
              ))}
            </div>
            <div>
              <div className="mb-2 text-[13px] font-medium uppercase tracking-[0.08em] text-muted">10. Zusammenfassung</div>
              <ul className="space-y-2 text-sm leading-relaxed text-ink-2">
                {draft.summary.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
              <div className="mb-2 mt-5 text-[13px] font-medium uppercase tracking-[0.08em] text-muted">Auffälligkeiten</div>
              {draft.findings.length ? (
                <ul className="space-y-1.5 text-sm text-warn">{draft.findings.map((f, i) => <li key={i}>• {f}</li>)}</ul>
              ) : (
                <div className="text-sm text-pos">Keine Auffälligkeiten.</div>
              )}
            </div>
          </Grid>
          <div className="flex justify-between gap-2">
            <Button variant="ghost" onClick={() => setStep(0)}>Zurück</Button>
            <Button variant="primary" onClick={() => setStep(2)}>Weiter</Button>
          </div>
        </div>
      )}

      {step === 2 && draft && (
        <div className="space-y-4">
          <Field label="Notiz zur Woche (optional)"><TextArea value={note} onChange={setNote} rows={4} /></Field>
          <div className="flex justify-between gap-2">
            <Button variant="ghost" onClick={() => setStep(1)}>Zurück</Button>
            <Button variant="primary" onClick={finish}>Review abschließen</Button>
          </div>
        </div>
      )}
    </Card>
  )
}

export default function Review() {
  const db = useDB()
  const [running, setRunning] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const confirm = useConfirm()
  const list = [...db.reviews].sort((a, b) => (a.date < b.date ? 1 : -1))
  const isSunday = weekday(today()) === 0
  const doneToday = list[0]?.date === today()
  const chart = [...list].reverse().map((r) => ({ date: r.date, net: r.netWorth }))
  const acc = (id: string) => db.accounts.find((a) => a.id === id)

  return (
    <Page
      title="Weekly Wealth Review"
      subtitle={isSunday ? (doneToday ? 'Heute erledigt.' : 'Heute ist Sonntag – Zeit für deinen Wochen-Check.') : 'Jeden Sonntag: zehn Punkte, fünf Minuten.'}
      actions={!running && <Button variant="primary" size="sm" onClick={() => setRunning(true)}>{doneToday ? 'Erneut durchführen' : 'Review starten'}</Button>}
    >
      {running && <Wizard onDone={() => setRunning(false)} />}

      {!running && list.length === 0 && (
        <Empty title="Noch kein Review" action={<Button variant="primary" onClick={() => setRunning(true)}>Erstes Review starten</Button>}>
          Kontostände bestätigen, Wochenbilanz und Zielfortschritt ansehen – WEALTH erstellt automatisch eine Zusammenfassung mit Auffälligkeiten und speichert alles im Verlauf.
        </Empty>
      )}

      {chart.length > 1 && (
        <Card title="Nettovermögen je Review">
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={C.grid} />
                <XAxis dataKey="date" {...axisProps} tickFormatter={(d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`} minTickGap={24} />
                <YAxis {...axisProps} width={58} tickFormatter={eurTick} domain={['auto', 'auto']} />
                <Tooltip cursor={{ stroke: '#3a4458' }} content={({ active, payload }) => (active && payload?.length ? <TipBox title={fmtDate((payload[0].payload as { date: string }).date)} rows={[{ name: 'Nettovermögen', value: (payload[0].payload as { net: number }).net, color: C.line }]} /> : null)} />
                <Line type="monotone" dataKey="net" stroke={C.line} strokeWidth={2} dot={{ r: 3, fill: C.line, stroke: C.surface, strokeWidth: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {list.length > 0 && (
        <Card title="Verlauf" pad={false}>
          <div className="divide-y divide-line">
            {list.map((r) => {
              const delta = r.prevNetWorth !== undefined ? r.netWorth - r.prevNetWorth : null
              return (
                <div key={r.id}>
                  <button className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left sm:px-5" onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <span>
                      <span className="block text-sm text-ink">Woche bis {fmtDate(r.date)}</span>
                      <span className="text-xs text-faint">{r.findings.length ? `${r.findings.length} Auffälligkeit${r.findings.length > 1 ? 'en' : ''}` : 'ohne Auffälligkeiten'}</span>
                    </span>
                    <span className="text-right">
                      <Money v={r.netWorth} className="text-sm" />
                      {delta !== null && <div className="text-xs"><Money v={delta} signed tone /></div>}
                    </span>
                  </button>
                  {open === r.id && (
                    <div className="space-y-4 border-t border-line bg-surface-2/30 px-4 py-4 sm:px-5">
                      <Grid cols="md:grid-cols-2">
                        <div>
                          {Object.entries(r.balances).map(([id, v]) => (
                            <Row key={id} label={acc(id) ? `${acc(id)!.institution} ${acc(id)!.name}` : 'Konto (gelöscht)'}><Money v={v} /></Row>
                          ))}
                          <Row label="Einnahmen / Ausgaben"><Money v={r.weekIncome} /> / <Money v={r.weekExpenses} /></Row>
                          <Row label="ETF-Einzahlungen"><Money v={r.investDeposits} /></Row>
                        </div>
                        <div>
                          <ul className="space-y-1.5 text-[13px] leading-relaxed text-ink-2">{r.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
                          {r.findings.length > 0 && <ul className="mt-3 space-y-1 text-[13px] text-warn">{r.findings.map((s, i) => <li key={i}>• {s}</li>)}</ul>}
                          {r.note && <p className="mt-3 rounded-lg border border-line p-2.5 text-[13px] text-muted">{r.note}</p>}
                        </div>
                      </Grid>
                      <div className="flex items-center justify-between text-xs text-faint">
                        <span>abgeschlossen {fmtDateTime(r.completedAt)} <Badge>{r.goals.filter((g) => g.current >= g.target).length}/{r.goals.length} Ziele</Badge></span>
                        <button className="hover:text-neg" onClick={() => confirm.ask('Dieses Review löschen? Bestätigte Kontostände bleiben erhalten.', () => update((d) => void (d.reviews = d.reviews.filter((x) => x.id !== r.id))))}>Löschen</button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Card>
      )}
      {confirm.ui}
    </Page>
  )
}
