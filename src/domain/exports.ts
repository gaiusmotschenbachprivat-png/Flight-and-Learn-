// Export of the user's data as CSV (Excel, German locale), XLSX (several sheets) and a PDF report.
import type { WealthDB } from '../db/schema'
import { addMonthKey, monthEnd, monthKey, monthRange, today } from '../lib/dates'
import { toCSV } from '../lib/csv'
import { fmtDate, fmtDateTime, fmtEUR, fmtMonth, fmtPct } from '../lib/format'
import { buildXlsx, type XCell, type XSheet } from '../lib/xlsx'
import { monthlyPlan } from './budget'
import { goalStatuses } from './goals'
import { positionStats } from './investments'
import { PAYER_LABEL, TX_LABEL } from './labels'
import { GROUP_LABEL, KIND_LABEL, activeAccounts, totalsAt } from './wealth'

const eur = (v: number): XCell => ({ v, f: 'eur' })
const pct = (v: number | null): XCell => (v === null || !Number.isFinite(v) ? null : { v, f: 'pct' })

export type TableId = 'transactions' | 'accounts' | 'history' | 'investments' | 'goals'
export const TABLE_LABEL: Record<TableId, string> = {
  transactions: 'Transaktionen',
  accounts: 'Konten',
  history: 'Vermögenshistorie',
  investments: 'Investments',
  goals: 'Ziele',
}

function accName(db: WealthDB, id?: string) {
  const a = db.accounts.find((x) => x.id === id)
  return a ? `${a.institution} ${a.name}` : ''
}

export function table(db: WealthDB, id: TableId, ref = today()): { rows: XCell[][]; widths: number[] } {
  const cat = (cid?: string) => db.categories.find((c) => c.id === cid)?.name ?? ''
  switch (id) {
    case 'transactions': {
      const rows: XCell[][] = [['Datum', 'Typ', 'Konto', 'Gegenkonto / Zahlkonto', 'Kategorie', 'Empfänger / Auftraggeber', 'Notiz', 'Betrag', 'Gebühr', 'Wertpapier', 'Anteile', 'Kurs', 'Zahler', 'Quelle']]
      for (const t of [...db.transactions].sort((a, b) => (a.date < b.date ? -1 : 1))) {
        rows.push([
          { date: t.date },
          TX_LABEL[t.type],
          accName(db, t.accountId),
          accName(db, t.toAccountId ?? t.cashAccountId),
          cat(t.category),
          t.counterparty ?? '',
          t.note ?? '',
          eur(['expense', 'fee', 'tax'].includes(t.type) ? -t.amount : t.amount),
          t.fee ? eur(t.fee) : null,
          db.positions.find((p) => p.id === t.positionId)?.name ?? '',
          t.shares ?? null,
          t.price ? eur(t.price) : null,
          t.payer ? PAYER_LABEL[t.payer] : '',
          t.importSource ? `Import: ${t.importSource}` : t.planKey ? 'Sparplan' : 'Manuell',
        ])
      }
      return { rows, widths: [12, 12, 24, 24, 18, 28, 36, 13, 10, 30, 10, 10, 10, 22] }
    }
    case 'accounts': {
      const t = totalsAt(db, ref)
      const rows: XCell[][] = [['Konto', 'Institut', 'Art', 'Saldo', 'Mindestbestand', 'Zielbestand', 'Zins p. a.', 'Datenquelle', 'Letzte Aktualisierung', 'Archiviert']]
      for (const a of db.accounts)
        rows.push([a.name, a.institution, KIND_LABEL[a.kind], eur(a.kind === 'liability' ? -(t.byAccount[a.id] ?? 0) : (t.byAccount[a.id] ?? 0)), a.minBalance !== undefined ? eur(a.minBalance) : null, a.targetBalance !== undefined ? eur(a.targetBalance) : null, pct(a.interestRate ?? null), a.dataSource === 'csv' ? 'CSV-Import' : 'Manuell', a.lastSyncAt ? fmtDateTime(a.lastSyncAt) : '', a.archived ? 'ja' : ''])
      rows.push([])
      rows.push(['Nettovermögen', '', '', eur(t.net)])
      return { rows, widths: [22, 18, 20, 14, 14, 14, 10, 14, 20, 10] }
    }
    case 'history': {
      const rows: XCell[][] = [['Monatsende', 'Nettovermögen', 'Liquide', 'Investiert', 'Verbindlichkeiten', ...Object.values(GROUP_LABEL).slice(0, 5)]]
      const first = [...db.anchors.map((a) => a.date), ...db.valuations.map((v) => v.date), ...db.transactions.map((t) => t.date)].sort()[0] ?? ref
      for (const k of monthRange(monthKey(first), monthKey(ref))) {
        const d = monthEnd(k) > ref ? ref : monthEnd(k)
        const t = totalsAt(db, d)
        rows.push([{ date: d }, eur(t.net), eur(t.liquid), eur(t.invested), eur(t.liabilities), eur(t.groups.checking), eur(t.groups.cash), eur(t.groups.etf), eur(t.groups.fund), eur(t.groups.other)])
      }
      return { rows, widths: [12, 15, 13, 13, 15, 13, 15, 13, 13, 15] }
    }
    case 'investments': {
      const rows: XCell[][] = [['Position', 'ISIN', 'WKN', 'Depot', 'Wert', 'Eigene Einzahlungen', 'Einzahlungen Dritter', 'Einstand', 'Gewinn/Verlust', 'G/V %', 'Anteile', 'Ø Kaufkurs', 'Letzter Kurs', 'Realisiert', 'Sparrate', 'Zahler']]
      for (const p of db.positions) {
        const s = positionStats(db, p, ref)
        rows.push([p.name, p.isin ?? '', p.wkn ?? '', accName(db, p.accountId), eur(s.value), eur(s.investedSelf), eur(s.investedOther), eur(s.costBasis), eur(s.gain), pct(s.gainPct), s.shares, s.avgPrice ? eur(s.avgPrice) : null, s.lastPrice ? eur(s.lastPrice) : null, eur(s.realized), p.monthlyPlan ? eur(p.monthlyPlan) : null, p.planPayer ? PAYER_LABEL[p.planPayer] : ''])
      }
      return { rows, widths: [36, 15, 10, 22, 13, 16, 16, 13, 14, 9, 10, 12, 12, 12, 10, 10] }
    }
    case 'goals': {
      const rows: XCell[][] = [['Ziel', 'Zielwert', 'Aktuell', 'Fortschritt', 'Fehlt', 'Voraussichtlich erreicht', 'Zieldatum', 'Benötigte Monatsrate']]
      for (const g of goalStatuses(db, ref))
        rows.push([g.goal.name, eur(g.goal.target), eur(g.current), pct(g.progress), eur(g.missing), g.reached ? 'erreicht' : g.estimate ? { date: g.estimate } : 'außerhalb des Horizonts', g.goal.targetDate ? { date: g.goal.targetDate } : null, g.requiredMonthly !== null ? eur(g.requiredMonthly) : null])
      return { rows, widths: [30, 13, 13, 11, 13, 22, 12, 18] }
    }
  }
}

function cellText(c: XCell): string | number | null {
  if (c === null || c === undefined) return null
  if (typeof c === 'string' || typeof c === 'number') return c
  if ('date' in c) return fmtDate(c.date)
  if (c.f === 'pct') return Math.round(c.v * 10000) / 100
  return Math.round(c.v * 100) / 100
}

export function tableCSV(db: WealthDB, id: TableId): Blob {
  const { rows } = table(db, id)
  return new Blob([toCSV(rows.map((r) => r.map(cellText)))], { type: 'text/csv;charset=utf-8' })
}

export function workbook(db: WealthDB, ids: TableId[] = ['transactions', 'accounts', 'history', 'investments', 'goals']): Blob {
  const sheets: XSheet[] = ids.map((id) => ({ name: TABLE_LABEL[id], ...table(db, id) }))
  return new Blob([buildXlsx(sheets) as Uint8Array<ArrayBuffer>], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

const clean = (s: string) => s.replace(/[  ]/g, ' ')

/** Monthly wealth report as PDF (jsPDF is loaded only when needed). */
export async function pdfReport(db: WealthDB, ref = today()): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const M = 44
  const gold: [number, number, number] = [176, 141, 74]
  const ink: [number, number, number] = [24, 28, 38]
  const t = totalsAt(db, ref)
  const prevEnd = monthEnd(addMonthKey(monthKey(ref), -1))
  const prev = totalsAt(db, prevEnd)

  doc.setFont('helvetica', 'bold').setFontSize(20).setTextColor(...ink).text('WEALTH', M, 64)
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(110).text(clean(`Vermögensbericht · Stand ${fmtDate(ref)}${db.settings.displayName ? ` · ${db.settings.displayName}` : ''}`), M, 82)
  doc.setDrawColor(...gold).setLineWidth(0.8).line(M, 94, W - M, 94)

  const kpis: [string, string][] = [
    ['Nettovermögen', fmtEUR(t.net)],
    ['Liquide', fmtEUR(t.liquid)],
    ['Investiert', fmtEUR(t.invested)],
    [`Veränderung ggü. ${fmtMonth(monthKey(prevEnd))}`, `${t.net - prev.net >= 0 ? '+' : ''}${fmtEUR(t.net - prev.net)}`],
  ]
  const colW = (W - 2 * M) / 4
  kpis.forEach(([l, v], i) => {
    doc.setFontSize(8).setTextColor(120).text(clean(l), M + i * colW, 120)
    doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...ink).text(clean(v), M + i * colW, 138)
    doc.setFont('helvetica', 'normal')
  })

  const style = { font: 'helvetica', fontSize: 8.5, cellPadding: 4, textColor: ink, lineColor: [225, 225, 230] as [number, number, number], lineWidth: 0.4 }
  const head = { fillColor: [242, 239, 232] as [number, number, number], textColor: ink, fontStyle: 'bold' as const }
  let y = 165
  const section = (title: string, h: string[], body: (string | number)[][], right: number[] = []) => {
    if (y > 700) {
      doc.addPage()
      y = 60
    }
    doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...ink).text(title, M, y)
    autoTable(doc, {
      startY: y + 8,
      margin: { left: M, right: M },
      head: [h.map(clean)],
      body: body.map((r) => r.map((c) => (typeof c === 'string' ? clean(c) : c))),
      styles: style,
      headStyles: head,
      columnStyles: Object.fromEntries(right.map((i) => [i, { halign: 'right' as const }])),
      theme: 'grid',
    })
    y = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY ?? y) + 26
  }

  section(
    'Konten',
    ['Konto', 'Art', 'Saldo', 'Hinweis'],
    activeAccounts(db).map((a) => {
      const v = a.kind === 'liability' ? -(t.byAccount[a.id] ?? 0) : (t.byAccount[a.id] ?? 0)
      const note = a.minBalance !== undefined && v < a.minBalance ? `unter Mindestbestand ${fmtEUR(a.minBalance)}` : a.targetBalance ? `Ziel ${fmtEUR(a.targetBalance)}` : ''
      return [`${a.institution} ${a.name}`, KIND_LABEL[a.kind], fmtEUR(v), note]
    }),
    [2],
  )
  section(
    'Investments',
    ['Position', 'Wert', 'Eigene Einz.', 'Dritte', 'G/V', 'G/V %'],
    db.positions.filter((p) => !p.archived).map((p) => {
      const s = positionStats(db, p, ref)
      return [p.name, fmtEUR(s.value), fmtEUR(s.investedSelf), fmtEUR(s.investedOther), fmtEUR(s.gain), s.gainPct === null ? '–' : fmtPct(s.gainPct)]
    }),
    [1, 2, 3, 4, 5],
  )
  const plan = monthlyPlan(db)
  section(
    'Monatsplan',
    ['Position', 'Betrag'],
    [
      ['Einnahmen (aktiv)', fmtEUR(plan.income)],
      ['Fixkosten', fmtEUR(-plan.fixed)],
      ['Verfügbar', fmtEUR(plan.available)],
      ['Variable Budgets', fmtEUR(-plan.variable)],
      ['Geplante Sparleistung', fmtEUR(plan.savings)],
      ['Sparquote', fmtPct(plan.savingsRate)],
    ],
    [1],
  )
  section(
    'Ziele',
    ['Ziel', 'Zielwert', 'Aktuell', 'Fortschritt', 'Voraussichtlich'],
    goalStatuses(db, ref).map((g) => [g.goal.name, fmtEUR(g.goal.target), fmtEUR(g.current), fmtPct(g.progress), g.reached ? 'erreicht' : g.estimate ? fmtDate(g.estimate) : '–']),
    [1, 2, 3],
  )
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFontSize(7.5).setTextColor(140)
    doc.text('Privater Bericht – vertraulich. Prognosen sind Modellrechnungen ohne Gewähr; keine Steuer- oder Anlageberatung.', M, doc.internal.pageSize.getHeight() - 28)
    doc.text(`${i} / ${pages}`, W - M, doc.internal.pageSize.getHeight() - 28, { align: 'right' })
  }
  return doc.output('blob')
}
