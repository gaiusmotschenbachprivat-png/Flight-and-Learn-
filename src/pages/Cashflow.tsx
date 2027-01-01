import { lazy, Suspense, useState } from 'react'
import { useDB } from '../db/store'
import { blankTx, TransactionSheet } from '../ui/forms'
import { Button, Page, Tabs } from '../ui/kit'
import { openQuickExpense, openQuickIncome } from '../ui/quick'
import { useSubTab } from '../ui/router'

const Overview = lazy(() => import('./cashflow/Overview'))
const Transactions = lazy(() => import('./cashflow/Transactions'))
const ExpenseTable = lazy(() => import('./cashflow/ExpenseTable'))
const PlanTab = lazy(() => import('./cashflow/Plan'))
const Regular = lazy(() => import('./cashflow/Regular'))
const MonthView = lazy(() => import('./cashflow/MonthView'))
const SavingsRateCalc = lazy(() => import('./cashflow/Plan').then((m) => ({ default: m.SavingsRateCalc })))
const Analysis = lazy(() => import('./cashflow/Analysis'))
const Reserves = lazy(() => import('./cashflow/Reserves'))
const Import = lazy(() => import('./cashflow/Import'))

// 'analyse' is kept as an address and shows the evaluation tab
const TABS = ['monat', 'regelmaessig', 'tabelle', 'buchungen', 'plan', 'uebersicht', 'analyse', 'ruecklagen', 'import'] as const
type Tab = (typeof TABS)[number]

export default function Cashflow() {
  const db = useDB()
  const [raw, setTab] = useSubTab<Tab>(TABS, 'monat')
  const tab = raw === 'analyse' ? 'uebersicht' : raw
  const [tx, setTx] = useState<ReturnType<typeof blankTx> | null>(null)
  const unconfirmed = db.transactions.filter((t) => t.suggested).length
  return (
    <Page
      title="Einnahmen & Ausgaben"
      actions={
        <>
          <Button size="sm" variant="ghost" onClick={() => setTx(blankTx(db, 'transfer'))}>
            Umbuchung
          </Button>
          <Button size="sm" className="hidden text-pos md:inline-flex" onClick={() => openQuickIncome()}>
            + Einnahme
          </Button>
          <Button size="sm" variant="primary" className="hidden md:inline-flex" onClick={() => openQuickExpense()}>
            + Ausgabe
          </Button>
        </>
      }
    >
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'monat', label: 'Monat' },
          { value: 'regelmaessig', label: 'Regelmäßig' },
          { value: 'tabelle', label: 'Kategorien' },
          { value: 'buchungen', label: 'Buchungen', badge: unconfirmed },
          { value: 'plan', label: 'Budget' },
          { value: 'uebersicht', label: 'Auswertung' },
          { value: 'import', label: 'Import' },
        ]}
      />
      <Suspense fallback={<div className="min-h-[40vh]" />}>
        {tab === 'tabelle' && <ExpenseTable onEditTx={setTx} />}
        {tab === 'monat' && <MonthView onEditTx={setTx} />}
        {tab === 'regelmaessig' && <Regular />}
        {tab === 'buchungen' && <Transactions onEdit={setTx} />}
        {(tab === 'plan' || tab === 'ruecklagen') && (
          <div className="space-y-5 md:space-y-6">
            <PlanTab />
            <Reserves />
          </div>
        )}
        {tab === 'uebersicht' && (
          <div className="space-y-5 md:space-y-6">
            <Overview onAdd={() => openQuickExpense()} />
            <Analysis />
            <SavingsRateCalc />
          </div>
        )}
        {tab === 'import' && <Import />}
      </Suspense>
      <TransactionSheet open={!!tx} initial={tx} onClose={() => setTx(null)} />
    </Page>
  )
}
