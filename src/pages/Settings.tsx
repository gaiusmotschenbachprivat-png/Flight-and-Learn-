import { useEffect, useRef, useState } from 'react'
import { deleteSnapshot, listSnapshots, makeBackup, parseBackupFile, readBackup, readSnapshot, unlockVault, wipeAll, type BackupFile, type SnapshotInfo } from '../db/persistence'
import { currentSession, update, useDB, useStore } from '../db/store'
import { passphraseScore } from '../lib/crypto'
import { downloadBlob, stamp } from '../lib/download'
import { fmtDate, fmtDateTime, fmtPct } from '../lib/format'
import { pdfReport, TABLE_LABEL, tableCSV, workbook, type TableId } from '../domain/exports'
import { Badge, Button, Card, Field, Grid, MoneyInput, Note, NumberInput, Page, PercentInput, Row, Select, Sheet, Tabs, TextInput, Toggle, toast, useConfirm } from '../ui/kit'
import { useSubTab } from '../ui/router'

const TABS = ['sicherheit', 'daten', 'bank', 'annahmen'] as const
type Tab = (typeof TABS)[number]

function Security() {
  const db = useDB()
  const [old, setOld] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])
  const change = async () => {
    setBusy(true)
    setErr(null)
    try {
      await unlockVault(old)
      await useStore.getState().changePassphrase(pw)
      toast('Passwort geändert – alle Daten und Wiederherstellungspunkte neu verschlüsselt')
      setOld('')
      setPw('')
      setPw2('')
    } catch (e) {
      setErr((e as Error).message === 'Passwort falsch.' ? 'Das aktuelle Passwort ist falsch.' : (e as Error).message)
    }
    setBusy(false)
  }
  return (
    <Grid cols="lg:grid-cols-2">
      <Card title="Schutz">
        <Toggle checked={db.settings.hideAmounts} onChange={(v) => update((d) => void (d.settings.hideAmounts = v))} label="Beträge verbergen" hint="Für unterwegs: alle Beträge werden als ••• angezeigt." />
        <div className="mt-4 grid grid-cols-2 items-end gap-3">
          <Field label="Automatisch sperren nach">
            <Select value={String(db.settings.autoLockMinutes)} onChange={(v) => update((d) => void (d.settings.autoLockMinutes = Number(v)))} options={[1, 2, 5, 10, 15, 30].map((m) => ({ value: String(m), label: `${m} Min. Inaktivität` }))} />
          </Field>
          <Button onClick={() => useStore.getState().lock()}>Jetzt sperren</Button>
        </div>
        <div className="mt-5 space-y-1.5 text-[13px] leading-relaxed text-muted">
          <p>• Verschlüsselung: AES-256-GCM, Schlüssel per PBKDF2-SHA-256 (600.000 Iterationen) aus deinem Passwort – nur im Arbeitsspeicher, nie gespeichert.</p>
          <p>• Speicherort: IndexedDB dieses Browsers. Keine Server, kein Tracking, keine externen Schriften oder Skripte (Content-Security-Policy: nur eigene Quelle).</p>
          <p>• Keine Bank-Zugangsdaten, PINs oder TANs – die App fragt sie nie ab.</p>
          <p>• Übertragung der App selbst: HTTPS (GitHub Pages). Deine Finanzdaten verlassen das Gerät nur als Datei, die du selbst exportierst.</p>
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-faint">
          Dauerhafter Speicher: {persisted === null ? 'unbekannt' : persisted ? <Badge tone="pos">gewährt</Badge> : <Badge tone="warn">nicht gewährt</Badge>}
        </div>
        {persisted === false && <p className="mt-2 text-xs text-faint">iPhone/iPad: Über „Teilen → Zum Home-Bildschirm“ installieren, damit Safari die Daten nicht nach längerer Nichtnutzung löscht. Regelmäßig sichern.</p>}
      </Card>
      <Card title="Passwort ändern">
        <div className="space-y-3.5">
          <Field label="Aktuelles Passwort"><TextInput type="password" autoComplete="current-password" value={old} onChange={setOld} /></Field>
          <Field label="Neues Passwort (mind. 10 Zeichen)" hint={pw ? `Stärke: ${['sehr schwach', 'schwach', 'mittel', 'gut', 'stark'][passphraseScore(pw)]}` : undefined}><TextInput type="password" autoComplete="new-password" value={pw} onChange={setPw} /></Field>
          <Field label="Neues Passwort wiederholen" error={pw2 && pw !== pw2 ? 'Stimmt nicht überein.' : err}><TextInput type="password" autoComplete="new-password" value={pw2} onChange={setPw2} /></Field>
          <Button variant="primary" disabled={busy || !old || pw.length < 10 || pw !== pw2} onClick={change}>{busy ? 'Verschlüssele neu …' : 'Passwort ändern'}</Button>
        </div>
      </Card>
    </Grid>
  )
}

function Data() {
  const db = useDB()
  const confirm = useConfirm()
  const fileRef = useRef<HTMLInputElement>(null)
  const [snaps, setSnaps] = useState<SnapshotInfo[]>([])
  const [mode, setMode] = useState<'app' | 'separate' | 'plain'>('app')
  const [bpw, setBpw] = useState('')
  const [busy, setBusy] = useState(false)
  const [restore, setRestore] = useState<BackupFile | null>(null)
  const [rpw, setRpw] = useState('')
  const [rerr, setRerr] = useState<string | null>(null)
  const [wipe, setWipe] = useState('')
  const refresh = () => listSnapshots().then(setSnaps).catch(() => setSnaps([]))
  useEffect(() => void refresh(), [])

  const backup = async () => {
    setBusy(true)
    try {
      let pass: string | null = null
      if (mode !== 'plain') {
        if (!bpw) throw new Error('Passwort eingeben')
        if (mode === 'app') await unlockVault(bpw)
        pass = bpw
      }
      await useStore.getState().flush()
      const blob = await makeBackup(useStore.getState().db!, pass)
      downloadBlob(blob, `wealth-sicherung-${stamp()}${pass ? '' : '-UNVERSCHLUESSELT'}.json`)
      update((d) => void (d.settings.lastBackupAt = new Date().toISOString()))
      toast('Sicherung erstellt')
      setBpw('')
    } catch (e) {
      toast((e as Error).message === 'Passwort falsch.' ? 'Das App-Passwort ist falsch.' : (e as Error).message, 'err')
    }
    setBusy(false)
  }

  const doRestore = async () => {
    if (!restore) return
    setRerr(null)
    try {
      const data = await readBackup(restore, restore.encrypted ? rpw : null)
      await useStore.getState().snapshot()
      await useStore.getState().replace(data)
      toast('Sicherung wiederhergestellt (vorheriger Stand als Wiederherstellungspunkt gesichert)')
      setRestore(null)
      setRpw('')
      void refresh()
    } catch (e) {
      setRerr((e as Error).message)
    }
  }

  const exp = async (kind: 'xlsx' | 'pdf' | TableId) => {
    try {
      if (kind === 'xlsx') downloadBlob(workbook(db), `wealth-export-${stamp()}.xlsx`)
      else if (kind === 'pdf') downloadBlob(await pdfReport(db), `wealth-bericht-${stamp()}.pdf`)
      else downloadBlob(tableCSV(db, kind), `wealth-${kind}-${stamp()}.csv`)
    } catch (e) {
      console.error(e)
      toast('Export fehlgeschlagen', 'err')
    }
  }

  return (
    <div className="space-y-5 md:space-y-6">
      <Grid cols="lg:grid-cols-2">
        <Card title="Sicherung erstellen" sub={db.settings.lastBackupAt ? `Letzte Sicherung: ${fmtDateTime(db.settings.lastBackupAt)}` : 'Noch keine Sicherung erstellt'}>
          <div className="space-y-3.5">
            <Field label="Verschlüsselung">
              <Select value={mode} onChange={setMode} options={[{ value: 'app', label: 'Mit meinem App-Passwort (empfohlen)' }, { value: 'separate', label: 'Mit separatem Passwort' }, { value: 'plain', label: 'Unverschlüsselt (nicht empfohlen)' }]} />
            </Field>
            {mode !== 'plain' && <Field label={mode === 'app' ? 'App-Passwort zur Bestätigung' : 'Passwort für die Sicherung'}><TextInput type="password" value={bpw} onChange={setBpw} /></Field>}
            {mode === 'plain' && <Note tone="warn">Die Datei enthält alle Finanzdaten im Klartext. Nur für den Umzug in eine andere Software verwenden und danach löschen.</Note>}
            <Button variant="primary" disabled={busy || (mode !== 'plain' && !bpw)} onClick={backup}>Sicherung herunterladen</Button>
            <p className="text-xs leading-relaxed text-faint">Die Sicherungsdatei ist auch der Weg auf ein zweites Gerät: dort „Sicherung wiederherstellen“ wählen. Ablage z. B. in iCloud Drive – verschlüsselt ist sie dort ohne dein Passwort unlesbar.</p>
          </div>
          <div className="mt-4 border-t border-line pt-4">
            <Field label="Erinnerung an Sicherung alle">
              <Select value={String(db.settings.backupReminderDays)} onChange={(v) => update((d) => void (d.settings.backupReminderDays = Number(v)))} options={[{ value: '0', label: 'Nie' }, ...[7, 14, 30].map((n) => ({ value: String(n), label: `${n} Tage` }))]} />
            </Field>
          </div>
        </Card>
        <Card title="Sicherung wiederherstellen">
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setRestore(parseBackupFile(await f.text())); setRerr(null) } catch (x) { toast((x as Error).message, 'err') } e.target.value = '' }} />
          <p className="mb-4 text-[13px] leading-relaxed text-muted">Ersetzt alle aktuellen Daten durch den Stand der Sicherung. Der jetzige Stand wird vorher als Wiederherstellungspunkt gespeichert.</p>
          <Button onClick={() => fileRef.current?.click()}>Sicherungsdatei wählen</Button>
        </Card>
      </Grid>

      <Card title="Wiederherstellungspunkte" sub="Automatisch täglich (30 Tage, danach monatlich für 3 Jahre), lokal verschlüsselt." action={<Button size="sm" variant="ghost" onClick={async () => { await useStore.getState().snapshot(); void refresh(); toast('Wiederherstellungspunkt erstellt') }}>+ Jetzt erstellen</Button>}>
        <div className="max-h-[320px] overflow-y-auto scrollbar-thin">
          {snaps.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
              <span>{fmtDateTime(s.savedAt)} <Badge tone={s.kind === 'manual' ? 'gold' : 'muted'}>{s.kind === 'manual' ? 'manuell' : 'automatisch'}</Badge></span>
              <span className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => confirm.ask(`Auf den Stand vom ${fmtDateTime(s.savedAt)} zurücksetzen? Der aktuelle Stand wird vorher gesichert.`, async () => { const sess = currentSession(); if (!sess) return; const data = await readSnapshot(sess, s.id); await useStore.getState().snapshot(); await useStore.getState().replace(data); void refresh(); toast('Stand wiederhergestellt') }, 'Wiederherstellen')}>Wiederherstellen</Button>
                <Button size="sm" variant="ghost" onClick={async () => { await deleteSnapshot(s.id); void refresh() }}>Löschen</Button>
              </span>
            </div>
          ))}
          {!snaps.length && <div className="text-sm text-muted">Noch keine.</div>}
        </div>
      </Card>

      <Card title="Export">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => exp('xlsx')}>Excel (alle Tabellen)</Button>
          <Button onClick={() => exp('pdf')}>PDF-Bericht</Button>
          {(Object.keys(TABLE_LABEL) as TableId[]).map((k) => <Button key={k} variant="ghost" onClick={() => exp(k)}>CSV: {TABLE_LABEL[k]}</Button>)}
        </div>
        <p className="mt-3 text-xs text-faint">Exporte sind unverschlüsselt – nach Gebrauch sicher aufbewahren oder löschen.</p>
      </Card>

      <Card title="Alle Daten löschen">
        <p className="mb-3 text-[13px] text-muted">Löscht Datentresor und alle Wiederherstellungspunkte auf diesem Gerät unwiderruflich. Exportierte Sicherungen bleiben unberührt.</p>
        <div className="flex flex-wrap items-end gap-2">
          <Field label='Zur Bestätigung „LÖSCHEN“ eingeben' className="w-64"><TextInput value={wipe} onChange={setWipe} /></Field>
          <Button variant="danger" disabled={wipe !== 'LÖSCHEN'} onClick={async () => { await wipeAll(); useStore.setState({ db: null, status: 'new' }); window.location.hash = '' }}>Endgültig löschen</Button>
        </div>
      </Card>

      <Sheet open={!!restore} onClose={() => setRestore(null)} title="Sicherung wiederherstellen" footer={<><Button variant="ghost" onClick={() => setRestore(null)}>Abbrechen</Button><Button variant="primary" disabled={!!restore?.encrypted && !rpw} onClick={doRestore}>Wiederherstellen</Button></>}>
        {restore && (
          <div className="space-y-3.5">
            <div className="text-sm text-muted">Sicherung vom {fmtDateTime(restore.createdAt)} · {restore.encrypted ? 'verschlüsselt' : 'unverschlüsselt'}</div>
            {restore.encrypted && <Field label="Passwort der Sicherung" error={rerr}><TextInput type="password" value={rpw} onChange={setRpw} autoFocus /></Field>}
            {!restore.encrypted && rerr && <Note tone="neg">{rerr}</Note>}
            <Note tone="warn">Alle aktuellen Daten werden ersetzt.</Note>
          </div>
        )}
      </Sheet>
      {confirm.ui}
    </div>
  )
}

function Bank() {
  const db = useDB()
  return (
    <div className="space-y-5 md:space-y-6">
      <Card title="Status der Bankanbindung">
        {db.accounts.filter((a) => !a.archived).map((a) => (
          <Row key={a.id} label={`${a.institution} · ${a.name}`} sub={a.lastSyncError ? <span className="text-neg">{a.lastSyncError}</span> : a.lastSyncAt ? `Letzte Aktualisierung ${fmtDateTime(a.lastSyncAt)}` : 'Noch nicht aktualisiert'}>
            <Badge tone={a.dataSource === 'csv' ? 'gold' : 'muted'}>{a.dataSource === 'csv' ? 'CSV-Import' : 'Manuell'}</Badge>
          </Row>
        ))}
        <p className="mt-3 text-xs text-faint">Keine Live-Verbindung aktiv. Es werden keine Bankzugangsdaten gespeichert.</p>
      </Card>
      <Card title="Warum keine automatische Bankverbindung?">
        <div className="space-y-3 text-[13.5px] leading-relaxed text-ink-2">
          <p>Automatische Kontoabrufe in der EU laufen über PSD2-Kontoinformationsdienste (AIS). Ich habe die gängigen Anbieter geprüft:</p>
          <ul className="space-y-2 text-muted">
            <li><span className="text-ink-2">GoCardless Bank Account Data (ehem. Nordigen):</span> war die einzige kostenlose Option für Privatpersonen; neue Registrierungen sind laut Anbieter nicht mehr möglich.</li>
            <li><span className="text-ink-2">finAPI:</span> lizenzierter Kontoinformationsdienst, richtet sich an Unternehmen; Produktivzugang erfordert Vertrag und ein eigenes Backend (Client-Secret darf nicht ins Frontend).</li>
            <li><span className="text-ink-2">Tink (Visa), Enable Banking, Salt Edge u. a.:</span> ebenfalls B2B mit Vertrag, Onboarding und serverseitiger Integration.</li>
            <li><span className="text-ink-2">Trade Republic und Deka:</span> keine offizielle Schnittstelle für Depotdaten. Nur inoffizielle Reverse-Engineering-Lösungen – die sind ausgeschlossen (kein Scraping, keine Weitergabe von Zugangsdaten).</li>
          </ul>
          <p>WEALTH ist eine reine Browser-App ohne Server – genau das macht sie privat: Deine Daten gehen an niemanden. Eine PSD2-Anbindung würde einen Server mit API-Schlüsseln sowie einen Vertrag mit einem Anbieter voraussetzen, der deine Kontodaten verarbeitet.</p>
          <p className="text-gold-soft">Daher die ehrliche Lösung: offizielle CSV-Exporte (Sparkasse Online-Banking, Trade Republic „Transaktionsexport“) plus manuelle Pflege. Duplikate werden erkannt, Umbuchungen zwischen deinen Konten zugeordnet, Kategorien vorgeschlagen.</p>
        </div>
      </Card>
      <Card title="So exportierst du die Dateien">
        <Row label="Sparkasse Girokonto" sub="Online-Banking (Browser) → Umsätze → Zeitraum wählen → Export „CSV-CAMT-Format“">Wöchentlich</Row>
        <Row label="Trade Republic Cash & Depot" sub="App → Profil → Kontoauszüge/Dokumente → „Transaktionsexport“ (CSV). Depotwert zusätzlich unter Investments aktualisieren.">Wöchentlich</Row>
        <Row label="Deka-Depot" sub="Depotwert im Deka-Online-Banking ablesen und unter Investments eintragen; Umsatzliste optional als CSV importieren.">Monatlich</Row>
      </Card>
    </div>
  )
}

function Assumptions() {
  const db = useDB()
  const s = db.settings
  const [year, setYear] = useState<number | null>(Number(new Date().getFullYear()) + 1)
  return (
    <Grid cols="lg:grid-cols-2">
      <Card title="Allgemein">
        <div className="grid grid-cols-2 gap-3.5">
          <Field label="Name" className="col-span-2"><TextInput value={s.displayName ?? ''} onChange={(v) => update((d) => void (d.settings.displayName = v || undefined))} /></Field>
          <Field label="Standard-Rendite p. a." hint="Ziele, Dashboard-Prognose"><PercentInput value={s.defaultReturn} onChange={(v) => update((d) => void (d.settings.defaultReturn = v))} min={-10} max={20} /></Field>
          <Field label="Inflation p. a."><PercentInput value={s.inflation} onChange={(v) => update((d) => void (d.settings.inflation = v))} min={0} max={20} /></Field>
          <Field label="Kapitalertragsteuer" hint="25 % + Soli = 26,375 %; mit Kirchensteuer höher"><PercentInput value={s.capitalGainsTax} onChange={(v) => update((d) => void (d.settings.capitalGainsTax = v))} min={0} max={50} /></Field>
          <Field label="Sparer-Pauschbetrag"><MoneyInput value={s.sparerPauschbetrag} onChange={(v) => update((d) => void (d.settings.sparerPauschbetrag = v ?? 0))} /></Field>
        </div>
      </Card>
      <Card title="Basiszins (Vorabpauschale)">
        {Object.entries(s.basiszins).sort().map(([y, v]) => (
          <div key={y} className="grid grid-cols-[80px_1fr_auto] items-center gap-2 border-b border-line py-2 last:border-0">
            <span className="text-sm text-ink-2">{y}</span>
            <PercentInput value={v} onChange={(x) => update((d) => void (d.settings.basiszins[y] = x))} min={-5} max={10} />
            <Button size="sm" variant="ghost" onClick={() => update((d) => void delete d.settings.basiszins[y])}>×</Button>
          </div>
        ))}
        <div className="mt-3 flex items-end gap-2">
          <Field label="Jahr hinzufügen" className="w-32"><NumberInput value={year} onChange={setYear} min={2018} max={2100} /></Field>
          <Button size="sm" disabled={!year || String(year) in s.basiszins} onClick={() => update((d) => void (d.settings.basiszins[String(year)] = 0))}>Hinzufügen</Button>
        </div>
        <p className="mt-3 text-xs text-faint">Veröffentlicht vom BMF jeweils Anfang Januar. Aktuell {fmtPct(s.basiszins['2026'] ?? 0)} für 2026.</p>
      </Card>
      <Card title="Über WEALTH" className="lg:col-span-2">
        <div className="text-[13px] leading-relaxed text-muted">
          <p>Version 1.0 · Daten angelegt am {fmtDate(db.createdAt.slice(0, 10))} · zuletzt geändert {fmtDateTime(db.updatedAt)}</p>
          <p className="mt-2">Auf dem iPhone/iPad: in Safari öffnen → Teilen → „Zum Home-Bildschirm“. Danach startet WEALTH wie eine App und funktioniert offline.</p>
          <p className="mt-2">Alle Prognosen sind Modellrechnungen mit vereinfachten Annahmen. Keine Anlage- oder Steuerberatung.</p>
        </div>
      </Card>
    </Grid>
  )
}

export default function Settings() {
  const [tab, setTab] = useSubTab<Tab>(TABS, 'sicherheit')
  return (
    <Page title="Einstellungen">
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'sicherheit', label: 'Sicherheit' }, { value: 'daten', label: 'Sicherung & Export' }, { value: 'bank', label: 'Bankanbindung' }, { value: 'annahmen', label: 'Annahmen' }]} />
      {tab === 'sicherheit' && <Security />}
      {tab === 'daten' && <Data />}
      {tab === 'bank' && <Bank />}
      {tab === 'annahmen' && <Assumptions />}
    </Page>
  )
}
