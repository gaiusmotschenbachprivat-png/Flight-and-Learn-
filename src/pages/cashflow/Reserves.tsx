import { update, useDB } from '../../db/store'
import type { Reserve } from '../../db/schema'
import { uid } from '../../lib/id'
import { totalsAt } from '../../domain/wealth'
import { Button, Card, IconButton, Money, MoneyInput, Note, Progress, Select, TextInput, useConfirm } from '../../ui/kit'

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
  const cashAccounts = db.accounts.filter((a) => !a.archived && (a.kind === 'cash' || a.kind === 'checking'))
  const byAccount = cashAccounts.map((a) => {
    const allocated = db.reserves.filter((r) => r.accountId === a.id).reduce((s, r) => s + r.allocated, 0)
    return { a, balance: t.byAccount[a.id] ?? 0, allocated }
  })
  const set = (id: string, p: Partial<Reserve>) => update((d) => void Object.assign(d.reserves.find((r) => r.id === id)!, p))

  return (
    <div className="space-y-5 md:space-y-6">
      <Note>
        Rücklagen sind virtuelle Töpfe auf deinen Konten: Du legst fest, welcher Teil des Guthabens wofür reserviert ist. Es wird kein Geld bewegt.
      </Note>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {byAccount
          .filter((x) => x.allocated > 0 || db.reserves.some((r) => r.accountId === x.a.id))
          .map(({ a, balance, allocated }) => (
            <Card key={a.id}>
              <div className="text-xs text-faint">{a.institution} · {a.name}</div>
              <div className="mt-2 grid grid-cols-3 gap-3 text-sm">
                <div><div className="text-xs text-muted">Guthaben</div><Money v={balance} /></div>
                <div><div className="text-xs text-muted">Reserviert</div><Money v={allocated} /></div>
                <div><div className="text-xs text-muted">Frei</div><Money v={balance - allocated} className={balance - allocated < 0 ? 'text-neg' : 'text-pos'} /></div>
              </div>
              {balance - allocated < 0 && <div className="mt-2 text-xs text-neg">Mehr reserviert als vorhanden – Rücklagen anpassen.</div>}
            </Card>
          ))}
      </div>
      <Card title="Rücklagen" action={<Button size="sm" variant="ghost" onClick={() => update((d) => void d.reserves.push({ id: uid('res-'), name: 'Neue Rücklage', kind: 'other', accountId: cashAccounts[0]?.id ?? '', target: 0, allocated: 0 }))}>+ Rücklage</Button>}>
        <div className="space-y-4">
          {db.reserves.map((r) => (
            <div key={r.id} className="rounded-xl border border-line p-3.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1.2fr_1fr_1fr_auto]">
                <TextInput value={r.name} onChange={(name) => set(r.id, { name })} />
                <Select value={r.kind} onChange={(kind) => set(r.id, { kind })} options={KIND} />
                <Select value={r.accountId} onChange={(accountId) => set(r.id, { accountId })} options={cashAccounts.map((a) => ({ value: a.id, label: `${a.institution} ${a.name}` }))} />
                <IconButton label="Entfernen" onClick={() => confirm.ask(`Rücklage „${r.name}“ entfernen?`, () => update((d) => void (d.reserves = d.reserves.filter((x) => x.id !== r.id))))}>×</IconButton>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="text-xs text-muted">Reserviert<MoneyInput value={r.allocated} onChange={(v) => set(r.id, { allocated: v ?? 0 })} className="mt-1" /></label>
                <label className="text-xs text-muted">Ziel<MoneyInput value={r.target} onChange={(v) => set(r.id, { target: v ?? 0 })} className="mt-1" /></label>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <Progress value={r.target ? r.allocated / r.target : 0} tone={r.target && r.allocated >= r.target ? 'pos' : 'gold'} />
                <span className="num shrink-0 text-xs text-faint">{r.target ? `${Math.round((r.allocated / r.target) * 100)} %` : '–'}</span>
              </div>
              {r.target > r.allocated && <div className="mt-1 text-xs text-faint">Es fehlen <Money v={r.target - r.allocated} /></div>}
            </div>
          ))}
        </div>
      </Card>
      {confirm.ui}
    </div>
  )
}
