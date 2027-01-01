import { useMemo } from 'react'
import type { FISettings } from '../db/schema'
import { update, useDB } from '../db/store'
import { addMonths, today } from '../lib/dates'
import { fmtDate, fmtPct } from '../lib/format'
import { FI_RATES, fiNeeds } from '../domain/fi'
import { avgCashRate } from '../domain/goals'
import { simulate } from '../domain/savingsPlan'
import { totalsAt } from '../domain/wealth'
import { Card, Disclaimer, Field, Grid, KpiCard, Money, MoneyInput, Note, NumberInput, PercentInput, SubPage, Progress, Row, Table, td, tdFirst, cx } from '../ui/kit'

export default function Independence() {
  const db = useDB()
  const fi = db.fi
  const set = (p: Partial<FISettings>) => update((d) => void Object.assign(d.fi, p))
  const r = fiNeeds(fi)
  const now = today()
  const invested = totalsAt(db, now).invested
  const sel = r.selected
  // when would the plan reach the (inflation-adjusted) capital? simplified model
  const sim = useMemo(() => simulate(db, 12 * 50, { annualReturn: fi.expectedReturn, cashInterest: avgCashRate(db) }, now), [db, fi.expectedReturn, now])
  const reach = useMemo(() => {
    for (let i = 0; i < sim.length; i++) {
      const years = (i + 1) / 12
      const need = sel.capitalToday * Math.pow(1 + fi.inflation, years)
      if (sim[i].invested >= need) return { date: sim[i].date, age: fi.currentAge + years }
    }
    return null
  }, [sim, sel.capitalToday, fi.inflation, fi.currentAge])
  const atTarget = sim[Math.min(sim.length - 1, Math.max(0, r.years * 12 - 1))]

  return (
    <SubPage intro="Wie viel Kapital brauchst du, um von den Erträgen zu leben? Vereinfachtes Modell – zeigt Größenordnungen, keine Garantie.">
      <Card title="Annahmen">
        <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
          <Field label="Monatliche Ausgaben (heute)"><MoneyInput value={fi.monthlyExpenses} onChange={(v) => set({ monthlyExpenses: v ?? 0 })} /></Field>
          <Field label="Sonstige Einkünfte / Monat" hint="z. B. Rente, Teilzeit"><MoneyInput value={fi.otherIncomeMonthly} onChange={(v) => set({ otherIncomeMonthly: v ?? 0 })} /></Field>
          <Field label="Entnahmerate p. a."><PercentInput value={fi.withdrawalRate} onChange={(v) => set({ withdrawalRate: v })} min={0.5} max={10} /></Field>
          <Field label="Steuer auf Entnahmen" hint="effektiv, vereinfacht"><PercentInput value={fi.withdrawalTax} onChange={(v) => set({ withdrawalTax: v })} min={0} max={50} /></Field>
          <Field label="Alter heute"><NumberInput value={fi.currentAge} onChange={(v) => set({ currentAge: v ?? 0 })} suffix="J." min={14} max={99} /></Field>
          <Field label="Zielalter"><NumberInput value={fi.targetAge} onChange={(v) => set({ targetAge: v ?? 0 })} suffix="J." min={15} max={100} /></Field>
          <Field label="Inflation p. a."><PercentInput value={fi.inflation} onChange={(v) => set({ inflation: v })} min={0} max={15} /></Field>
          <Field label="Erwartete Rendite p. a."><PercentInput value={fi.expectedReturn} onChange={(v) => set({ expectedReturn: v })} min={-10} max={20} /></Field>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <KpiCard label={`Benötigtes Kapital (${fmtPct(fi.withdrawalRate)})`} value={<span className="text-gold-soft"><Money v={sel.capitalToday} whole /></span>} hint="in heutiger Kaufkraft" />
        <KpiCard label={`Nominal mit ${fi.targetAge} J.`} value={<Money v={sel.capitalNominal} whole />} hint={`Inflation über ${r.years} Jahre: ×${r.inflationFactor.toLocaleString('de-DE', { maximumFractionDigits: 2 })}`} />
        <KpiCard label="Fortschritt heute" value={<Money v={invested} whole />} hint={<Progress value={sel.capitalToday > 0 ? invested / sel.capitalToday : 0} className="mt-2" />} />
        <KpiCard label="Erreichbar laut Plan" value={reach ? `mit ${Math.floor(reach.age)} J.` : 'nicht in 50 J.'} hint={reach ? `ca. ${fmtDate(reach.date)} (Modell)` : 'Sparrate oder Annahmen anpassen'} />
      </div>

      <Grid cols="lg:grid-cols-2">
        <Card title="Bedarf pro Jahr">
          <Row label="Netto-Bedarf aus dem Depot" sub="(Ausgaben − sonstige Einkünfte) × 12"><Money v={r.netNeedToday} /></Row>
          <Row label="+ Steuern auf Entnahmen"><Money v={r.taxesToday} /></Row>
          <Row label={<span className="font-medium text-ink">= Brutto-Entnahme</span>}><Money v={r.grossNeedToday} className="font-medium" /></Row>
          <Row label={`Brutto-Entnahme mit ${fi.targetAge} J. (nominal)`}><Money v={r.grossNeedToday * r.inflationFactor} /></Row>
          <Row label="Monatlich (heute)"><Money v={r.grossNeedToday / 12} /></Row>
        </Card>
        <Card title="Kapitalbedarf nach Entnahmerate">
          <Table head={['Entnahmerate', 'Kapital (heute)', `Kapital mit ${fi.targetAge} J.`]}>
            {r.rows.map((x) => (
              <tr key={x.rate} className={cx('border-b border-line last:border-0', x.rate === fi.withdrawalRate && 'text-gold-soft')}>
                <td className={tdFirst}>{fmtPct(x.rate)}{!FI_RATES.includes(x.rate) && ' (gewählt)'}</td>
                <td className={td}><Money v={x.capitalToday} whole /></td>
                <td className={td}><Money v={x.capitalNominal} whole /></td>
              </tr>
            ))}
          </Table>
          <p className="mt-3 text-xs text-faint">Niedrigere Entnahmeraten (2,5–3 %) gelten für sehr lange Entnahmezeiträume als vorsichtiger; 4 % stammt aus US-Studien für ca. 30 Jahre.</p>
        </Card>
      </Grid>

      <Card title={`Depot mit ${fi.targetAge} J. laut Sparplan`}>
        {atTarget && r.years > 0 ? (
          <div className="grid grid-cols-1 gap-x-10 md:grid-cols-2">
            <div>
              <Row label="Investiert (Modell, nominal)"><Money v={atTarget.invested} whole /></Row>
              <Row label="Kaufkraft heute"><Money v={atTarget.invested / r.inflationFactor} whole /></Row>
            </div>
            <div>
              <Row label={`Nachhaltige Entnahme (${fmtPct(fi.withdrawalRate)}, brutto)`}><Money v={(atTarget.invested * fi.withdrawalRate) / 12} whole /> <span className="text-xs text-faint">/ Mon.</span></Row>
              <Row label="Netto nach Steuern, heutige Kaufkraft"><Money v={(atTarget.invested * fi.withdrawalRate * (1 - fi.withdrawalTax)) / 12 / r.inflationFactor} whole /> <span className="text-xs text-faint">/ Mon.</span></Row>
            </div>
          </div>
        ) : (
          <div className="text-sm text-muted">Zielalter liegt nicht in der Zukunft.</div>
        )}
        <p className="mt-3 text-xs text-faint">Simulation ab heute bis {fmtDate(addMonths(now, r.years * 12))} mit deinen Sparplan-Phasen. Spätere Sparraten-Erhöhungen (z. B. nach dem Studium) sind nur enthalten, wenn du sie als Phase oder Szenario anlegst.</p>
      </Card>
      <Note>Vereinfachungen: konstante Rendite und Inflation, Steuer als pauschaler Satz auf die gesamte Entnahme (tatsächlich nur auf den Gewinnanteil), keine Sozialversicherungsbeiträge, keine Rentenansprüche außer „sonstige Einkünfte“.</Note>
      <Disclaimer />
    </SubPage>
  )
}
