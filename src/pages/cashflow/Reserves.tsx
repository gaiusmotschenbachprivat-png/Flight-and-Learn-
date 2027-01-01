// Reserves: virtual pots on cash accounts (no money is moved). List to read, sheet to edit.
import { useState } from 'react'
import { update, useDB } from '../../db/store'
import type { Reserve } from '../../db/schema'
import { round2 } from '../../lib/format'
import { uid } from '../../lib/id'
import { totalsAt } from '../../domain/wealth'
import { Button, Card, Field, Money, MoneyInput, Progress, Select, Sheet, TextInput, cx, useConfirm } from '../../ui/kit'

const KIND: { value: Reserve['kind']; label: string }[] = [
  { value: 'emergency', label: 'Notfälle' },
  { value: 'car', label: 'Auto' },
  { value: 'travel', label: 'Urlaub' },
  { value: 'purchase', label: 'Anschaffungen' },
  { value: 'other', label: 'Sonstiges' },
]

export default function Reserves() {
  const db = useDB()
  const t = totalsAt(db)
  const confirm = useConfirm()
  const [edit, setEdit] = useState<Partial<Reserve> | null>(null)
  const cashAccounts = db.accounts.filter((a) => !a.archived && (a.kind === 'cash' || a.kind === 'checking'))
  const accName = (id: string) => db.accounts.find((a) => a.id === id)?.name ?? '—'
  const byAccount = cashAccounts
    .map((a) => ({ a, balance: t.byAccount[a.id] ?? 0, allocated: round2(db.reserves.filter((r) => r.accountId === a.id).reduce((s, r) => s + r.allocated, 0)) }))
    .filter((x) => db.reserves.some((r) => r.accountId === x.a.id))

  return (
    <Card
      title="Rücklagen"
      sub="Virtuelle Töpfe auf deinen Konten – es wird kein Geld bewegt. Antippen zum Ändern."
      action={<Button size="sm" variant="ghost" onClick={() => setEdit({ kind: 'other', accountId: cashAccounts.find((a) => a.kind === 'cash')?.id ?? cashAccounts[0]?.id ?? '', target: 0, allocated: 0 })}>+ Rücklage</Button>}
    >
      {byAccount.map(({ a, balance, allocated }) => (
        <div key={a.id} className="mb-3 grid grid-cols-3 gap-2 rounded-xl bg-surface-2/60 px-3 py-2.5 text-[13px]">
          <div className="col-span-3 text-xs text-faint">{a.institution} · {a.name}</div>
          <div><div className="text-[11px] text-muted">Guthaben</div><Money v={balance} /></div>
          <div><div className="text-[11px] text-muted">Reserviert</div><Money v={allocated} /></div>
          <div><div className="text-[11px] text-muted">Frei</div><Money v={balance - allocated} className={balance - allocated < 0 ? 'text-neg' : 'text-pos'} /></div>
          {balance - allocated < 0 && <div className="col-span-3 text-xs text-neg">Mehr reserviert als vorhanden.</div>}
        </div>
      ))}
      {db.reserves.length === 0 && <div className="text-sm text-muted">Noch keine Rücklagen.</div>}
      {db.reserves.map((r) => {
        const pct = r.target ? r.allocated / r.target : 0
        return (
          <button key={r.id} onClick={() => setEdit({ ...r })} className="block w-full border-b border-line py-2.5 text-left last:border-b-0 hover:bg-surface-2/40">
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-ink">{r.name}</span>
              <span className="num shrink-0">
                <Money v={r.allocated} whole /> <span className="text-faint">/ <Money v={r.target} whole /></span>
              </span>
            </span>
            <Progress value={Math.min(1, pct)} tone={r.target && r.allocated >= r.target ? 'pos' : 'gold'} className="mt-1.5" />
            <span className="mt-1 block text-[11.5px] text-faint">
              {accName(r.accountId)}
              {r.target > r.allocated ? <> · es fehlen <Money v={r.target - r.allocated} whole /></> : r.target ? ' · erreicht' : ''}
            </span>
          </button>
        )
      })}
      {edit && (
        <ReserveEditor
          initial={edit}
          accounts={cashAccounts.map((a) => ({ value: a.id, label: `${a.institution} · ${a.name}` }))}
          onClose={() => setEdit(null)}
          onDelete={(id, name) =>
            confirm.ask(`Rücklage „${name}“ entfernen?`, () => {
              update((d) => void (d.reserves = d.reserves.filter((x) => x.id !== id)))
              setEdit(null)
            })
          }
        />
      )}
      {confirm.ui}
    </Card>
  )
}

function ReserveEditor({ initial, accounts, onClose, onDelete }: { initial: Partial<Reserve>; accounts: { value: string; label: string }[]; onClose: () => void; onDelete: (id: string, name: string) => void }) {
  const [r, setR] = useState(initial)
  const set = (p: Partial<Reserve>) => setR((x) => ({ ...x, ...p }))
  const ok = !!r.name?.trim() && !!r.accountId
  const save = () => {
    if (!ok) return
    update((d) => {
      const v: Reserve = { id: r.id ?? uid('res-'), name: r.name!.trim(), kind: r.kind ?? 'other', accountId: r.accountId!, target: round2(r.target ?? 0), allocated: round2(r.allocated ?? 0), note: r.note }
      const i = d.reserves.findIndex((x) => x.id === v.id)
      if (i >= 0) d.reserves[i] = v
      else d.reserves.push(v)
    })
    onClose()
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={r.id ? 'Rücklage bearbeiten' : 'Neue Rücklage'}
      footer={
        <>
          {initial.id && (
            <Button variant="danger" className="mr-auto" onClick={() => onDelete(initial.id!, initial.name ?? '')}>
              Entfernen
            </Button>
          )}
          <Button variant="ghost" className={initial.id ? 'hidden sm:inline-flex' : ''} onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={!ok} onClick={save}>Speichern</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Name">
          <TextInput value={r.name ?? ''} onChange={(name) => set({ name })} autoFocus={!r.id} placeholder="z. B. Urlaub Sommer" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Reserviert">
            <MoneyInput value={r.allocated} onChange={(v) => set({ allocated: v ?? 0 })} />
          </Field>
          <Field label="Ziel">
            <MoneyInput value={r.target} onChange={(v) => set({ target: v ?? 0 })} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Art">
            <Select value={r.kind ?? 'other'} onChange={(kind) => set({ kind })} options={KIND} />
          </Field>
          <Field label="Liegt auf Konto">
            <Select value={r.accountId ?? ''} onChange={(accountId) => set({ accountId })} options={accounts} />
          </Field>
        </div>
        <p className={cx('text-xs text-faint')}>Rücklagen sind nur eine Aufteilung deines Guthabens – der Kontostand ändert sich dadurch nicht.</p>
      </div>
    </Sheet>
  )
}
