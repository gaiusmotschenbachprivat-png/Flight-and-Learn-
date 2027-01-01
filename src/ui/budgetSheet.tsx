// Sheet to set, change or remove the monthly budget of one expense category.
import { useState } from 'react'
import { update, useDB } from '../db/store'
import { setBudget } from '../domain/budget'
import { Button, Field, Money, MoneyInput, Sheet, toast } from './kit'

export function BudgetSheet({ categoryId, onClose }: { categoryId: string; onClose: () => void }) {
  const db = useDB()
  const cat = db.categories.find((c) => c.id === categoryId)
  const existing = db.budgets.find((b) => b.categoryId === categoryId)
  const fixed = db.fixedCosts.filter((f) => f.active && f.categoryId === categoryId)
  const [amount, setAmount] = useState<number | null>(existing?.amount ?? null)
  const save = (v: number | null) => {
    update((d) => setBudget(d, categoryId, v))
    toast(v && v > 0 ? `Budget für ${cat?.name ?? ''} gespeichert` : `Budget für ${cat?.name ?? ''} entfernt`)
    onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Budget: ${cat?.name ?? ''}`}
      footer={
        <>
          {existing && (
            <Button variant="danger" className="mr-auto" onClick={() => save(null)}>
              Entfernen
            </Button>
          )}
          <Button variant="ghost" className={existing ? 'hidden sm:inline-flex' : ''} onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={!amount || amount <= 0} onClick={() => save(amount)}>
            Speichern
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (amount && amount > 0) save(amount)
        }}
      >
        <Field label="Monatsbudget" hint="So viel willst du pro Monat höchstens für diese Kategorie ausgeben. Die Ausgaben-Tabelle zeigt, wie viel davon schon weg ist.">
          <MoneyInput value={amount} onChange={setAmount} autoFocus />
        </Field>
        {fixed.length > 0 && (
          <div className="rounded-xl bg-surface-2/60 p-3 text-[13px]">
            <div className="mb-1 text-xs text-faint">Dazu kommen feste monatliche Kosten in dieser Kategorie:</div>
            {fixed.map((f) => (
              <div key={f.id} className="flex justify-between gap-3 py-0.5">
                <span className="text-ink-2">{f.name}</span>
                <Money v={f.amount} />
              </div>
            ))}
          </div>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  )
}
