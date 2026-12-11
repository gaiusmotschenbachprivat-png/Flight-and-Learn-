import { useMemo, useState } from 'react'
import type { Transaction, TxType } from '../../db/schema'
import { update, useDB } from '../../db/store'
import { fmtDate } from '../../lib/format'
import { signedFor, TX_LABEL } from '../../domain/labels'
import { Badge, Button, Card, Empty, Money, Select, TextInput, Toggle, toast, useConfirm } from '../../ui/kit'

const PAGE = 60

export default function Transactions({ onEdit }: { onEdit: (t: Transaction) => void }) {
  const db = useDB()
  const [q, setQ] = useState('')
  const [type, setType] = useState<'' | TxType>('')
  const [account, setAccount] = useState('')
  const [category, setCategory] = useState('')
  const [month, setMonth] = useState('')
  const [onlySuggested, setOnlySuggested] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const confirm = useConfirm()
  const acc = (id?: string) => db.accounts.find((a) => a.id === id)
  const cat = (id?: string) => db.categories.find((c) => c.id === id)
  const months = useMemo(() => [...new Set(db.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse(), [db.transactions])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return db.transactions
      .filter((t) => (!type || t.type === type) && (!account || t.accountId === account || t.toAccountId === account || t.cashAccountId === account) && (!category || (category === '__none' ? !t.category && (t.type === 'income' || t.type === 'expense') : t.category === category)) && (!month || t.date.startsWith(month)) && (!onlySuggested || t.suggested))
      .filter((t) => !s || [t.counterparty, t.note, cat(t.category)?.name, String(t.amount).replace('.', ',')].some((x) => x?.toLowerCase().includes(s)))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.transactions, q, type, account, category, month, onlySuggested])

  const suggested = db.transactions.filter((t) => t.suggested).length
  const shown = list.slice(0, limit)
  let lastDate = ''
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="space-y-4">
      <Card>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <div className="col-span-2">
            <TextInput value={q} onChange={setQ} placeholder="Suchen (Empfänger, Notiz, Betrag)" />
          </div>
          <Select value={month} onChange={setMonth} options={[{ value: '', label: 'Alle Monate' }, ...months.map((m) => ({ value: m, label: `${m.slice(5, 7)}.${m.slice(0, 4)}` }))]} />
          <Select value={type} onChange={setType} options={[{ value: '', label: 'Alle Arten' }, ...(Object.keys(TX_LABEL) as TxType[]).map((k) => ({ value: k, label: TX_LABEL[k] }))]} />
          <Select value={account} onChange={setAccount} options={[{ value: '', label: 'Alle Konten' }, ...db.accounts.map((a) => ({ value: a.id, label: `${a.institution} ${a.name}` }))]} />
          <Select value={category} onChange={setCategory} options={[{ value: '', label: 'Alle Kategorien' }, { value: '__none', label: 'Ohne Kategorie' }, ...db.categories.map((c) => ({ value: c.id, label: c.name }))]} />
        </div>
        {suggested > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <Toggle checked={onlySuggested} onChange={setOnlySuggested} label={`${suggested} automatisch kategorisierte Buchungen prüfen`} hint="Vorschläge aus Kategorie-Regeln – antippen zum Korrigieren." />
            <Button
              size="sm"
              onClick={() => {
                update((d) => d.transactions.forEach((t) => (t.suggested = undefined)))
                toast('Alle Vorschläge bestätigt')
              }}
            >
              Alle bestätigen
            </Button>
          </div>
        )}
      </Card>

      {selected.size > 0 && (
        <div className="sticky top-14 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-line-strong bg-surface-2 px-4 py-2.5 text-sm md:top-3">
          <span className="mr-auto">{selected.size} ausgewählt</span>
          <Select
            value=""
            onChange={(c) => {
              if (!c) return
              update((d) => d.transactions.forEach((t) => selected.has(t.id) && (t.type === 'income' || t.type === 'expense') && ((t.category = c), (t.suggested = undefined))))
              setSelected(new Set())
              toast('Kategorie gesetzt')
            }}
            options={[{ value: '', label: 'Kategorie setzen …' }, ...db.categories.map((c) => ({ value: c.id, label: c.name }))]}
            className="!h-8 w-48"
          />
          <Button
            size="sm"
            variant="danger"
            onClick={() =>
              confirm.ask(`${selected.size} Buchungen löschen?`, () => {
                update((d) => void (d.transactions = d.transactions.filter((t) => !selected.has(t.id))))
                setSelected(new Set())
              })
            }
          >
            Löschen
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Abbrechen
          </Button>
        </div>
      )}

      {list.length === 0 ? (
        <Empty title={db.transactions.length ? 'Keine Treffer' : 'Noch keine Buchungen'}>{db.transactions.length ? 'Filter anpassen.' : 'Erfasse Buchungen manuell oder importiere eine CSV-Datei.'}</Empty>
      ) : (
        <Card pad={false}>
          <div className="divide-y divide-line">
            {shown.map((t) => {
              const header = t.date !== lastDate
              lastDate = t.date
              const a = acc(t.accountId)
              const c = cat(t.category)
              const value = t.type === 'transfer' ? t.amount : signedFor(t, t.type === 'buy' || t.type === 'sell' ? t.cashAccountId : t.accountId)
              const sub =
                t.type === 'transfer'
                  ? `${acc(t.accountId)?.name ?? '?'} → ${acc(t.toAccountId)?.name ?? '?'}`
                  : t.type === 'buy' || t.type === 'sell'
                    ? `${db.positions.find((p) => p.id === t.positionId)?.name ?? 'Position'}${t.cashAccountId ? '' : ' · extern bezahlt'}`
                    : `${a?.institution ?? ''} ${a?.name ?? ''}`
              return (
                <div key={t.id}>
                  {header && <div className="bg-surface-2/40 px-4 py-1.5 text-[11.5px] font-medium text-faint sm:px-5">{fmtDate(t.date)}</div>}
                  <div className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <input type="checkbox" aria-label="Auswählen" checked={selected.has(t.id)} onChange={() => toggle(t.id)} className="h-4 w-4 shrink-0 accent-[#c9ab6e]" />
                    <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => onEdit(t)}>
                      <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: c?.color ?? (t.type === 'transfer' ? '#3a4458' : '#2a3345') }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{t.counterparty || t.note || TX_LABEL[t.type]}</span>
                        <span className="flex flex-wrap items-center gap-1.5 text-xs text-faint">
                          <span className="truncate">{sub}</span>
                          {c && <span>· {c.name}</span>}
                          {t.suggested && <Badge tone="gold">Vorschlag</Badge>}
                          {t.type !== 'income' && t.type !== 'expense' && <Badge>{TX_LABEL[t.type]}</Badge>}
                          {t.payer && t.payer !== 'self' && <Badge>{t.payer === 'parents' ? 'Eltern' : 'Dritte'}</Badge>}
                        </span>
                      </span>
                      <Money v={value} signed={t.type !== 'transfer'} tone={t.type !== 'transfer'} className="text-sm" />
                    </button>
                    {t.suggested && (
                      <button className="shrink-0 rounded-md border border-line px-2 py-1 text-xs text-muted hover:text-ink" onClick={() => update((d) => void (d.transactions.find((x) => x.id === t.id)!.suggested = undefined))}>
                        OK
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          {list.length > limit && (
            <div className="border-t border-line p-3 text-center">
              <Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>
                Weitere {Math.min(PAGE, list.length - limit)} von {list.length - limit} anzeigen
              </Button>
            </div>
          )}
        </Card>
      )}
      {confirm.ui}
    </div>
  )
}
