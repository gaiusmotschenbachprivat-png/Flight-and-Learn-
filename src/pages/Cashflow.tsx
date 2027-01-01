import { lazy, Suspense, useState } from 'react'
import { useDB } from '../db/store'
import { blankTx, TransactionSheet } from '../ui/forms'
import { Button, Page, Tabs } from '../ui/kit'
import { useSubTab } from '../ui/router'

const Overview = lazy(() => import('./cashflow/Overview'))
const Transactions = lazy(() => import('./cashflow/Transactions'))
const ExpenseTable = lazy(() => import('./cashflow/ExpenseTable'))
const PlanTab = lazy(() => import('./cashflow/Plan'))
const Analysis = lazy(() => import('./cashflow/Analysis'))
const Reserves = lazy(() => import('./cashflow/Reserves'))
const Import = lazy(() => import('./cashflow/Import'))

const TABS = ['uebersicht', 'tabelle', 'buchungen', 'plan', 'analyse', 'ruecklagen', 'import'] as const
type Tab = (typeof TABS)[number]

export default function Cashflow() {
  const db = useDB()
  const [tab, setTab] = useSubTab<Tab>(TABS, 'uebersicht')
  const [tx, setTx] = useState<ReturnType<typeof blankTx> | null>(null)
  const unconfirmed = db.transactions.filter((t) => t.suggested).length
  return (
    <Page
      title="Einnahmen & Ausgaben"
      actions={
        <Button size="sm" variant="primary" onClick={() => setTx(blankTx(db, 'expense'))}>
          Buchung erfassen
        </Button>
      }
    >
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'uebersicht', label: 'Übersicht' },
          { value: 'tabelle', label: 'Ausgaben-Tabelle' },
          { value: 'buchungen', label: 'Buchungen', badge: unconfirmed },
          { value: 'plan', label: 'Plan & Budget' },
          { value: 'analyse', label: 'Analyse' },
          { value: 'ruecklagen', label: 'Rücklagen' },
          { value: 'import', label: 'Import' },
        ]}
      />
      <Suspense fallback={<div className="min-h-[40vh]" />}>
        {tab === 'uebersicht' && <Overview onAdd={() => setTx(blankTx(db, 'expense'))} />}
        {tab === 'tabelle' && <ExpenseTable onEditTx={setTx} />}
        {tab === 'buchungen' && <Transactions onEdit={setTx} />}
        {tab === 'plan' && <PlanTab />}
        {tab === 'analyse' && <Analysis />}
        {tab === 'ruecklagen' && <Reserves />}
        {tab === 'import' && <Import />}
      </Suspense>
      <TransactionSheet open={!!tx} initial={tx} onClose={() => setTx(null)} />
    </Page>
  )
}
