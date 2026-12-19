import { LANGUAGES } from '../content'
import { useStore } from '../db/store'
import { companionNote } from '../domain/companion'
import { currentStage, levelProgress, monthNewWords, nextStage, weekActiveDays } from '../domain/course'
import { workToday } from '../domain/session'
import { formatDay } from '../lib/dates'
import { CompanionBubble } from '../ui/Companion'
import { useLearning } from '../ui/hooks'
import { IconArrowRight, IconChevronRight, IconLock } from '../ui/icons'
import { Button, Card, ProgressBar, ProgressRing, cx } from '../ui/kit'
import { navigate } from '../ui/router'

function greeting(d: Date) {
  const h = d.getHours()
  if (h < 5) return 'Gute Nacht'
  if (h < 11) return 'Guten Morgen'
  if (h < 18) return 'Guten Tag'
  return 'Guten Abend'
}

export function Home() {
  const { course, profile, snap, stages, now } = useLearning()
  const companionOn = useStore((s) => s.prefs.companion)
  const lang = LANGUAGES[course.lang]
  const work = workToday(snap)
  const goalValue = profile.dailyNew > 0 ? Math.min(1, snap.newToday / profile.dailyNew) : 1
  const allDone = work.total === 0
  // daily goal reached: offer one more batch of exactly the chosen size
  const extraBatch = snap.remainingNew === 0 && snap.newWordsAvailable > 0 ? Math.min(profile.dailyNew, snap.newWordsAvailable) : 0
  const note = companionNote(course, snap, profile.name, now)
  const stage = currentStage(stages)
  const next = nextStage(stages)
  const lp = levelProgress(profile, snap.byKind.word.learned)
  const week = weekActiveDays(course, snap.today)
  const month = monthNewWords(course, snap.today)

  return (
    <div className="stagger space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow mb-2">
            {lang.name} · Lerntag {snap.learningDay}
          </div>
          <h1 className="font-display text-[32px] font-medium leading-[1.12] tracking-[-0.015em] text-ink sm:text-[38px]">
            {greeting(now)}
            {profile.name ? `, ${profile.name}` : ''}.
          </h1>
        </div>
        <div className="text-[14px] text-muted">{formatDay(snap.today)}</div>
      </header>

      {/* hero: today's unit */}
      <Card className="overflow-hidden">
        <div className="grid gap-8 p-6 sm:grid-cols-[auto_1fr] sm:items-center sm:p-8">
          <ProgressRing value={allDone ? 1 : goalValue} size={148} stroke={8} label={`Tagesziel ${Math.round(goalValue * 100)} Prozent`}>
            <div>
              <div className="tabular font-display text-[34px] font-medium leading-none text-ink">
                {snap.newToday}
                <span className="text-[18px] text-faint">/{profile.dailyNew}</span>
              </div>
              <div className="mt-1.5 text-[12px] text-muted">neue Wörter</div>
            </div>
          </ProgressRing>
          <div className="min-w-0">
            <div className="eyebrow mb-2">Heute</div>
            <h2 className="font-display text-[24px] font-medium leading-snug text-ink">
              {allDone
                ? 'Alles erledigt für heute.'
                : work.fresh > 0 && work.reviews > 0
                  ? `${work.fresh} neue ${work.fresh === 1 ? 'Vokabel' : 'Vokabeln'} und ${work.reviews} ${work.reviews === 1 ? 'Wiederholung' : 'Wiederholungen'}`
                  : work.fresh > 0
                    ? `${work.fresh} neue ${work.fresh === 1 ? 'Vokabel wartet' : 'Vokabeln warten'}`
                    : `${work.reviews} ${work.reviews === 1 ? 'Wiederholung wartet' : 'Wiederholungen warten'}`}
            </h2>
            <p className="mt-1.5 text-[14.5px] text-muted">
              {allDone
                ? 'Möchtest du vorausarbeiten oder gezielt etwas trainieren?'
                : `Geschätzt ${minutes(Math.max(1, Math.round((work.fresh * 25 + work.reviews * 8) / 60)))} · dein Plan: ${minutes(profile.dailyMinutes)}`}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {allDone ? (
                <>
                  {extraBatch > 0 ? (
                    <Button size="lg" onClick={() => navigate('session/new')}>
                      {extraBatch} weitere neue Vokabeln <IconArrowRight size={18} />
                    </Button>
                  ) : (
                    <Button size="lg" onClick={() => navigate('session/ahead')}>
                      Vorausarbeiten <IconArrowRight size={18} />
                    </Button>
                  )}
                  <Button size="lg" variant="secondary" onClick={() => navigate('learn')}>
                    Lernbereich
                  </Button>
                </>
              ) : (
                <>
                  <Button size="lg" onClick={() => navigate('session/daily')} className="min-w-[220px]">
                    {snap.activeToday ? 'Weiterlernen' : 'Lerneinheit starten'} <IconArrowRight size={18} />
                  </Button>
                  {work.fresh === 0 && extraBatch > 0 && (
                    <Button size="lg" variant="secondary" onClick={() => navigate('session/new')}>
                      + {extraBatch} neue Vokabeln
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
        {companionOn && (
          <div className="border-t border-line bg-surface-2/40 px-6 py-4 sm:px-8">
            <CompanionBubble mood={note.mood} text={note.text} compact />
          </div>
        )}
      </Card>

      {/* key numbers */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat label="Heute fällig" value={snap.dueToday - snap.overdue} />
        <MiniStat label="Überfällig" value={snap.overdue} tone={snap.overdue > 0 ? 'sand' : undefined} />
        <MiniStat label="Lernserie" value={snap.streak} suffix={snap.streak === 1 ? 'Tag' : 'Tage'} hint={snap.activeToday ? 'heute geschafft' : snap.streak ? 'heute noch offen' : undefined} />
        <MiniStat label="Sicher beherrscht" value={snap.mastered} hint={`von ${snap.learned} gelernt`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        {/* level progress */}
        <Card className="p-6">
          <div className="flex items-baseline justify-between">
            <div className="eyebrow">Weg zu {profile.targetLevel}</div>
            <div className="tabular text-[13px] text-muted">{Math.round(lp.value * 100)} %</div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="tabular font-display text-[30px] font-medium text-ink">{snap.byKind.word.learned}</span>
            <span className="text-[14px] text-muted">Vokabeln gelernt</span>
          </div>
          <ProgressBar value={lp.value} className="mt-4" label="Fortschritt zum Zielniveau" />
          <div className="mt-2 flex justify-between text-[12px] text-faint">
            <span>{profile.level}</span>
            <span>{profile.targetLevel}</span>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-5">
            <Goal label="Wochenziel" value={week} target={profile.weeklyDays} unit="Lerntage" />
            <Goal label="Monatsziel" value={month} target={profile.monthlyWords} unit="neue Einträge" />
          </div>
        </Card>

        {/* stage */}
        <Card as="button" className="p-6" onClick={() => navigate('learn')}>
          <div className="flex items-center justify-between">
            <div className="eyebrow">Lernstufe {stage.stage} von 4</div>
            <IconChevronRight size={18} className="text-faint" />
          </div>
          <div className="mt-3 font-display text-[22px] font-medium text-ink">{stage.title}</div>
          <p className="mt-1 text-[14px] leading-relaxed text-muted">{stage.subtitle}</p>
          <div className="mt-5 flex gap-1.5">
            {stages.map((s) => (
              <div key={s.stage} className={cx('h-1.5 flex-1 rounded-full', s.unlocked ? 'bg-primary' : 'bg-surface-3')} />
            ))}
          </div>
          {next ? (
            <div className="mt-5 rounded-md bg-surface-2/70 p-4">
              <div className="flex items-center gap-2 text-[13.5px] font-medium text-ink-2">
                <IconLock size={16} className="text-muted" /> Nächste Stufe: {next.title}
              </div>
              <ProgressBar value={next.progress} tone="sand" className="mt-3" label="Fortschritt zur nächsten Stufe" />
              <div className="mt-2 text-[12.5px] text-muted">
                {next.requirements
                  .filter((r) => r.current < r.target)
                  .slice(0, 2)
                  .map((r) => `${r.label}: ${r.current}${r.percent ? ' %' : ''} / ${r.target}${r.percent ? ' %' : ''}`)
                  .join(' · ')}
              </div>
            </div>
          ) : (
            <div className="mt-5 text-[13.5px] text-muted">Alle Stufen sind freigeschaltet.</div>
          )}
        </Card>
      </div>
    </div>
  )
}

function MiniStat({ label, value, suffix, hint, tone }: { label: string; value: number; suffix?: string; hint?: string; tone?: 'sand' }) {
  return (
    <Card className="px-5 py-4">
      <div className="text-[13px] text-muted">{label}</div>
      <div className={cx('tabular mt-1.5 font-display text-[28px] font-medium leading-none', tone === 'sand' ? 'text-sand' : 'text-ink')}>
        {value}
        {suffix && <span className="ml-1.5 font-sans text-[13px] font-normal text-muted">{suffix}</span>}
      </div>
      {hint && <div className="mt-1.5 text-[12px] text-faint">{hint}</div>}
    </Card>
  )
}

function Goal({ label, value, target, unit }: { label: string; value: number; target: number; unit: string }) {
  return (
    <div>
      <div className="text-[13px] text-muted">{label}</div>
      <div className="tabular mt-1 text-[15px] text-ink">
        <span className="font-display text-[20px] font-medium">{value}</span>
        <span className="text-muted"> / {target}</span>
      </div>
      <div className="text-[12px] text-faint">{unit}</div>
      <ProgressBar value={target ? value / target : 0} tone="leaf" className="mt-2" label={label} />
    </div>
  )
}

const minutes = (n: number) => `${n} ${n === 1 ? 'Minute' : 'Minuten'}`
