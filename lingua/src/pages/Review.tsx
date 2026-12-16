import { useMemo } from 'react'
import { LANGUAGES } from '../content'
import { allItems, displayTerm, isLearned } from '../domain/course'
import { addDays, dayKey, formatDayShort, weekdayShort } from '../lib/dates'
import { BarChart } from '../ui/charts'
import { useLearning } from '../ui/hooks'
import { IconArrowRight, IconFlag, IconRepeat, IconUndo } from '../ui/icons'
import { Button, Card, EmptyState, PageHeader, SectionTitle } from '../ui/kit'
import { navigate } from '../ui/router'

export function Review() {
  const { course, snap } = useLearning()
  const items = useMemo(() => new Map(allItems(course).map((i) => [i.id, i])), [course])
  const openMistakes = new Set(course.mistakes.filter((m) => !m.resolved).map((m) => m.itemId)).size

  // upcoming load for the next 14 days
  const upcoming = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of Object.values(course.progress)) {
      if (!isLearned(p) || !items.has(p.itemId)) continue
      const k = dayKey(new Date(p.due))
      const key = k < snap.today ? snap.today : k
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return Array.from({ length: 14 }, (_, i) => {
      const k = addDays(snap.today, i)
      return { key: k, n: counts.get(k) ?? 0 }
    })
  }, [course.progress, items, snap.today])

  const dueList = snap.dueIds.slice(0, 12).map((id) => items.get(id)).filter(Boolean)

  return (
    <div className="space-y-8">
      <PageHeader
        overline={LANGUAGES[course.lang].name}
        title="Wiederholen"
        sub="Das Wiederholungssystem plant jeden Eintrag kurz bevor du ihn vergessen würdest. Schwierige Wörter kommen öfter, sichere seltener."
      />

      <Card className="p-6 sm:p-8">
        <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="grid grid-cols-3 gap-4">
            <Num label="Heute fällig" value={snap.dueToday - snap.overdue} />
            <Num label="Überfällig" value={snap.overdue} warn={snap.overdue > 0} />
            <Num label="Heute erledigt" value={snap.reviewsToday} />
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            <Button size="lg" onClick={() => navigate('session/review')} disabled={!snap.dueToday} className="min-w-56">
              {snap.dueToday ? `${snap.dueToday} wiederholen` : 'Nichts fällig'} <IconArrowRight size={18} />
            </Button>
            {!snap.dueToday && snap.learned > 0 && (
              <Button variant="ghost" onClick={() => navigate('session/ahead')}>
                Vorausarbeiten
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card as="button" onClick={() => navigate('session/mistakes')} className="flex items-center gap-4 p-5">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-clay-soft text-clay">
            <IconUndo size={20} />
          </span>
          <span>
            <span className="block font-medium text-ink">Fehler wiederholen</span>
            <span className="block text-[13.5px] text-muted">{openMistakes ? `${openMistakes} Einträge mit offenen Fehlern` : 'Keine offenen Fehler'}</span>
          </span>
        </Card>
        <Card as="button" onClick={() => navigate('session/problem')} className="flex items-center gap-4 p-5">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-sand-soft text-sand">
            <IconFlag size={20} />
          </span>
          <span>
            <span className="block font-medium text-ink">Problemwörter</span>
            <span className="block text-[13.5px] text-muted">{snap.problematic ? `${snap.problematic} markiert oder oft vergessen` : 'Aktuell keine'}</span>
          </span>
        </Card>
      </div>

      <section>
        <SectionTitle title="Vorschau" sub="Fällige Wiederholungen in den nächsten 14 Tagen" />
        <Card className="p-5">
          <BarChart
            height={150}
            data={upcoming.map((u, i) => ({ label: `${weekdayShort(u.key)}, ${formatDayShort(u.key)}`, tick: i % 2 === 0 ? (i === 0 ? 'heute' : weekdayShort(u.key)) : '', values: [u.n] }))}
            series={[{ label: 'Fällig', color: 'var(--series-1)' }]}
          />
        </Card>
      </section>

      <section>
        <SectionTitle title="Als Nächstes" />
        {dueList.length === 0 ? (
          <Card>
            <EmptyState icon={<IconRepeat size={24} />} title="Alles auf dem neuesten Stand" text="Neue Wiederholungen entstehen, sobald du lernst – genau dann, wenn sie dir am meisten nützen." />
          </Card>
        ) : (
          <Card className="divide-y divide-line">
            {dueList.map((i) => (
              <div key={i!.id} className="flex items-baseline justify-between gap-4 px-5 py-3">
                <span className="truncate font-display text-[17px] text-ink">{displayTerm(i!)}</span>
                <span className="truncate text-[13.5px] text-muted">{i!.translation.replace(/;/g, ',')}</span>
              </div>
            ))}
            {snap.dueIds.length > dueList.length && <div className="px-5 py-3 text-[13px] text-muted">und {snap.dueIds.length - dueList.length} weitere</div>}
          </Card>
        )}
      </section>

      <section>
        <Card className="p-5 text-[13.5px] leading-relaxed text-muted">
          <div className="mb-1 font-medium text-ink-2">So funktioniert die Planung</div>
          LINGUA nutzt den FSRS-Algorithmus (Free Spaced Repetition Scheduler). Für jeden Eintrag werden <em>Stabilität</em> (wie lange die Erinnerung hält) und{' '}
          <em>Schwierigkeit</em> geschätzt. Jede Antwort aktualisiert beide Werte. Der nächste Termin liegt dort, wo die Wahrscheinlichkeit, dich zu
          erinnern, auf etwa 90 % fällt. „Nicht gewusst“ holt einen Eintrag nach wenigen Minuten zurück, „Sehr sicher“ verlängert den Abstand deutlich.
        </Card>
      </section>
    </div>
  )
}

function Num({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div>
      <div className="text-[13px] text-muted">{label}</div>
      <div className={`tabular mt-1 font-display text-[34px] font-medium leading-none ${warn ? 'text-sand' : 'text-ink'}`}>{value}</div>
    </div>
  )
}
