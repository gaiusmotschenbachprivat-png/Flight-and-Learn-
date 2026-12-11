import { useMemo } from 'react'
import { useDB } from '../../db/store'
import { addDays, monthKey, today } from '../../lib/dates'
import { fmtDate, fmtMonth } from '../../lib/format'
import { detectRecurring, increasedCategories, unusualExpenses } from '../../domain/analysis'
import { lastMonths, monthActual } from '../../domain/budget'
import { Badge, Card, Empty, Grid, Money, Note, Row, Table, td, tdFirst } from '../../ui/kit'

export default function Analysis() {
  const db = useDB()
  const now = today()
  const recurring = useMemo(() => detectRecurring(db, now), [db, now])
  const increased = useMemo(() => increasedCategories(db, monthKey(now)), [db, now])
  const unusual = useMemo(() => unusualExpenses(db, addDays(now, -45), now), [db, now])
  const months = lastMonths(6, now)
  const acts = useMemo(() => months.map((m) => monthActual(db, m)), [db, months])
  const cat = (id?: string) => db.categories.find((c) => c.id === id)
  const catIds = [...new Set(acts.flatMap((a) => Object.keys(a.byCategory)))].sort((a, b) => (cat(a)?.name ?? '').localeCompare(cat(b)?.name ?? ''))
  const hasData = db.transactions.some((t) => t.type === 'expense' || t.type === 'income')

  if (!hasData)
    return <Empty title="Noch keine Daten für eine Analyse">Wiederkehrende Zahlungen, Ausgabentrends und Auffälligkeiten erscheinen, sobald Buchungen erfasst oder importiert sind (am besten 3+ Monate).</Empty>

  return (
    <div className="space-y-5 md:space-y-6">
      <Grid cols="lg:grid-cols-2">
        <Card title="Wiederkehrende Zahlungen" sub="Erkannt, wenn eine Zahlung in mind. 3 Monaten mit ähnlichem Betrag auftritt.">
          {recurring.length === 0 && <div className="text-sm text-muted">Noch keine wiederkehrenden Zahlungen erkannt.</div>}
          {recurring.map((r) => (
            <Row
              key={r.key}
              label={r.name}
              sub={
                <span className="flex flex-wrap items-center gap-1.5">
                  {r.months} Monate · zuletzt {fmtDate(r.lastDate)}
                  {r.type === 'income' && <Badge tone="pos">Einnahme</Badge>}
                  {r.type === 'expense' && !r.inPlan && <Badge tone="warn">nicht im Plan</Badge>}
                  {r.increased && <Badge tone="neg">gestiegen</Badge>}
                </span>
              }
            >
              <Money v={r.last} />
              {r.increased && r.previous !== undefined && (
                <div className="text-[11px] text-faint">
                  vorher <Money v={r.previous} />
                </div>
              )}
            </Row>
          ))}
        </Card>
        <div className="space-y-5 md:space-y-6">
          <Card title={`Erhöhte Ausgaben · ${fmtMonth(monthKey(now))}`} sub="Kategorien > 25 % und ≥ 20 € über dem Ø der drei Vormonate.">
            {increased.length === 0 ? (
              <div className="text-sm text-muted">Keine Auffälligkeiten.</div>
            ) : (
              increased.map((c) => (
                <Row key={c.categoryId} label={cat(c.categoryId)?.name ?? 'Ohne Kategorie'} sub={<>Ø <Money v={c.average} /></>}>
                  <Money v={c.current} className="text-warn" />
                </Row>
              ))
            )}
          </Card>
          <Card title="Größere Einzelausgaben" sub="Letzte 45 Tage – ab 150 € oder deutlich über dem Üblichen der Kategorie.">
            {unusual.length === 0 ? (
              <div className="text-sm text-muted">Keine.</div>
            ) : (
              unusual.map((t) => (
                <Row key={t.id} label={t.counterparty || t.note || 'Ausgabe'} sub={`${fmtDate(t.date)} · ${cat(t.category)?.name ?? 'Ohne Kategorie'}`}>
                  <Money v={-t.amount} />
                </Row>
              ))
            )}
          </Card>
        </div>
      </Grid>

      <Card title="Kategorien der letzten 6 Monate">
        <Table head={['Kategorie', ...months.map((m) => `${m.slice(5, 7)}/${m.slice(2, 4)}`), 'Ø']}>
          {catIds.map((id) => {
            const vals = acts.map((a) => a.byCategory[id] ?? 0)
            const withData = acts.filter((a) => a.count > 0).length || 1
            return (
              <tr key={id} className="border-b border-line last:border-0">
                <td className={tdFirst}>{cat(id)?.name ?? 'Ohne Kategorie'}</td>
                {vals.map((v, i) => (
                  <td key={i} className={td}>
                    {v ? <Money v={v} whole /> : <span className="text-faint">–</span>}
                  </td>
                ))}
                <td className={td}>
                  <Money v={vals.reduce((s, v) => s + v, 0) / withData} whole />
                </td>
              </tr>
            )
          })}
          <tr className="font-medium">
            <td className={tdFirst}>Summe Ausgaben</td>
            {acts.map((a) => (
              <td key={a.month} className={td}>
                <Money v={a.expenses} whole />
              </td>
            ))}
            <td className={td} />
          </tr>
        </Table>
      </Card>
      <Note>Umbuchungen zwischen eigenen Konten, Sparplan-Käufe und Deka-Einzahlungen der Eltern sind keine Ausgaben und erscheinen hier nicht.</Note>
    </div>
  )
}
