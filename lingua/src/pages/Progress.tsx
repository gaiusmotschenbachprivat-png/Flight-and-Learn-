import { useMemo, useState } from 'react'
import { CEFR_VOCAB, LANGUAGES } from '../content'
import { daySeries, forecast, growthSeries, longestStreak, MILESTONES } from '../domain/course'
import { CEFR_LEVELS, type CEFR } from '../domain/types'
import { formatDay, formatDayShort, monthKey, monthShort, parseDayKey, weekdayShort, dayKey } from '../lib/dates'
import { BarChart, DataTable, Legend, LineChart, StackBar } from '../ui/charts'
import { useLearning } from '../ui/hooks'
import { IconSpark } from '../ui/icons'
import { Card, PageHeader, ProgressBar, SectionTitle, Segmented, cx } from '../ui/kit'
import { MASTERY_COLOR } from './Vocabulary'
import { MASTERY_LABEL } from '../domain/srs'

const S1 = 'var(--series-1)'
const S2 = 'var(--series-2)'

export function Progress() {
  const { course, profile, snap } = useLearning()
  const [range, setRange] = useState<14 | 30 | 90>(30)
  const [goalLevel, setGoalLevel] = useState<CEFR>(profile.targetLevel)
  const days = useMemo(() => daySeries(course, snap.today, range), [course, snap.today, range])
  const growth = useMemo(() => growthSeries(course, snap.today, range), [course, snap.today, range])
  const months = useMemo(() => monthly(course.days), [course.days])
  const fc = forecast(course, profile, snap.byKind.word.learned, snap.today, CEFR_VOCAB[goalLevel])

  const totals = Object.values(course.days).reduce(
    (a, d) => ({ correct: a.correct + d.correct, wrong: a.wrong + d.wrong, seconds: a.seconds + d.seconds, active: a.active + (d.reviews + d.newLearned > 0 ? 1 : 0) }),
    { correct: 0, wrong: 0, seconds: 0, active: 0 },
  )
  const answers = totals.correct + totals.wrong
  const avgMin = totals.active ? totals.seconds / totals.active / 60 : 0
  const tickEvery = range === 14 ? 2 : range === 30 ? 5 : 15
  const reached = new Map(course.milestones.map((m) => [m.id, m.reachedAt]))

  return (
    <div className="space-y-10">
      <PageHeader overline={LANGUAGES[course.lang].name} title="Fortschritt" sub="Sichtbarer, persönlicher Fortschritt – ohne Ranglisten, ohne Vergleich mit anderen." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI label="Gelernt" value={snap.learned} hint={`${snap.byKind.word.learned} Vokabeln`} />
        <KPI label="Sicher beherrscht" value={snap.mastered} hint={snap.learned ? `${Math.round((snap.mastered / snap.learned) * 100)} % des Gelernten` : '–'} />
        <KPI label="Unsicher" value={snap.unsure + snap.learning} hint={`${snap.problematic} Problemwörter`} />
        <KPI label="Trefferquote" value={answers ? `${Math.round((totals.correct / answers) * 100)} %` : '–'} hint={`${totals.correct} richtig · ${totals.wrong} falsch`} />
        <KPI label="Lernserie" value={snap.streak} hint={`Längste: ${longestStreak(course)} ${longestStreak(course) === 1 ? 'Tag' : 'Tage'}`} />
        <KPI label="Ø Lernzeit" value={`${avgMin.toFixed(avgMin < 10 ? 1 : 0).replace('.', ',')} Min.`} hint="pro Lerntag" />
        <KPI label="Lerntage" value={totals.active} hint={`seit ${formatDay(dayKey(new Date(course.startedAt)))}`} />
        <KPI label="Erinnerungsquote" value={snap.retention !== null && snap.retentionSample >= 10 ? `${Math.round(snap.retention * 100)} %` : '–'} hint={snap.retentionSample >= 10 ? `${snap.retentionSample} Wiederholungen · 30 Tage` : 'ab 10 Wiederholungen'} />
      </div>

      <section>
        <SectionTitle
          title="Lernaktivität"
          sub="Neue Einträge und Wiederholungen pro Tag"
          action={<Segmented size="sm" value={range} onChange={setRange} options={[14, 30, 90].map((n) => ({ value: n as 14 | 30 | 90, label: `${n} T.` }))} />}
        />
        <Card className="p-5">
          <div className="mb-3">
            <Legend items={[{ label: 'Neu gelernt', color: S1 }, { label: 'Wiederholungen', color: S2 }]} />
          </div>
          <BarChart
            data={days.map((d, i) => ({
              label: `${weekdayShort(d.key)}, ${formatDayShort(d.key)}`,
              tick: (range - 1 - i) % tickEvery === 0 ? (range === 14 ? weekdayShort(d.key) : formatDayShort(d.key)) : '',
              values: [d.newLearned, d.reviews],
            }))}
            series={[{ label: 'Neu gelernt', color: S1 }, { label: 'Wiederholungen', color: S2 }]}
          />
          <DataTable head={['Tag', 'Neu', 'Wiederholungen', 'Richtig', 'Falsch', 'Minuten']} rows={[...days].reverse().map((d) => [formatDayShort(d.key), d.newLearned, d.reviews, d.correct, d.wrong, Math.round(d.seconds / 60)])} />
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <SectionTitle title="Entwicklung des Wortschatzes" sub={`Letzte ${range} Tage`} />
          <Card className="p-5">
            <div className="mb-3">
              <Legend items={[{ label: 'gelernt', color: S1 }, { label: 'sicher', color: S2 }]} />
            </div>
            <LineChart
              points={growth.map((g, i) => ({ label: formatDayShort(g.key), tick: (range - 1 - i) % tickEvery === 0 ? formatDayShort(g.key) : '', values: [g.learned, g.mastered] }))}
              series={[{ label: 'gelernt', color: S1 }, { label: 'sicher', color: S2 }]}
            />
            <p className="mt-2 text-[12px] text-faint">„Sicher“ wird ab dem Tag gezählt, an dem ein Eintrag zuletzt wiederholt wurde.</p>
          </Card>
        </section>

        <section>
          <SectionTitle title="Pro Monat" sub="Neue Einträge und richtige Antworten" />
          <Card className="p-5">
            {months.length === 0 ? (
              <p className="py-8 text-center text-[14px] text-muted">Noch keine Daten.</p>
            ) : (
              <>
                <div className="mb-3">
                  <Legend items={[{ label: 'Neu gelernt', color: S1 }, { label: 'Richtige Antworten', color: S2 }]} />
                </div>
                <BarChart
                  data={months.map((m) => ({ label: m.label, tick: m.short, values: [m.newLearned, m.correct] }))}
                  series={[{ label: 'Neu gelernt', color: S1 }, { label: 'Richtige Antworten', color: S2 }]}
                />
                <DataTable head={['Monat', 'Neu', 'Wiederholungen', 'Richtig', 'Falsch', 'Minuten']} rows={months.map((m) => [m.label, m.newLearned, m.reviews, m.correct, m.wrong, Math.round(m.seconds / 60)])} />
              </>
            )}
          </Card>
        </section>
      </div>

      <section>
        <SectionTitle title="Fortschritt pro Bereich" />
        <Card className="divide-y divide-line">
          {(
            [
              ['word', 'Vokabeln'],
              ['phrase', 'Wortgruppen'],
              ['idiom', 'Redewendungen'],
              ['sentence', 'Sätze'],
            ] as const
          ).map(([k, label]) => {
            const c = snap.byKind[k]
            return (
              <div key={k} className="grid gap-3 px-5 py-4 sm:grid-cols-[180px_1fr_auto] sm:items-center">
                <div className="text-[15px] font-medium text-ink">{label}</div>
                <StackBar
                  parts={[
                    { label: MASTERY_LABEL.mastered, value: c.mastered, color: MASTERY_COLOR.mastered },
                    { label: 'Gelernt', value: c.learned - c.mastered, color: MASTERY_COLOR.unsure },
                    { label: 'Offen', value: c.total - c.learned, color: MASTERY_COLOR.new },
                  ]}
                />
                <div className="tabular text-[13px] text-muted sm:text-right">
                  {c.learned} / {c.total}
                </div>
              </div>
            )
          })}
        </Card>
      </section>

      <section>
        <SectionTitle title="Prognose" sub="Bei gleichbleibendem Tempo – eine Orientierung, kein Versprechen." />
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-[14px] text-muted">Wortschatzziel</div>
            <Segmented size="sm" value={goalLevel} onChange={setGoalLevel} options={CEFR_LEVELS.map((l) => ({ value: l, label: `${l} · ${CEFR_VOCAB[l].toLocaleString('de-DE')}` }))} className="flex-wrap" />
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-3">
            <div>
              <div className="text-[13px] text-muted">Dein Tempo (28 Tage)</div>
              <div className="tabular mt-1 font-display text-[26px] text-ink">{fc.pacePerDay.toFixed(1).replace('.', ',')}</div>
              <div className="text-[12.5px] text-faint">neue Vokabeln pro Tag</div>
            </div>
            <div>
              <div className="text-[13px] text-muted">Ziel erreicht bei deinem Tempo</div>
              <div className="mt-1 font-display text-[22px] text-ink">{fc.current >= fc.target ? 'erreicht' : fc.dateAtPace ? formatDay(fc.dateAtPace) : '–'}</div>
              <div className="text-[12.5px] text-faint">{fc.daysAtPace !== null && fc.current < fc.target ? `in ca. ${humanDays(fc.daysAtPace)}` : 'noch zu wenig Daten'}</div>
            </div>
            <div>
              <div className="text-[13px] text-muted">… nach deinem Plan</div>
              <div className="mt-1 font-display text-[22px] text-ink">{fc.current >= fc.target ? 'erreicht' : formatDay(fc.dateAtPlan)}</div>
              <div className="text-[12.5px] text-faint">
                {profile.dailyNew} Wörter an {profile.weeklyDays} Tagen pro Woche
              </div>
            </div>
          </div>
          <ProgressBar value={fc.current / fc.target} className="mt-6" label="Fortschritt zum Wortschatzziel" />
          <div className="tabular mt-2 flex justify-between text-[12.5px] text-faint">
            <span>{fc.current.toLocaleString('de-DE')} Vokabeln</span>
            <span>{fc.target.toLocaleString('de-DE')}</span>
          </div>
          {profile.targetDate && fc.neededPerDay !== null && goalLevel === profile.targetLevel && (
            <p className="mt-4 text-[13.5px] text-ink-2">
              Für dein Zieldatum ({formatDay(profile.targetDate)}) wären etwa <span className="font-medium">{fc.neededPerDay}</span> neue Wörter pro Lerntag nötig.
            </p>
          )}
          <p className="mt-4 text-[12px] leading-relaxed text-faint">
            Die Wortschatzgrößen je Niveau sind grobe Richtwerte aus der Sprachdidaktik. Der Kurs enthält derzeit einen Grundwortschatz; darüber hinaus
            wächst er mit deinen eigenen Vokabeln.
          </p>
        </Card>
      </section>

      <section>
        <SectionTitle title="Meilensteine" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MILESTONES.map((m) => {
            const at = reached.get(m.id)
            return (
              <div key={m.id} className={cx('flex items-start gap-3 rounded-lg border p-4', at ? 'border-sand/40 bg-sand-soft/50' : 'border-dashed border-line-strong')}>
                <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-full', at ? 'bg-sand text-surface' : 'bg-surface-2 text-faint')}>
                  <IconSpark size={17} />
                </span>
                <div>
                  <div className={cx('text-[14.5px] font-medium', at ? 'text-ink' : 'text-muted')}>{m.title}</div>
                  <div className="text-[12.5px] text-muted">{at ? `erreicht am ${formatDay(dayKey(new Date(at)))}` : m.text}</div>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function KPI({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <Card className="px-5 py-4">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="tabular mt-1.5 font-display text-[26px] font-medium leading-none text-ink">{value}</div>
      {hint && <div className="mt-1.5 truncate text-[12px] text-faint">{hint}</div>}
    </Card>
  )
}

function humanDays(n: number): string {
  if (n < 45) return `${n} Tagen`
  if (n < 730) return `${Math.round(n / 30)} Monaten`
  return `${(n / 365).toFixed(1).replace('.', ',')} Jahren`
}

function monthly(days: Record<string, { newLearned: number; reviews: number; correct: number; wrong: number; seconds: number }>) {
  const map = new Map<string, { newLearned: number; reviews: number; correct: number; wrong: number; seconds: number }>()
  for (const [k, d] of Object.entries(days)) {
    const m = monthKey(k)
    const cur = map.get(m) ?? { newLearned: 0, reviews: 0, correct: 0, wrong: 0, seconds: 0 }
    map.set(m, {
      newLearned: cur.newLearned + d.newLearned,
      reviews: cur.reviews + d.reviews,
      correct: cur.correct + d.correct,
      wrong: cur.wrong + d.wrong,
      seconds: cur.seconds + d.seconds,
    })
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([m, v]) => {
      const d = parseDayKey(`${m}-01`)
      return { ...v, label: `${monthShort(d.getMonth())} ${d.getFullYear()}`, short: monthShort(d.getMonth()) }
    })
}
