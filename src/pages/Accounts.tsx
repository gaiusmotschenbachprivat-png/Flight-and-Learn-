import { useState } from 'react'
import type { Account, AccountKind } from '../db/schema'
import { update, useDB } from '../db/store'
import { today } from '../lib/dates'
import { fmtDate, fmtDateTime, fmtPct } from '../lib/format'
import { uid } from '../lib/id'
import { isDepot, ledgerOf } from '../domain/ledger'
import { signedFor, TX_LABEL } from '../domain/labels'
import { KIND_LABEL, totalsAt } from '../domain/wealth'
import { BalanceSheet, blankTx, TransactionSheet, ValuationSheet } from '../ui/forms'
import { Badge, Button, Card, Field, Money, MoneyInput, Note, Page, PercentInput, Progress, Select, Sheet, TextInput, toast, useConfirm } from '../ui/kit'
import { go } from '../ui/router'

type Draft = Partial<Account> & { startBalance?: number | null }

function AccountEditor({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const [a, setA] = useState<Draft>(initial)
  const set = (p: Partial<Draft>) => setA((x) => ({ ...x, ...p }))
  const isNew = !initial.id
  const depot = a.kind === 'etf' || a.kind === 'fund'
  const save = () => {
    if (!a.name?.trim() || !a.kind) return
    update((d) => {
      if (isNew) {
        const id = uid('acc-')
        d.accounts.push({
          id,
          name: a.name!.trim(),
          institution: a.institution?.trim() || 'Eigenes',
          kind: a.kind!,
          iban: a.iban?.replace(/\s/g, '') || undefined,
          purpose: a.purpose,
          minBalance: a.minBalance ?? undefined,
          targetBalance: a.targetBalance ?? undefined,
          interestRate: a.interestRate ?? undefined,
          dataSource: 'manual',
          order: d.accounts.length,
          createdAt: new Date().toISOString(),
        })
        if (depot) {
          const pid = uid('pos-')
          d.positions.push({
            id: pid,
            accountId: id,
            name: `${a.name!.trim()} – Bestand`,
            assetType: a.kind === 'etf' ? 'etf' : 'fund',
            partialExemption: 0.3,
            openingCost: a.startBalance ?? 0,
            createdAt: new Date().toISOString(),
          })
          if (a.startBalance)
            d.valuations.push({
              id: uid('val-'),
              positionId: pid,
              date: today(),
              value: a.startBalance,
              source: 'setup',
            })
        } else if (a.startBalance !== undefined && a.startBalance !== null) {
          d.anchors.push({
            id: uid('anc-'),
            accountId: id,
            date: today(),
            value: a.startBalance,
            source: 'setup',
          })
        }
      } else {
        const x = d.accounts.find((y) => y.id === a.id)
        if (!x) return
        x.name = a.name!.trim()
        x.institution = a.institution?.trim() || x.institution
        x.kind = a.kind!
        x.iban = a.iban?.replace(/\s/g, '') || undefined
        x.purpose = a.purpose
        x.minBalance = a.minBalance ?? undefined
        x.targetBalance = a.targetBalance ?? undefined
        x.interestRate = a.interestRate ?? undefined
      }
    })
    toast(isNew ? 'Konto angelegt' : 'Konto gespeichert')
    onClose()
  }
  const kinds = (Object.keys(KIND_LABEL) as AccountKind[]).map((k) => ({
    value: k,
    label: KIND_LABEL[k],
  }))
  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'Neues Konto' : 'Konto bearbeiten'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button variant="primary" disabled={!a.name?.trim()} onClick={save}>
            Speichern
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3.5">
        <Field label="Bezeichnung">
          <TextInput value={a.name ?? ''} onChange={(name) => set({ name })} autoFocus={isNew} />
        </Field>
        <Field label="Institut">
          <TextInput value={a.institution ?? ''} onChange={(institution) => set({ institution })} />
        </Field>
        <Field label="Art" className="col-span-2">
          <Select value={a.kind ?? 'checking'} onChange={(kind) => set({ kind })} options={kinds} />
        </Field>
        {!depot && a.kind !== 'liability' && (
          <Field label="IBAN (optional)" className="col-span-2" hint="Nur lokal gespeichert – hilft, Umbuchungen zwischen eigenen Konten beim Import zu erkennen.">
            <TextInput value={a.iban ?? ''} onChange={(iban) => set({ iban })} placeholder="DE…" />
          </Field>
        )}
        <Field label="Zweck" className="col-span-2">
          <TextInput value={a.purpose ?? ''} onChange={(purpose) => set({ purpose })} />
        </Field>
        {!depot && (
          <>
            <Field label="Mindestbestand">
              <MoneyInput value={a.minBalance ?? null} onChange={(v) => set({ minBalance: v ?? undefined })} />
            </Field>
            <Field label="Zielbestand">
              <MoneyInput value={a.targetBalance ?? null} onChange={(v) => set({ targetBalance: v ?? undefined })} />
            </Field>
          </>
        )}
        {a.kind === 'cash' && (
          <Field label="Zins p. a." className="col-span-2" hint="Für Prognosen; tatsächliche Zinsen werden als Buchung erfasst.">
            <PercentInput value={a.interestRate ?? 0} onChange={(v) => set({ interestRate: v })} min={0} max={20} />
          </Field>
        )}
        {isNew && (
          <Field label={depot ? 'Aktueller Depotwert' : a.kind === 'liability' ? 'Offener Betrag' : 'Aktueller Kontostand'} className="col-span-2">
            <MoneyInput value={a.startBalance ?? null} onChange={(v) => set({ startBalance: v })} allowNegative={!depot && a.kind !== 'liability'} />
          </Field>
        )}
      </div>
    </Sheet>
  )
}

export default function Accounts() {
  const db = useDB()
  const L = ledgerOf(db)
  const t = totalsAt(db)
  const [edit, setEdit] = useState<Draft | null>(null)
  const [balanceFor, setBalanceFor] = useState<string | null>(null)
  const [valuationFor, setValuationFor] = useState<string | null>(null)
  const [tx, setTx] = useState<ReturnType<typeof blankTx> | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const confirm = useConfirm()
  const list = db.accounts.filter((a) => showArchived || !a.archived).sort((a, b) => a.order - b.order)

  const move = (id: string, dir: -1 | 1) =>
    update((d) => {
      const sorted = [...d.accounts].sort((a, b) => a.order - b.order)
      const i = sorted.findIndex((a) => a.id === id)
      const j = i + dir
      if (j < 0 || j >= sorted.length) return
      ;[sorted[i], sorted[j]] = [sorted[j], sorted[i]]
      sorted.forEach((a, k) => (d.accounts.find((x) => x.id === a.id)!.order = k))
    })

  const used = (id: string) =>
    db.transactions.some((x) => x.accountId === id || x.toAccountId === id || x.cashAccountId === id) ||
    db.goals.some((g) => g.accountIds.includes(id)) ||
    db.positions.some((p) => p.accountId === id && db.transactions.some((x) => x.positionId === p.id))

  return (
    <Page
      title="Konten"
      subtitle={
        <>
          Nettovermögen <Money v={t.net} />
        </>
      }
      actions={
        <>
          <Button size="sm" onClick={() => go('cashflow', 'import')}>
            CSV importieren
          </Button>
          <Button size="sm" variant="primary" onClick={() => setEdit({ kind: 'checking', institution: '' })}>
            Konto hinzufügen
          </Button>
        </>
      }
    >
      <Note>
        Keine Live-Bankanbindung – Stände kommen per CSV-Import oder von Hand.{' '}
        <button className="inline-flex h-7 items-center underline underline-offset-2 hover:text-ink" onClick={() => go('einstellungen', 'bank')}>
          Warum?
        </button>
      </Note>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {list.map((a, idx) => {
          const v = t.byAccount[a.id] ?? 0
          const shown = a.kind === 'liability' ? -v : v
          const depot = isDepot(a)
          const confirmed = L.lastConfirmed(a.id)
          const recent = db.transactions
            .filter((x) => x.accountId === a.id || x.toAccountId === a.id || x.cashAccountId === a.id)
            .sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : x.createdAt < y.createdAt ? 1 : -1))
            .slice(0, 4)
          const positions = db.positions.filter((p) => p.accountId === a.id && !p.archived)
          const isOpen = openId === a.id
          return (
            <Card key={a.id} className={a.archived ? 'opacity-60' : ''}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-faint">{a.institution}</div>
                  <div className="truncate text-[17px] font-semibold text-ink">{a.name}</div>
                  {a.archived && (
                    <div className="mt-1">
                      <Badge tone="warn">archiviert</Badge>
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <Money v={shown} className="text-xl font-semibold" />
                  {a.kind === 'liability' && <div className="text-xs text-faint">offen</div>}
                  <div className="mt-0.5 text-[11px] text-faint">{confirmed ? `Stand vom ${fmtDate(confirmed)}` : 'noch nicht bestätigt'}</div>
                </div>
              </div>
              {isOpen && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge>{KIND_LABEL[a.kind]}</Badge>
                  <Badge tone={a.dataSource === 'csv' ? 'gold' : 'muted'}>{a.dataSource === 'csv' ? 'CSV-Import' : 'Manuell'}</Badge>
                  {a.interestRate ? <Badge>{fmtPct(a.interestRate)} Zins</Badge> : null}
                </div>
              )}
              {isOpen && a.purpose && <p className="mt-3 text-[13px] text-muted">{a.purpose}</p>}

              {(a.minBalance !== undefined || a.targetBalance !== undefined) && (
                <div className="mt-4 space-y-3">
                  {a.minBalance !== undefined && (
                    <div>
                      <div className="flex justify-between text-xs text-muted">
                        <span>
                          Mindestbestand <Money v={a.minBalance} whole />
                        </span>
                        {shown < a.minBalance ? (
                          <span className="text-warn">
                            fehlt <Money v={a.minBalance - shown} />
                          </span>
                        ) : (
                          <span className="text-pos">erfüllt</span>
                        )}
                      </div>
                      <Progress value={a.minBalance ? shown / a.minBalance : 1} tone={shown >= a.minBalance ? 'pos' : 'gold'} className="mt-1.5" />
                    </div>
                  )}
                  {a.targetBalance !== undefined && (
                    <div>
                      <div className="flex justify-between text-xs text-muted">
                        <span>
                          Ziel <Money v={a.targetBalance} whole />
                        </span>
                        {shown < a.targetBalance ? (
                          <span>
                            fehlt <Money v={a.targetBalance - shown} />
                          </span>
                        ) : (
                          <span className="text-pos">erreicht</span>
                        )}
                      </div>
                      <Progress value={a.targetBalance ? shown / a.targetBalance : 1} tone={shown >= a.targetBalance ? 'pos' : 'gold'} className="mt-1.5" />
                    </div>
                  )}
                </div>
              )}

              {depot && positions.length > 0 && (
                <div className="mt-4 border-t border-line pt-3">
                  {positions.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                      <span className="min-w-0 truncate text-ink-2">{p.name}</span>
                      <span className="flex items-center gap-2">
                        <Money v={L.positionValue(p.id, today())} />
                        <Button size="sm" variant="ghost" onClick={() => setValuationFor(p.id)}>
                          Wert
                        </Button>
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {a.lastSyncError && !isOpen && <div className="mt-3 text-xs text-neg">Fehler beim letzten Import – Details ansehen</div>}
              {isOpen && (
                <div className="mt-4 space-y-1 border-t border-line pt-3 text-xs">
                  <div className="flex justify-between gap-2 text-faint">
                    <span>Letzter Import</span>
                    <span>{a.lastSyncAt ? fmtDateTime(a.lastSyncAt) : 'noch keine'}</span>
                  </div>
                  {confirmed && (
                    <div className="flex justify-between gap-2 text-faint">
                      <span>{depot ? 'Letzte Bewertung' : 'Bestätigter Kontostand'}</span>
                      <span>{fmtDate(confirmed)}</span>
                    </div>
                  )}
                  {a.lastSyncError && (
                    <div className="flex items-start justify-between gap-2 text-neg">
                      <span>Fehler beim letzten Import: {a.lastSyncError}</span>
                      <button className="shrink-0 text-muted hover:text-ink" onClick={() => update((d) => void (d.accounts.find((x) => x.id === a.id)!.lastSyncError = undefined))}>
                        ausblenden
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isOpen && recent.length > 0 && (
                <div className="mt-3 border-t border-line pt-2">
                  {recent.map((x) => (
                    <button key={x.id} className="flex w-full items-center justify-between gap-3 py-1.5 text-left text-[13px] hover:text-ink" onClick={() => setTx(x)}>
                      <span className="min-w-0 truncate text-muted">
                        {fmtDate(x.date)} · {x.counterparty || x.note || TX_LABEL[x.type]}
                      </span>
                      <Money v={signedFor(x, depot ? undefined : a.id)} signed tone />
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {depot ? (
                  <Button size="sm" onClick={() => go('investments')}>
                    Positionen
                  </Button>
                ) : (
                  <Button size="sm" variant="primary" onClick={() => setBalanceFor(a.id)}>
                    Kontostand aktualisieren
                  </Button>
                )}
                <Button size="sm" onClick={() => setTx(blankTx(db, depot ? 'buy' : 'expense', depot ? undefined : a.id))}>
                  Buchung
                </Button>
                <Button size="sm" variant="ghost" className="ml-auto" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : a.id)}>
                  {isOpen ? 'Weniger ▴' : 'Details ▾'}
                </Button>
              </div>
              {isOpen && (
                <>
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                    <Button size="sm" variant="ghost" onClick={() => setEdit({ ...a })}>
                      Bearbeiten
                    </Button>
                    <span className="ml-auto flex">
                      <Button size="sm" variant="ghost" aria-label="Nach oben" disabled={idx === 0} onClick={() => move(a.id, -1)}>
                        ↑
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Nach unten" disabled={idx === list.length - 1} onClick={() => move(a.id, 1)}>
                        ↓
                      </Button>
                    </span>
                  </div>
                  <div className="mt-2 flex gap-1 text-xs">
                    <button
                      className="h-8 rounded-lg px-2 text-faint hover:bg-surface-2 hover:text-ink"
                      onClick={() => update((d) => void (d.accounts.find((x) => x.id === a.id)!.archived = !a.archived))}
                    >
                      {a.archived ? 'Wiederherstellen' : 'Archivieren'}
                    </button>
                    {!used(a.id) && (
                      <button
                        className="h-8 rounded-lg px-2 text-faint hover:bg-surface-2 hover:text-neg"
                        onClick={() =>
                          confirm.ask(`Konto „${a.name}“ mit allen Ständen löschen?`, () =>
                            update((d) => {
                              const pids = d.positions.filter((p) => p.accountId === a.id).map((p) => p.id)
                              d.accounts = d.accounts.filter((x) => x.id !== a.id)
                              d.anchors = d.anchors.filter((x) => x.accountId !== a.id)
                              d.positions = d.positions.filter((p) => p.accountId !== a.id)
                              d.valuations = d.valuations.filter((v) => !pids.includes(v.positionId))
                            }),
                          )
                        }
                      >
                        Löschen
                      </button>
                    )}
                  </div>
                </>
              )}
            </Card>
          )
        })}
      </div>
      {db.accounts.some((a) => a.archived) && (
        <button className="text-xs text-muted hover:text-ink" onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? 'Archivierte ausblenden' : 'Archivierte Konten anzeigen'}
        </button>
      )}

      {edit && <AccountEditor initial={edit} onClose={() => setEdit(null)} />}
      {balanceFor && <BalanceSheet accountId={balanceFor} onClose={() => setBalanceFor(null)} />}
      {valuationFor && <ValuationSheet positionId={valuationFor} onClose={() => setValuationFor(null)} />}
      <TransactionSheet open={!!tx} initial={tx} onClose={() => setTx(null)} />
      {confirm.ui}
    </Page>
  )
}
