import { lazy, Suspense, useState } from 'react'
import { useDB } from '../db/store'
import { blankTx, TransactionSheet } from '../ui/forms'
import { Button, Page, Tabs } from '../ui/kit'
import { openQuickExpense } from '../ui/quick'
import { useSubTab } from '../ui/router'

const Overview = lazy(() => import('./cashflow/Overview'))
const Transactions = lazy(() => import('./cashflow/Transactions'))
const ExpenseTable = lazy(() => import('./cashflow/ExpenseTable'))
const PlanTab = lazy(() => import('./cashflow/Plan'))
const Regular = lazy(() => import('./cashflow/Regular'))
const SavingsRateCalc = lazy(() => import('./cashflow/Plan').then((m) => ({ default: m.SavingsRateCalc })))
const Analysis = lazy(() => import('./cashflow/Analysis'))
const Reserves = lazy(() => import('./cashflow/Reserves'))
const Import = lazy(() => import('./cashflow/Import'))

// 'analyse' is kept as an address and shows the evaluation tab
const TABS = ['tabelle', 'regelmaessig', 'buchungen', 'plan', 'uebersicht', 'analyse', 'ruecklagen', 'import'] as const
type Tab = (typeof TABS)[number]

export default function Cashflow() {
  const db = useDB()
  const [raw, setTab] = useSubTab<Tab>(TABS, 'tabelle')
  const tab = raw === 'analyse' ? 'uebersicht' : raw
  const [tx, setTx] = useState<ReturnType<typeof blankTx> | null>(null)
  const unconfirmed = db.transactions.filter((t) => t.suggested).length
  return (
    <Page
      title="Ausgaben & Budget"
      actions={
        <>
          <Button size="sm" onClick={() => setTx(blankTx(db, 'income'))}>
            Einnahme / Umbuchung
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
          { value: 'tabelle', label: 'Ausgaben' },
          { value: 'regelmaessig', label: 'Regelmäßig' },
          { value: 'buchungen', label: 'Buchungen', badge: unconfirmed },
          { value: 'plan', label: 'Budget' },
          { value: 'uebersicht', label: 'Auswertung' },
          { value: 'import', label: 'Import' },
        ]}
      />
      <Suspense fallback={<div className="min-h-[40vh]" />}>
        {tab === 'tabelle' && <ExpenseTable onEditTx={setTx} />}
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
