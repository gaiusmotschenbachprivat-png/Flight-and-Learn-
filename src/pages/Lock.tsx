// Unlock, first-time setup (passphrase + starting balances) and restore from a backup file.
import { useRef, useState } from 'react'
import { initialDB } from '../db/defaults'
import { parseBackupFile, readBackup, wipeAll, type BackupFile } from '../db/persistence'
import { useStore } from '../db/store'
import { passphraseScore } from '../lib/crypto'
import { today } from '../lib/dates'
import { fmtDateTime } from '../lib/format'
import { Logo } from '../ui/icons'
import { Button, Field, MoneyInput, Note, NumberInput, Progress, TextInput, cx } from '../ui/kit'

async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist()
  } catch {
    /* not supported */
  }
}

function Frame({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="pt-safe flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <div className={cx('fade-in w-full', wide ? 'max-w-xl' : 'max-w-sm')}>
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo size={52} />
          <div className="mt-4 text-[17px] font-semibold tracking-[0.3em] text-ink">WEALTH</div>
          <div className="mt-1 text-[13px] text-muted">Privates Vermögens-Cockpit</div>
        </div>
        {children}
      </div>
    </div>
  )
}

function PassStrength({ value }: { value: string }) {
  const s = passphraseScore(value)
  const label = ['sehr schwach', 'schwach', 'mittel', 'gut', 'stark'][s]
  return (
    <div className="mt-2 flex items-center gap-3">
      <Progress value={(s + (value.length ? 0.5 : 0)) / 4.5} tone={s >= 3 ? 'pos' : s >= 2 ? 'gold' : 'neg'} />
      <span className="w-20 shrink-0 text-right text-[11px] text-faint">{value ? label : ''}</span>
    </div>
  )
}

function Unlock() {
  const unlock = useStore((s) => s.unlock)
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [forgot, setForgot] = useState(false)
  const [confirmWipe, setConfirmWipe] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pw) return
    setBusy(true)
    setErr(null)
    try {
      await unlock(pw)
      void requestPersistence()
    } catch (x) {
      setErr((x as Error).message)
      setBusy(false)
    }
  }
  return (
    <Frame>
      <form onSubmit={submit} className="rounded-2xl border border-line bg-surface p-5">
        <Field label="Passwort" error={err}>
          <TextInput type="password" autoComplete="current-password" autoFocus value={pw} onChange={setPw} placeholder="Dein WEALTH-Passwort" />
        </Field>
        <Button type="submit" variant="primary" className="mt-4 w-full" disabled={busy || !pw}>
          {busy ? 'Entschlüssele …' : 'Entsperren'}
        </Button>
        <div className="mt-3 text-center text-[11.5px] text-faint">Deine Daten werden lokal mit AES-256 verschlüsselt.</div>
      </form>
      <div className="mt-4 text-center">
        <button className="text-xs text-muted hover:text-ink" onClick={() => setForgot((v) => !v)}>
          Passwort vergessen?
        </button>
      </div>
      {forgot && (
        <div className="mt-3 space-y-3 rounded-2xl border border-line bg-surface p-4 text-[13px] leading-relaxed text-muted">
          <p>Das Passwort wird nirgends gespeichert und kann nicht wiederhergestellt werden – nur so sind deine Daten wirklich geschützt.</p>
          <p>Du kannst die lokalen Daten löschen und anschließend eine Sicherungsdatei wiederherstellen oder neu beginnen.</p>
          <Field label='Zum Löschen „LÖSCHEN“ eingeben'>
            <TextInput value={confirmWipe} onChange={setConfirmWipe} />
          </Field>
          <Button
            variant="danger"
            className="w-full"
            disabled={confirmWipe !== 'LÖSCHEN'}
            onClick={async () => {
              await wipeAll()
              await useStore.getState().init()
            }}
          >
            Lokale Daten endgültig löschen
          </Button>
        </div>
      )}
    </Frame>
  )
}

function Setup() {
  const create = useStore((s) => s.create)
  const [step, setStep] = useState<'welcome' | 'password' | 'balances' | 'restore'>('welcome')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [name, setName] = useState('')
  const [age, setAge] = useState<number | null>(21)
  const [b, setB] = useState({ giro: 550 as number | null, trCash: 1150 as number | null, trDepot: 0 as number | null, deka: 350 as number | null })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // restore
  const fileRef = useRef<HTMLInputElement>(null)
  const [backup, setBackup] = useState<BackupFile | null>(null)
  const [bpw, setBpw] = useState('')

  const pwOk = pw.length >= 10 && pw === pw2
  const finish = async () => {
    setBusy(true)
    setErr(null)
    try {
      const db = initialDB({ displayName: name, date: today(), giro: b.giro ?? 0, trCash: b.trCash ?? 0, trDepot: b.trDepot ?? 0, deka: b.deka ?? 0, currentAge: age ?? 21 })
      await create(pw, db)
      void requestPersistence()
      window.location.hash = '#/dashboard'
    } catch (x) {
      setErr((x as Error).message)
      setBusy(false)
    }
  }
  const restore = async () => {
    if (!backup) return
    setBusy(true)
    setErr(null)
    try {
      const db = await readBackup(backup, backup.encrypted ? bpw : null)
      await create(pw, db)
      void requestPersistence()
    } catch (x) {
      setErr((x as Error).message)
      setBusy(false)
    }
  }

  if (step === 'welcome')
    return (
      <Frame wide>
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h1 className="text-lg font-semibold">Willkommen</h1>
          <p className="text-sm leading-relaxed text-ink-2">WEALTH ist dein persönliches Finanz-Cockpit: Konten, Sparplan, Investments, Ziele und Prognosen an einem Ort.</p>
          <ul className="space-y-2 text-[13px] leading-relaxed text-muted">
            <li>• Alle Daten bleiben auf diesem Gerät und werden mit deinem Passwort verschlüsselt (AES-256-GCM, PBKDF2 mit 600.000 Iterationen).</li>
            <li>• Keine Bank-Passwörter, PINs oder TANs – Umsätze kommen per CSV-Export deiner Bank oder manuell.</li>
            <li>• Keine Übertragung an Dritte, kein Tracking. Für andere Geräte nutzt du die verschlüsselte Sicherungsdatei.</li>
          </ul>
          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            <Button variant="primary" className="flex-1" onClick={() => setStep('password')}>
              Neu einrichten
            </Button>
            <Button className="flex-1" onClick={() => setStep('restore')}>
              Sicherung wiederherstellen
            </Button>
          </div>
        </div>
      </Frame>
    )

  const passwordFields = (
    <>
      <Field label="Passwort (mind. 10 Zeichen)" hint="Am besten eine Passphrase aus mehreren Wörtern.">
        <TextInput type="password" autoComplete="new-password" value={pw} onChange={setPw} autoFocus />
      </Field>
      <PassStrength value={pw} />
      <Field label="Passwort wiederholen" error={pw2 && pw !== pw2 ? 'Die Passwörter stimmen nicht überein.' : null} className="mt-4">
        <TextInput type="password" autoComplete="new-password" value={pw2} onChange={setPw2} />
      </Field>
      <Note tone="warn" className="mt-4">
        Ohne dieses Passwort sind die Daten nicht wiederherstellbar. Bewahre es sicher auf (z. B. im Passwortmanager).
      </Note>
    </>
  )

  if (step === 'restore')
    return (
      <Frame wide>
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h1 className="text-lg font-semibold">Sicherung wiederherstellen</h1>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              try {
                setBackup(parseBackupFile(await f.text()))
                setErr(null)
              } catch (x) {
                setErr((x as Error).message)
              }
            }}
          />
          <Button onClick={() => fileRef.current?.click()}>{backup ? 'Andere Datei wählen' : 'Sicherungsdatei wählen (.json)'}</Button>
          {backup && (
            <div className="text-[13px] text-muted">
              Sicherung vom {fmtDateTime(backup.createdAt)} · {backup.encrypted ? 'verschlüsselt' : 'unverschlüsselt'}
            </div>
          )}
          {backup?.encrypted && (
            <Field label="Passwort der Sicherung">
              <TextInput type="password" value={bpw} onChange={setBpw} />
            </Field>
          )}
          {backup && (
            <div className="border-t border-line pt-4">
              <div className="mb-3 text-sm font-medium">Neues Passwort für dieses Gerät</div>
              {passwordFields}
            </div>
          )}
          {err && <Note tone="neg">{err}</Note>}
          <div className="flex gap-2 pt-1">
            <Button variant="ghost" onClick={() => setStep('welcome')}>
              Zurück
            </Button>
            <Button variant="primary" className="flex-1" disabled={!backup || !pwOk || busy || (backup.encrypted && !bpw)} onClick={restore}>
              {busy ? 'Stelle wieder her …' : 'Wiederherstellen'}
            </Button>
          </div>
        </div>
      </Frame>
    )

  if (step === 'password')
    return (
      <Frame wide>
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="mb-1 text-xs text-faint">Schritt 1 von 2</div>
          <h1 className="mb-4 text-lg font-semibold">Passwort festlegen</h1>
          {passwordFields}
          <div className="mt-5 flex gap-2">
            <Button variant="ghost" onClick={() => setStep('welcome')}>
              Zurück
            </Button>
            <Button variant="primary" className="flex-1" disabled={!pwOk} onClick={() => setStep('balances')}>
              Weiter
            </Button>
          </div>
        </div>
      </Frame>
    )

  return (
    <Frame wide>
      <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="mb-1 text-xs text-faint">Schritt 2 von 2</div>
        <h1 className="mb-1 text-lg font-semibold">Aktuelle Stände</h1>
        <p className="mb-5 text-[13px] leading-relaxed text-muted">Vorausgefüllt mit deinen Angaben – bitte mit den heutigen Kontoständen abgleichen. Alles lässt sich später ändern.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Sparkasse Girokonto">
            <MoneyInput value={b.giro} onChange={(v) => setB({ ...b, giro: v })} />
          </Field>
          <Field label="Trade Republic Cash">
            <MoneyInput value={b.trCash} onChange={(v) => setB({ ...b, trCash: v })} />
          </Field>
          <Field label="Trade Republic ETF-Depot (Wert)">
            <MoneyInput value={b.trDepot} onChange={(v) => setB({ ...b, trDepot: v })} />
          </Field>
          <Field label="Deka-Depot (Wert)">
            <MoneyInput value={b.deka} onChange={(v) => setB({ ...b, deka: v })} />
          </Field>
          <Field label="Name (optional)">
            <TextInput value={name} onChange={setName} placeholder="Für Begrüßung und Berichte" />
          </Field>
          <Field label="Alter" hint="Für die Berechnung der finanziellen Unabhängigkeit.">
            <NumberInput value={age} onChange={setAge} suffix="J." min={14} max={99} />
          </Field>
        </div>
        <Note className="mt-5">
          Vorkonfiguriert: Einnahmen (BAföG, Kindergeld, Eltern), Fixkosten, Budgets, Sparplan-Phasen 0–3, Langfrist-Szenario, Ziele, Rücklagen und Kategorie-Regeln – genau wie in deiner Planung beschrieben.
        </Note>
        {err && <Note tone="neg" className="mt-3">{err}</Note>}
        <div className="mt-5 flex gap-2">
          <Button variant="ghost" onClick={() => setStep('password')}>
            Zurück
          </Button>
          <Button variant="primary" className="flex-1" disabled={busy} onClick={finish}>
            {busy ? 'Verschlüssele …' : 'WEALTH starten'}
          </Button>
        </div>
      </div>
    </Frame>
  )
}

export function LockScreen() {
  const status = useStore((s) => s.status)
  const error = useStore((s) => s.error)
  if (status === 'error')
    return (
      <Frame>
        <Note tone="neg">{error}</Note>
      </Frame>
    )
  return status === 'new' ? <Setup /> : <Unlock />
}
