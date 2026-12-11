import { useMemo, useRef, useState } from 'react'
import type { TxType } from '../../db/schema'
import { update, useDB } from '../../db/store'
import { decodeBytes, findHeader, parseCSV } from '../../lib/csv'
import { fmtDate, fmtDateTime } from '../../lib/format'
import { applyImport, autoMapping, buildCandidates, FIELD_LABEL, FIELD_ORDER, guessPreset, markImportError, presetById, PRESETS, type Candidate, type Mapping } from '../../domain/importers'
import { isDepot } from '../../domain/ledger'
import { TX_LABEL } from '../../domain/labels'
import { Badge, Button, Card, DateInput, Field, Money, MoneyInput, Note, Select, Toggle, toast, useConfirm, cx } from '../../ui/kit'

interface Parsed {
  name: string
  header: string[]
  rows: string[][]
}

const STATUS: Record<Candidate['status'], { label: string; tone: 'pos' | 'muted' | 'warn' | 'neg' }> = {
  new: { label: 'neu', tone: 'pos' },
  duplicate: { label: 'doppelt', tone: 'muted' },
  possibleDuplicate: { label: 'evtl. doppelt', tone: 'warn' },
  skipped: { label: 'übersprungen', tone: 'muted' },
  error: { label: 'Fehler', tone: 'neg' },
}

export default function Import() {
  const db = useDB()
  const fileRef = useRef<HTMLInputElement>(null)
  const accounts = db.accounts.filter((a) => !a.archived && a.kind !== 'liability')
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const acc = db.accounts.find((a) => a.id === accountId)
  const [presetId, setPresetId] = useState('auto')
  const [parsed, setParsed] = useState<Parsed | null>(null)
  const [mapping, setMapping] = useState<Mapping>({})
  const [showMapping, setShowMapping] = useState(false)
  const [overrides, setOverrides] = useState<Record<string, { include?: boolean; category?: string; type?: TxType }>>({})
  const [cashAccountId, setCashAccountId] = useState('')
  const [withBalance, setWithBalance] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const [balanceDate, setBalanceDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [limit, setLimit] = useState(100)
  const confirm = useConfirm()

  const preset = parsed ? (presetId === 'auto' ? guessPreset(parsed.header) : presetById(presetId)) : presetId === 'auto' ? null : presetById(presetId)

  const onFile = async (f: File) => {
    setError(null)
    setOverrides({})
    try {
      const text = decodeBytes(await f.arrayBuffer())
      const rows = parseCSV(text)
      if (rows.length < 2) throw new Error('Die Datei enthält keine Datenzeilen.')
      const h = findHeader(rows)
      const header = rows[h]
      const p = presetId === 'auto' ? guessPreset(header) : presetById(presetId)
      const m = autoMapping(header, p)
      if (m.date === undefined || (m.amount === undefined && m.credit === undefined && m.debit === undefined)) setShowMapping(true)
      setParsed({ name: f.name, header, rows: rows.slice(h + 1).filter((r) => r.length > 1) })
      setMapping(m)
      if (acc && isDepot(acc)) {
        const pos = db.positions.find((x) => x.accountId === acc.id)
        setCashAccountId(pos?.planPayer && pos.planPayer !== 'self' ? '' : (pos?.fundingAccountId ?? ''))
      }
    } catch (e) {
      const msg = (e as Error).message || 'Datei konnte nicht gelesen werden.'
      setError(msg)
      if (acc) update((d) => markImportError(d, acc.id, msg))
    }
  }

  const candidates = useMemo(() => {
    if (!parsed || !acc || !preset) return []
    return buildCandidates(db, { accountId: acc.id, preset, header: parsed.header, rows: parsed.rows, mapping, cashAccountId: cashAccountId || undefined, fileName: parsed.name })
  }, [db, parsed, acc, preset, mapping, cashAccountId])

  const effective = candidates.map((c) => {
    const o = overrides[c.key]
    const tx = { ...c.tx }
    if (o?.type && (tx.type === 'income' || tx.type === 'expense')) tx.type = o.type
    if (o?.category !== undefined) {
      tx.category = o.category || undefined
      tx.suggested = undefined
    }
    return { ...c, tx, include: o?.include ?? c.include }
  })
  const counts = effective.reduce<Record<string, number>>((s, c) => ((s[c.status] = (s[c.status] ?? 0) + 1), s), {})
  const chosen = effective.filter((c) => c.include && c.status !== 'error' && c.status !== 'skipped')
  const maxDate = chosen.reduce((m, c) => (c.tx.date > m ? c.tx.date : m), '')

  const doImport = () => {
    if (!acc) return
    let res = { added: 0, skipped: 0, from: null as string | null, to: null as string | null }
    update((d) => {
      res = applyImport(d, acc.id, effective, withBalance && balance !== null ? { date: balanceDate || maxDate, value: balance } : null)
    })
    toast(`${res.added} Buchungen importiert${res.from ? ` (${fmtDate(res.from)} – ${fmtDate(res.to)})` : ''}`)
    setParsed(null)
    setOverrides({})
    setWithBalance(false)
    setBalance(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const sources = useMemo(() => {
    const m = new Map<string, { count: number; from: string; to: string; created: string }>()
    for (const t of db.transactions) {
      if (!t.importSource || !t.importHash) continue
      const x = m.get(t.importSource) ?? { count: 0, from: t.date, to: t.date, created: t.createdAt }
      x.count++
      if (t.date < x.from) x.from = t.date
      if (t.date > x.to) x.to = t.date
      if (t.createdAt > x.created) x.created = t.createdAt
      m.set(t.importSource, x)
    }
    return [...m].sort((a, b) => (a[1].created < b[1].created ? 1 : -1))
  }, [db.transactions])

  const cats = (type: TxType) => db.categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'))
  const colOptions = [{ value: '-1', label: '— nicht vorhanden —' }, ...(parsed?.header.map((h, i) => ({ value: String(i), label: h || `Spalte ${i + 1}` })) ?? [])]

  return (
    <div className="space-y-5 md:space-y-6">
      <Card title="CSV-Datei importieren">
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          <Field label="Zielkonto">
            <Select value={accountId} onChange={(v) => (setAccountId(v), setParsed(null))} options={accounts.map((a) => ({ value: a.id, label: `${a.institution} · ${a.name}` }))} />
          </Field>
          <Field label="Format">
            <Select value={presetId} onChange={(v) => (setPresetId(v), parsed && setMapping(autoMapping(parsed.header, v === 'auto' ? guessPreset(parsed.header) : presetById(v))))} options={[{ value: 'auto', label: 'Automatisch erkennen' }, ...PRESETS.map((p) => ({ value: p.id, label: p.name + (p.beta ? ' (Beta)' : '') }))]} />
          </Field>
          <Field label="Datei">
            <input ref={fileRef} type="file" accept=".csv,.txt,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
            <Button className="w-full" onClick={() => fileRef.current?.click()}>
              {parsed ? parsed.name : 'CSV auswählen'}
            </Button>
          </Field>
        </div>
        {preset && (
          <div className="mt-4 text-[13px] leading-relaxed text-muted">
            <span className="font-medium text-ink-2">{preset.name}{preset.beta && <> <Badge tone="warn">Beta</Badge></>}:</span> {preset.description}
          </div>
        )}
        {!parsed && (
          <ul className="mt-4 space-y-1.5 text-[13px] text-muted">
            {PRESETS.slice(0, 3).map((p) => (
              <li key={p.id}>
                <span className="text-ink-2">{p.name}:</span> {p.description}
              </li>
            ))}
          </ul>
        )}
        {error && <Note tone="neg" className="mt-4">{error}</Note>}
        <p className="mt-4 text-xs text-faint">Die Datei wird nur lokal im Browser gelesen und nirgends hochgeladen. Doppelte Buchungen werden erkannt – auch bei wiederholtem oder überlappendem Import.</p>
      </Card>

      {parsed && acc && (
        <>
          <Card
            title="Spaltenzuordnung"
            sub={`${parsed.rows.length} Zeilen · ${parsed.header.length} Spalten`}
            action={<Button size="sm" variant="ghost" onClick={() => setShowMapping((v) => !v)}>{showMapping ? 'Ausblenden' : 'Anpassen'}</Button>}
          >
            {showMapping ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {FIELD_ORDER.map((f) => (
                  <Field key={f} label={FIELD_LABEL[f]}>
                    <Select value={String(mapping[f] ?? -1)} onChange={(v) => setMapping((m) => ({ ...m, [f]: Number(v) < 0 ? undefined : Number(v) }))} options={colOptions} />
                  </Field>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 text-xs">
                {FIELD_ORDER.filter((f) => mapping[f] !== undefined).map((f) => (
                  <Badge key={f}>
                    {FIELD_LABEL[f]} ← {parsed.header[mapping[f]!]}
                  </Badge>
                ))}
              </div>
            )}
            {isDepot(acc) && (
              <div className="mt-4 max-w-sm">
                <Field label="Käufe bezahlt von" hint="Deka: leer lassen, wenn die Eltern direkt einzahlen.">
                  <Select value={cashAccountId} onChange={setCashAccountId} options={[{ value: '', label: 'Extern (z. B. Eltern)' }, ...db.accounts.filter((a) => !isDepot(a) && !a.archived).map((a) => ({ value: a.id, label: `${a.institution} ${a.name}` }))]} />
                </Field>
              </div>
            )}
          </Card>

          <Card title="Vorschau" sub="Kategorie-Vorschläge stammen aus deinen Regeln und lassen sich hier oder später korrigieren.">
            <div className="mb-4 flex flex-wrap gap-2">
              {(Object.keys(STATUS) as Candidate['status'][]).filter((s) => counts[s]).map((s) => (
                <Badge key={s} tone={STATUS[s].tone}>{counts[s]} {STATUS[s].label}</Badge>
              ))}
            </div>
            <div className="-mx-4 overflow-x-auto px-4 scrollbar-thin sm:mx-0 sm:px-0">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-[11.5px] uppercase tracking-[0.06em] text-faint">
                    <th className="w-8 py-2" />
                    <th className="py-2 pr-3 font-medium">Datum</th>
                    <th className="py-2 pr-3 font-medium">Beschreibung</th>
                    <th className="py-2 pr-3 font-medium">Art</th>
                    <th className="py-2 pr-3 font-medium">Kategorie</th>
                    <th className="py-2 pr-3 text-right font-medium">Betrag</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {effective.slice(0, limit).map((c) => {
                    const canEdit = c.tx.type === 'income' || c.tx.type === 'expense'
                    const disabled = c.status === 'error' || c.status === 'skipped'
                    const sign = ['expense', 'fee', 'tax', 'buy'].includes(c.tx.type) || (c.tx.type === 'transfer' && c.tx.accountId === acc.id) ? -1 : 1
                    return (
                      <tr key={c.key} className={cx('border-b border-line last:border-0', (!c.include || disabled) && 'opacity-50')}>
                        <td className="py-2">
                          <input type="checkbox" aria-label="Importieren" disabled={disabled} checked={c.include && !disabled} onChange={(e) => setOverrides((o) => ({ ...o, [c.key]: { ...o[c.key], include: e.target.checked } }))} className="h-4 w-4 accent-[#c9ab6e]" />
                        </td>
                        <td className="num whitespace-nowrap py-2 pr-3 text-muted">{c.tx.date ? fmtDate(c.tx.date) : '–'}</td>
                        <td className="max-w-[260px] py-2 pr-3">
                          <div className="truncate text-ink-2">{c.tx.counterparty || c.tx.note || '—'}</div>
                          {c.tx.counterparty && c.tx.note && <div className="truncate text-xs text-faint">{c.tx.note}</div>}
                        </td>
                        <td className="py-2 pr-3">
                          {canEdit ? (
                            <Select value={c.tx.type} onChange={(type) => setOverrides((o) => ({ ...o, [c.key]: { ...o[c.key], type } }))} options={[{ value: 'income', label: 'Einnahme' }, { value: 'expense', label: 'Ausgabe' }]} className="!h-8 !w-[110px] text-xs" />
                          ) : (
                            <span className="text-xs text-muted">{TX_LABEL[c.tx.type]}{c.tx.type === 'transfer' && <> → {db.accounts.find((a) => a.id === (c.tx.accountId === acc.id ? c.tx.toAccountId : c.tx.accountId))?.name}</>}</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          {canEdit && (
                            <Select value={c.tx.category ?? ''} onChange={(category) => setOverrides((o) => ({ ...o, [c.key]: { ...o[c.key], category } }))} options={[{ value: '', label: 'Ohne' }, ...cats(c.tx.type).map((x) => ({ value: x.id, label: x.name }))]} className={cx('!h-8 !w-[150px] text-xs', c.tx.suggested && '!border-gold/50')} />
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right">
                          <Money v={sign * c.tx.amount} signed tone />
                        </td>
                        <td className="py-2">
                          <Badge tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Badge>
                          {c.message && <div className="mt-0.5 max-w-[220px] text-[11px] leading-snug text-faint">{c.message}</div>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {effective.length > limit && (
              <div className="mt-3 text-center">
                <Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + 200)}>Weitere Zeilen anzeigen ({effective.length - limit})</Button>
              </div>
            )}

            {!isDepot(acc) && (
              <div className="mt-5 border-t border-line pt-4">
                <Toggle checked={withBalance} onChange={(v) => (setWithBalance(v), setBalanceDate(maxDate))} label="Kontostand laut Bank mit bestätigen" hint="Empfohlen: Saldo am letzten Buchungstag aus dem Online-Banking übernehmen – so stimmt der Kontostand garantiert." />
                {withBalance && (
                  <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
                    <Field label="Stand am">
                      <DateInput value={balanceDate || maxDate} onChange={setBalanceDate} />
                    </Field>
                    <Field label="Kontostand">
                      <MoneyInput value={balance} onChange={setBalance} allowNegative />
                    </Field>
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <Button variant="ghost" onClick={() => setParsed(null)}>Verwerfen</Button>
              <Button variant="primary" disabled={!chosen.length} onClick={doImport}>
                {chosen.length} Buchungen importieren
              </Button>
            </div>
          </Card>
        </>
      )}

      <Card title="Import-Verlauf">
        <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {db.accounts.filter((a) => !a.archived).map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-[13px]">
              <span className="truncate text-ink-2">{a.institution} {a.name}</span>
              <span className={cx('shrink-0 text-xs', a.lastSyncError ? 'text-neg' : 'text-faint')}>{a.lastSyncError ? 'Fehler' : a.lastSyncAt ? fmtDateTime(a.lastSyncAt) : 'nie'}</span>
            </div>
          ))}
        </div>
        {sources.length === 0 ? (
          <div className="text-sm text-muted">Noch keine Importe.</div>
        ) : (
          sources.map(([name, s]) => (
            <div key={name} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
              <span className="min-w-0">
                <span className="block truncate text-ink-2">{name}</span>
                <span className="text-xs text-faint">{s.count} Buchungen · {fmtDate(s.from)} – {fmtDate(s.to)} · importiert {fmtDateTime(s.created)}</span>
              </span>
              <Button size="sm" variant="ghost" onClick={() => confirm.ask(`Alle ${s.count} Buchungen aus „${name}“ entfernen?`, () => update((d) => void (d.transactions = d.transactions.filter((t) => !(t.importSource === name && t.importHash)))), 'Import rückgängig machen')}>
                Rückgängig
              </Button>
            </div>
          ))
        )}
      </Card>
      {confirm.ui}
    </div>
  )
}
