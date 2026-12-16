import { useMemo, useState, type ReactNode } from 'react'
import { LANGUAGES, LANGUAGE_ORDER, SUPPORTED_NATIVE, getPack, hasCourse } from '../content'
import { defaultProfile } from '../db/schema'
import { useStore } from '../db/store'
import { LEVEL_TEXT, levelsAbove, makePlan } from '../domain/plan'
import { CEFR_LEVELS, type CEFR, type LangCode, type Profile } from '../domain/types'
import { formatDay } from '../lib/dates'
import { Flame } from '../ui/Companion'
import { IconArrowLeft, IconArrowRight, IconCheck } from '../ui/icons'
import { Button, Field, Input, Notice, Segmented, Select, Toggle, cx } from '../ui/kit'
import { Wordmark } from '../ui/Shell'
import { navigate } from '../ui/router'
import { requestNotificationPermission } from '../lib/reminders'

const GOALS = ['Alltag & Reisen', 'Beruf', 'Studium', 'Familie & Freunde', 'Kultur & Medien', 'Umzug ins Ausland']

function Choice({ active, onClick, title, sub, disabled, right }: { active: boolean; onClick: () => void; title: ReactNode; sub?: ReactNode; disabled?: boolean; right?: ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cx(
        'flex w-full items-center gap-4 rounded-[14px] border px-4 py-3.5 text-left transition duration-200',
        active ? 'border-primary bg-sage-soft/60 shadow-sm' : 'border-line bg-surface hover:border-line-strong',
        disabled && 'cursor-not-allowed opacity-45',
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-medium text-ink">{title}</span>
        {sub && <span className="mt-0.5 block text-[13px] text-muted">{sub}</span>}
      </span>
      {right}
      <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border transition', active ? 'border-primary bg-primary text-on-primary' : 'border-line-strong')}>
        {active && <IconCheck size={14} strokeWidth={2.2} />}
      </span>
    </button>
  )
}

export function Onboarding({ editing }: { editing?: boolean }) {
  const existing = useStore((s) => s.profile)
  const complete = useStore((s) => s.completeOnboarding)
  const [p, setP] = useState<Profile>(() => (editing ? existing : { ...defaultProfile(), ...existing }))
  const [step, setStep] = useState(editing ? 1 : 0)
  const set = (patch: Partial<Profile>) => setP((x) => ({ ...x, ...patch }))
  const plan = useMemo(() => makePlan(p), [p])
  const STEPS = 7

  const canNext = step === 1 ? p.targetLang !== p.nativeLang : true

  const finish = () => {
    complete(p)
    if (p.reminderEnabled) requestNotificationPermission()
    navigate('home', { replace: true })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <div className="safe-top mx-auto flex w-full max-w-[560px] flex-1 flex-col px-6 pb-8 pt-8">
        <div className="flex items-center justify-between">
          <Wordmark />
          {step > 0 && <span className="tabular text-[13px] text-muted">{step} / {STEPS - 1}</span>}
        </div>
        {step > 0 && (
          <div className="mt-5 flex gap-1.5" aria-hidden="true">
            {Array.from({ length: STEPS - 1 }, (_, i) => (
              <div key={i} className={cx('h-1 flex-1 rounded-full transition-colors duration-500', i < step ? 'bg-primary' : 'bg-surface-3')} />
            ))}
          </div>
        )}

        <div key={step} className="anim-rise mt-10 flex-1">
          {step === 0 && (
            <div className="flex flex-col items-start">
              <Flame size={64} mood="happy" />
              <h1 className="mt-8 font-display text-[40px] font-medium leading-[1.08] tracking-[-0.02em] text-ink">
                Nicht möglichst viel lernen.
                <span className="block text-muted">Sondern jeden Tag ein bisschen mehr beherrschen.</span>
              </h1>
              <p className="mt-6 max-w-md text-[16px] leading-relaxed text-ink-2">
                LINGUA begleitet dich mit einem persönlichen Lernplan: täglich neue Wörter, kluge Wiederholungen und Schritt für Schritt
                vom Wort zum Satz zum eigenen Sprechen.
              </p>
              <div className="mt-10 w-full">
                <Field label="Wie dürfen wir dich nennen?" hint="Optional – nur für die Begrüßung." htmlFor="name">
                  <Input id="name" value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="Dein Vorname" autoComplete="given-name" />
                </Field>
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <h2 className="font-display text-[28px] font-medium leading-tight">Welche Sprache möchtest du lernen?</h2>
              <div className="mt-6 space-y-2.5">
                {LANGUAGE_ORDER.filter((l) => l !== p.nativeLang).map((l) => (
                  <Choice
                    key={l}
                    active={p.targetLang === l}
                    onClick={() => set({ targetLang: l })}
                    title={
                      <span className="flex items-baseline gap-2">
                        {LANGUAGES[l].name} <span className="font-display text-[14px] italic text-muted">{LANGUAGES[l].native}</span>
                      </span>
                    }
                    sub={hasCourse(l) ? 'Vollständiger Kurs mit Vokabeln, Sätzen, Grammatik und Dialogen' : 'Kursinhalte in Vorbereitung – du kannst mit eigenen Vokabeln lernen'}
                  />
                ))}
              </div>
              <div className="mt-8">
                <Field label="Deine Muttersprache" hint="Die Kursinhalte sind derzeit für deutschsprachige Lernende geschrieben.">
                  <Select value={p.nativeLang} onChange={(e) => set({ nativeLang: e.target.value as LangCode })}>
                    {LANGUAGE_ORDER.map((l) => (
                      <option key={l} value={l} disabled={!SUPPORTED_NATIVE.includes(l)}>
                        {LANGUAGES[l].name}
                        {!SUPPORTED_NATIVE.includes(l) ? ' (in Vorbereitung)' : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2 className="font-display text-[28px] font-medium leading-tight">Wo stehst du heute?</h2>
              <p className="mt-2 text-[15px] text-muted">Eine grobe Einschätzung reicht. Bekannte Wörter kannst du beim Lernen mit „Kenne ich schon“ überspringen.</p>
              <div className="mt-6 space-y-2.5">
                {CEFR_LEVELS.map((l) => (
                  <Choice
                    key={l}
                    active={p.level === l}
                    onClick={() => set({ level: l, targetLevel: levelsAbove(l).includes(p.targetLevel) ? p.targetLevel : (levelsAbove(l)[0] ?? 'C2') })}
                    title={<span className="flex items-center gap-3"><span className="tabular w-7 font-display text-[17px] text-primary">{l}</span>{LEVEL_TEXT[l]}</span>}
                  />
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="font-display text-[28px] font-medium leading-tight">Dein täglicher Rhythmus</h2>
              <p className="mt-2 text-[15px] text-muted">Lieber wenig und regelmäßig als viel und selten.</p>
              <div className="mt-8 space-y-8">
                <div>
                  <div className="mb-3 flex items-baseline justify-between">
                    <span className="text-[14px] font-medium text-ink-2">Neue Vokabeln pro Tag</span>
                    <span className="tabular font-display text-[28px] text-ink">{p.dailyNew}</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={40}
                    value={p.dailyNew}
                    onChange={(e) => set({ dailyNew: Number(e.target.value), monthlyWords: Number(e.target.value) * 20 })}
                    className="w-full accent-[var(--primary)]"
                    aria-label="Neue Vokabeln pro Tag"
                  />
                  <div className="mt-1 flex justify-between text-[12px] text-faint">
                    <span>3 · entspannt</span>
                    <span>15 · ambitioniert</span>
                    <span>40 · intensiv</span>
                  </div>
                </div>
                <div>
                  <div className="mb-3 text-[14px] font-medium text-ink-2">Geplante Lernzeit</div>
                  <Segmented
                    value={p.dailyMinutes}
                    onChange={(v) => set({ dailyMinutes: v })}
                    options={[5, 10, 15, 20, 30, 45].map((m) => ({ value: m, label: `${m} Min.` }))}
                    className="flex-wrap"
                    size="sm"
                  />
                </div>
                <div>
                  <div className="mb-3 text-[14px] font-medium text-ink-2">Lerntage pro Woche</div>
                  <Segmented value={p.weeklyDays} onChange={(v) => set({ weeklyDays: v })} options={[3, 4, 5, 6, 7].map((d) => ({ value: d, label: `${d}` }))} size="sm" />
                </div>
                {plan.suggestion && <Notice tone="warn">{plan.suggestion}</Notice>}
              </div>
            </div>
          )}

          {step === 4 && (
            <div>
              <h2 className="font-display text-[28px] font-medium leading-tight">Wohin möchtest du?</h2>
              <div className="mt-6">
                <div className="mb-3 text-[14px] font-medium text-ink-2">Zielniveau</div>
                <Segmented value={p.targetLevel} onChange={(v) => set({ targetLevel: v as CEFR })} options={levelsAbove(p.level).map((l) => ({ value: l, label: l }))} />
              </div>
              <div className="mt-8">
                <div className="mb-3 text-[14px] font-medium text-ink-2">Wofür lernst du?</div>
                <div className="flex flex-wrap gap-2">
                  {GOALS.map((g) => (
                    <button
                      key={g}
                      onClick={() => set({ goal: g })}
                      className={cx('h-10 rounded-full border px-4 text-[14px] transition', p.goal === g ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-8">
                <Field label="Geplantes Zieldatum" hint="Optional. LINGUA prüft, ob dein Rhythmus dazu passt.">
                  <Input type="date" value={p.targetDate ?? ''} onChange={(e) => set({ targetDate: e.target.value || undefined })} />
                </Field>
              </div>
            </div>
          )}

          {step === 5 && (
            <div>
              <h2 className="font-display text-[28px] font-medium leading-tight">Eine freundliche Erinnerung?</h2>
              <p className="mt-2 text-[15px] text-muted">Ein kurzer Hinweis zur gewählten Uhrzeit – nur, wenn du an dem Tag noch nicht gelernt hast.</p>
              <div className="mt-8 space-y-6 rounded-lg border border-line bg-surface p-5">
                <Toggle checked={p.reminderEnabled} onChange={(v) => set({ reminderEnabled: v })} label="Tägliche Erinnerung" />
                {p.reminderEnabled && (
                  <Field label="Uhrzeit">
                    <Input type="time" value={p.reminderTime} onChange={(e) => set({ reminderTime: e.target.value })} className="max-w-40" />
                  </Field>
                )}
              </div>
              <div className="mt-5">
                <Notice>
                  Browser erlauben Benachrichtigungen nur, solange LINGUA geöffnet oder im Hintergrund aktiv ist – ohne eigenen Server ist kein echter Push
                  möglich. In den Einstellungen kannst du die Erinnerung zusätzlich als wiederkehrenden Kalendertermin speichern; der funktioniert immer.
                </Notice>
              </div>
            </div>
          )}

          {step === 6 && (
            <div>
              <h2 className="font-display text-[28px] font-medium leading-tight">Dein persönlicher Lernplan</h2>
              <div className="mt-6 overflow-hidden rounded-lg border border-line bg-surface">
                <PlanRow label="Sprache" value={`${LANGUAGES[p.targetLang].name} · von ${p.level} nach ${p.targetLevel}`} />
                <PlanRow label="Jeden Lerntag" value={`${p.dailyNew} neue Wörter + Wiederholungen`} />
                <PlanRow label="Zeitbedarf" value={`ca. ${plan.minutesPerDay} Minuten (geplant: ${p.dailyMinutes})`} />
                <PlanRow label="Wortschatz bis " value={`${plan.toLearn.toLocaleString('de-DE')} Wörter`} labelSuffix={p.targetLevel} />
                <PlanRow label="Voraussichtlich erreicht" value={formatDay(plan.eta)} />
                {p.targetDate && <PlanRow label="Dein Zieldatum" value={`${formatDay(p.targetDate)} · ${plan.feasible ? 'passt zu deinem Plan' : 'ambitioniert'}`} />}
              </div>
              {plan.suggestion && <div className="mt-4"><Notice tone="warn">{plan.suggestion}</Notice></div>}
              {hasCourse(p.targetLang) && (
                <div className="mt-4">
                  <Notice>
                    Ehrlicher Hinweis: Der eingebaute Kurs umfasst derzeit {getPack(p.targetLang).items.length} sorgfältig geprüfte Einträge (Wörter, Wortgruppen, Redewendungen, Sätze). Darüber hinaus wächst dein Wortschatz mit eigenen Vokabeln, die genauso wiederholt werden.
                  </Notice>
                </div>
              )}
              <div className="mt-6 space-y-3">
                {[
                  ['1', 'Vokabeln', 'Du beginnst mit den wichtigsten Wörtern des Alltags.'],
                  ['2', 'Wortgruppen', 'Sobald dein Wortschatz trägt und sitzt, verbinden sich Wörter.'],
                  ['3', 'Sätze & Redewendungen', 'Echte Situationen: Restaurant, Reisen, Beruf, Telefon …'],
                  ['4', 'Aktive Anwendung', 'Übersetzen, antworten, Dialoge führen, frei schreiben.'],
                ].map(([n, t, d]) => (
                  <div key={n} className="flex gap-4">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 font-display text-[13px] text-ink-2">{n}</span>
                    <div>
                      <div className="text-[15px] font-medium text-ink">{t}</div>
                      <div className="text-[13.5px] text-muted">{d}</div>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-6 text-[12.5px] leading-relaxed text-faint">
                Die Wortschatzgrößen je Niveau sind grobe Orientierungswerte; sie schwanken je nach Studie und Sprache. Die Prognose passt sich deinem
                tatsächlichen Tempo an.
              </p>
            </div>
          )}
        </div>

        <div className="mt-10 flex items-center gap-3">
          {step > (editing ? 1 : 0) && (
            <Button variant="ghost" onClick={() => setStep(step - 1)} aria-label="Zurück">
              <IconArrowLeft size={18} /> Zurück
            </Button>
          )}
          <div className="flex-1" />
          {step < STEPS - 1 ? (
            <Button size="lg" onClick={() => setStep(step + 1)} disabled={!canNext}>
              {step === 0 ? 'Einrichten' : 'Weiter'} <IconArrowRight size={18} />
            </Button>
          ) : (
            <Button size="lg" onClick={finish}>
              {editing ? 'Plan speichern' : 'Los geht’s'} <IconArrowRight size={18} />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

function PlanRow({ label, value, labelSuffix }: { label: string; value: string; labelSuffix?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-3.5 last:border-0">
      <span className="text-[14px] text-muted">
        {label}
        {labelSuffix}
      </span>
      <span className="text-right text-[14.5px] font-medium text-ink">{value}</span>
    </div>
  )
}
