import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LANGUAGES, LANGUAGE_ORDER, hasCourse } from '../content'
import { exportData, flushNow, useStore } from '../db/store'
import { parseImport, toExport } from '../db/schema'
import { CEFR_LEVELS, type CEFR, type LangCode, type AppData } from '../domain/types'
import { levelsAbove } from '../domain/plan'
import { speak, useSpeechAvailable } from '../audio/speech'
import { download, notificationsSupported, reminderICS, requestNotificationPermission } from '../lib/reminders'
import { dayKey } from '../lib/dates'
import { IconCalendar, IconDownload, IconInfo, IconMoon, IconSpeaker, IconSun, IconUpload } from '../ui/icons'
import { Button, Card, Confirm, Field, Input, Notice, PageHeader, Segmented, Select, Toggle, toast } from '../ui/kit'
import { navigate } from '../ui/router'

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <div>
        <h2 className="font-display text-[19px] font-medium text-ink">{title}</h2>
        {sub && <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{sub}</p>}
      </div>
      <Card className="space-y-5 p-5 sm:p-6">{children}</Card>
    </section>
  )
}

export function Settings() {
  const profile = useStore((s) => s.profile)
  const prefs = useStore((s) => s.prefs)
  const courses = useStore((s) => s.courses)
  const updateProfile = useStore((s) => s.updateProfile)
  const updatePrefs = useStore((s) => s.updatePrefs)
  const replaceAll = useStore((s) => s.replaceAll)
  const resetAll = useStore((s) => s.resetAll)
  const resetCourse = useStore((s) => s.resetCourse)
  const tts = useSpeechAvailable(profile.targetLang)
  const [perm, setPerm] = useState<string>(notificationsSupported ? Notification.permission : 'unsupported')
  const [importing, setImporting] = useState<AppData | null>(null)
  const [confirm, setConfirm] = useState<'course' | 'all' | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  const onImport = async (f: File) => {
    try {
      const data = parseImport(await f.text())
      setImporting(data)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Import fehlgeschlagen')
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  const doExport = () => {
    const json = JSON.stringify(toExport(exportData()), null, 1)
    download(`lingua-sicherung-${dayKey()}.json`, json, 'application/json')
    toast('Sicherung heruntergeladen')
  }

  return (
    <div className="space-y-10">
      <PageHeader title="Einstellungen" sub="Alles ist jederzeit änderbar. Dein Lernstand bleibt dabei erhalten." />

      <Section title="Sprache & Lernplan" sub="Jede Sprache hat ihren eigenen Lernstand. Beim Wechsel bleibt der bisherige vollständig erhalten.">
        <Field label="Name">
          <Input value={profile.name} onChange={(e) => updateProfile({ name: e.target.value })} placeholder="Dein Vorname" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Zielsprache" hint={hasCourse(profile.targetLang) ? undefined : 'Noch ohne Kursinhalte – eigene Vokabeln möglich.'}>
            <Select value={profile.targetLang} onChange={(e) => updateProfile({ targetLang: e.target.value as LangCode })}>
              {LANGUAGE_ORDER.filter((l) => l !== profile.nativeLang).map((l) => (
                <option key={l} value={l}>
                  {LANGUAGES[l].name}
                  {courses[l] && l !== profile.targetLang ? ' · Lernstand vorhanden' : ''}
                  {!hasCourse(l) ? ' (eigene Vokabeln)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Muttersprache" hint="Kursinhalte sind derzeit auf Deutsch.">
            <Select value={profile.nativeLang} disabled>
              <option value="de">Deutsch</option>
            </Select>
          </Field>
          <Field label="Aktuelles Niveau">
            <Select
              value={profile.level}
              onChange={(e) => {
                const l = e.target.value as CEFR
                updateProfile({ level: l, targetLevel: levelsAbove(l).includes(profile.targetLevel) ? profile.targetLevel : (levelsAbove(l)[0] ?? 'C2') })
              }}
            >
              {CEFR_LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </Field>
          <Field label="Zielniveau">
            <Select value={profile.targetLevel} onChange={(e) => updateProfile({ targetLevel: e.target.value as CEFR })}>
              {levelsAbove(profile.level).map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </Field>
          <Field label="Neue Vokabeln pro Tag">
            <Input type="number" min={1} max={100} value={profile.dailyNew} onChange={(e) => updateProfile({ dailyNew: clamp(Number(e.target.value), 1, 100) })} />
          </Field>
          <Field label="Lernzeit pro Tag (Minuten)">
            <Input type="number" min={3} max={180} value={profile.dailyMinutes} onChange={(e) => updateProfile({ dailyMinutes: clamp(Number(e.target.value), 3, 180) })} />
          </Field>
          <Field label="Wochenziel (Lerntage)">
            <Select value={profile.weeklyDays} onChange={(e) => updateProfile({ weeklyDays: Number(e.target.value) })}>
              {[2, 3, 4, 5, 6, 7].map((d) => (
                <option key={d} value={d}>
                  {d} Tage
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Monatsziel (neue Einträge)">
            <Input type="number" min={10} max={3000} value={profile.monthlyWords} onChange={(e) => updateProfile({ monthlyWords: clamp(Number(e.target.value), 10, 3000) })} />
          </Field>
          <Field label="Lernziel">
            <Input value={profile.goal} onChange={(e) => updateProfile({ goal: e.target.value })} />
          </Field>
          <Field label="Zieldatum">
            <Input type="date" value={profile.targetDate ?? ''} onChange={(e) => updateProfile({ targetDate: e.target.value || undefined })} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => navigate('setup')}>
            Lernplan mit Assistent neu einrichten
          </Button>
        </div>
      </Section>

      <Section title="Darstellung">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-[15px] text-ink">Erscheinungsbild</span>
          <Segmented
            value={prefs.theme}
            onChange={(t) => updatePrefs({ theme: t })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: <span className="inline-flex items-center gap-1.5"><IconSun size={15} /> Hell</span> },
              { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><IconMoon size={15} /> Dunkel</span> },
            ]}
          />
        </div>
        <Toggle checked={prefs.companion} onChange={(v) => updatePrefs({ companion: v })} label="Begleiter „Lume“" description="Eine kleine Flamme, die deinen Fortschritt kommentiert – sparsam und nie aufdringlich." />
      </Section>

      <Section title="Lernen & Audio" sub="Die Sprachausgabe nutzt die Stimmen deines Geräts und funktioniert offline.">
        {!tts && (
          <Notice icon={<IconInfo size={18} />}>
            Für {LANGUAGES[profile.targetLang].name} ist auf diesem Gerät keine Stimme installiert. Hör- und Diktatübungen werden ausgeblendet. Unter iOS:
            Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen.
          </Notice>
        )}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[15px] text-ink">Sprechtempo</span>
            <span className="tabular text-[13px] text-muted">{Math.round(prefs.speechRate * 100)} %</span>
          </div>
          <div className="flex items-center gap-4">
            <input type="range" min={0.5} max={1.2} step={0.05} value={prefs.speechRate} onChange={(e) => updatePrefs({ speechRate: Number(e.target.value) })} className="flex-1 accent-[var(--primary)]" aria-label="Sprechtempo" />
            <Button variant="secondary" size="sm" disabled={!tts} onClick={() => speak(profile.targetLang === 'it' ? 'Buongiorno! Come stai?' : LANGUAGES[profile.targetLang].native, profile.targetLang, prefs.speechRate)}>
              <IconSpeaker size={16} /> Test
            </Button>
          </div>
        </div>
        <Toggle checked={prefs.autoplayAudio} onChange={(v) => updatePrefs({ autoplayAudio: v })} label="Neue Wörter automatisch vorlesen" />
        <Toggle
          checked={prefs.lenientAccents}
          onChange={(v) => updatePrefs({ lenientAccents: v })}
          label="Fehlende Akzente als richtig werten"
          description="Die korrekte Schreibweise wird trotzdem angezeigt. Ausgeschaltet zählen Akzentfehler als Fehler."
        />
      </Section>

      <Section title="Erinnerungen" sub="Freundlich, einmal am Tag – und nur, wenn noch etwas offen ist.">
        <Toggle
          checked={profile.reminderEnabled}
          onChange={async (v) => {
            updateProfile({ reminderEnabled: v })
            if (v) setPerm(await requestNotificationPermission())
          }}
          label="Tägliche Erinnerung"
        />
        <Field label="Uhrzeit">
          <Input type="time" value={profile.reminderTime} onChange={(e) => updateProfile({ reminderTime: e.target.value })} className="max-w-40" />
        </Field>
        <div className="text-[13.5px] text-muted">
          Benachrichtigungen:{' '}
          <span className="text-ink">
            {perm === 'granted' ? 'erlaubt' : perm === 'denied' ? 'vom Browser blockiert' : perm === 'unsupported' ? 'auf diesem Gerät nicht verfügbar' : 'noch nicht erlaubt'}
          </span>
          {perm === 'default' && (
            <Button size="sm" variant="ghost" className="ml-2" onClick={async () => setPerm(await requestNotificationPermission())}>
              Erlauben
            </Button>
          )}
        </div>
        <Notice icon={<IconInfo size={18} />}>
          Ehrlich gesagt: Eine Web-App kann ohne Server keine Push-Nachricht senden, wenn sie geschlossen ist. Die Benachrichtigung erscheint, solange LINGUA
          geöffnet oder im Hintergrund aktiv ist (auf dem iPhone/iPad nur als installierte Home-Bildschirm-App). Zuverlässig zu jeder Zeit funktioniert ein
          Kalendertermin:
        </Notice>
        <Button variant="secondary" onClick={() => download('lingua-lernzeit.ics', reminderICS(profile.reminderTime, profile.weeklyDays), 'text/calendar')}>
          <IconCalendar size={17} /> Als wiederkehrenden Kalendertermin speichern
        </Button>
      </Section>

      <Section title="Daten" sub="Alles bleibt auf diesem Gerät (IndexedDB). Es gibt keinen Server und kein Konto – sichere deine Daten regelmäßig.">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={doExport}>
            <IconDownload size={17} /> Sicherung exportieren
          </Button>
          <Button variant="secondary" onClick={() => file.current?.click()}>
            <IconUpload size={17} /> Sicherung importieren
          </Button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
        </div>
        <div className="text-[13.5px] text-muted">
          Dauerhafter Speicher:{' '}
          {persisted ? (
            <span className="text-ink">aktiv – der Browser löscht die Daten nicht automatisch</span>
          ) : (
            <>
              <span className="text-ink">nicht garantiert</span>
              {navigator.storage?.persist && (
                <Button size="sm" variant="ghost" className="ml-2" onClick={async () => setPersisted(await navigator.storage.persist())}>
                  Anfordern
                </Button>
              )}
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-3 border-t border-line pt-5">
          <Button variant="ghost" onClick={() => setConfirm('course')}>
            {LANGUAGES[profile.targetLang].name}-Lernstand zurücksetzen
          </Button>
          <Button variant="danger" onClick={() => setConfirm('all')}>
            Alle Daten löschen
          </Button>
        </div>
      </Section>

      <Section title="Über LINGUA">
        <div className="space-y-2 text-[14px] leading-relaxed text-ink-2">
          <p>Version 1.0 · Wiederholungen nach FSRS-4.5 · Daten lokal gespeichert · offline nutzbar als installierte App.</p>
          <p className="text-muted">Noch nicht integriert (bewusst nicht vorgetäuscht):</p>
          <ul className="list-disc space-y-1 pl-5 text-muted">
            <li>Spracherkennung zum Sprechen üben</li>
            <li>KI-Korrektur freier Texte – freie Texte werden mit Wortschatz-Feedback und Mustertext selbst bewertet</li>
            <li>Benutzerkonten und Synchronisation zwischen Geräten (bis dahin: Export/Import)</li>
            <li>Kursinhalte für Französisch, Spanisch, Englisch, Portugiesisch und Deutsch</li>
          </ul>
        </div>
        <Button variant="ghost" onClick={() => navigate('design')}>
          Designsystem ansehen
        </Button>
      </Section>

      <Confirm
        open={!!importing}
        onClose={() => setImporting(null)}
        title="Sicherung einspielen?"
        text="Deine aktuellen Daten auf diesem Gerät werden vollständig durch die Sicherung ersetzt. Exportiere vorher, falls du sie behalten möchtest."
        confirm="Ersetzen"
        danger
        onConfirm={async () => {
          if (importing) {
            replaceAll(importing)
            await flushNow()
            toast('Sicherung eingespielt')
          }
        }}
      />
      <Confirm
        open={confirm === 'course'}
        onClose={() => setConfirm(null)}
        title="Lernstand zurücksetzen?"
        text={`Fortschritt, Statistiken, Listen und eigene Vokabeln für ${LANGUAGES[profile.targetLang].name} werden gelöscht.`}
        confirm="Zurücksetzen"
        danger
        onConfirm={() => {
          resetCourse()
          toast('Lernstand zurückgesetzt')
        }}
      />
      <Confirm
        open={confirm === 'all'}
        onClose={() => setConfirm(null)}
        title="Alle Daten löschen?"
        text="Alle Sprachen, Einstellungen und Statistiken werden unwiderruflich von diesem Gerät gelöscht."
        confirm="Alles löschen"
        danger
        onConfirm={async () => {
          resetAll()
          await flushNow()
          navigate('home', { replace: true })
        }}
      />
    </div>
  )
}

const clamp = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo)
