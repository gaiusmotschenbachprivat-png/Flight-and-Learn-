import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCourse, useStore } from '../db/store'
import { allItems, newMilestones, snapshot, stageStatus, type MilestoneDef } from '../domain/course'
import { sessionEndNote } from '../domain/companion'
import { buildSession, introSteps, nextNewItems, retryStep, type SessionMode, type SessionPlan, type Step } from '../domain/session'
import { useSpeech, useSpeechAvailable, stopSpeaking } from '../audio/speech'
import { CompanionBubble } from '../ui/Companion'
import { IconArrowRight, IconClose, IconSpark } from '../ui/icons'
import { Button, EmptyState, IconButton, ProgressBar, Spinner } from '../ui/kit'
import { navigate } from '../ui/router'
import { ExerciseView, type StepResult } from './exercises/ExerciseViews'

const MAX_STEP_SECONDS = 60
const MAX_RETRIES = 2

export function Session(props: { mode: SessionMode; listId?: string; topicId?: string }) {
  const lang = useStore((s) => s.profile.targetLang)
  const speech = useSpeech(lang)
  if (!speech.ready)
    return (
      <div className="grid min-h-dvh place-items-center bg-bg">
        <Spinner />
      </div>
    )
  return <SessionRunner {...props} />
}

function SessionRunner({ mode, listId, topicId }: { mode: SessionMode; listId?: string; topicId?: string }) {
  const course = useCourse()
  const profile = useStore((s) => s.profile)
  const answer = useStore((s) => s.answer)
  const markKnown = useStore((s) => s.markKnown)
  const addSeconds = useStore((s) => s.addSeconds)
  const sessionDone = useStore((s) => s.sessionDone)
  const recordMilestones = useStore((s) => s.recordMilestones)
  const companionOn = useStore((s) => s.prefs.companion)
  const tts = useSpeechAvailable(course.lang)

  // the plan is built once, from the state at the start of the session
  const [plan] = useState<SessionPlan>(() => {
    const snap = snapshot(course, profile)
    const stages = stageStatus(course, snap)
    return buildSession({ course, profile, snap, stages, mode, tts, listId, topicId })
  })
  const [queue, setQueue] = useState<Step[]>(plan.steps)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<{ itemId: string; correct: boolean; isNew: boolean }[]>([])
  const [finished, setFinished] = useState(plan.steps.length === 0)
  const [reached, setReached] = useState<MilestoneDef[]>([])
  const stepStart = useRef(Date.now())
  const seconds = useRef(0)
  const items = useMemo(() => allItems(course), [course])

  const flushTime = useCallback(() => {
    if (seconds.current > 0) {
      addSeconds(seconds.current)
      seconds.current = 0
    }
  }, [addSeconds])

  useEffect(() => () => {
    flushTime()
    stopSpeaking()
  }, [flushTime])

  const elapsed = () => {
    const ms = Math.min(Date.now() - stepStart.current, MAX_STEP_SECONDS * 1000)
    seconds.current += ms / 1000
    stepStart.current = Date.now()
    return ms
  }

  const advance = (nextQueue: Step[]) => {
    if (index + 1 >= nextQueue.length) finish()
    else setIndex(index + 1)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const finish = () => {
    flushTime()
    sessionDone()
    setFinished(true)
    // milestones are evaluated against the freshest state
    const s = useStore.getState()
    const c = s.courses[s.profile.targetLang]
    if (c) {
      const snap = snapshot(c, s.profile)
      const st = stageStatus(c, snap)
      const fresh = newMilestones(c, snap, st)
      if (fresh.length) {
        recordMilestones(fresh.map((m) => m.id))
        setReached(fresh)
      }
    }
  }

  const step = queue[index]

  const onDone = (r: StepResult) => {
    const ms = elapsed()
    const type = step.exercise.type
    answer({
      itemId: step.itemId,
      rating: r.rating,
      exercise: type === 'intro' ? 'flashcard' : type,
      correct: r.correct,
      ms,
      given: r.given,
      expected: r.expected,
      resolvesMistakes: mode === 'mistakes' || step.retry > 0,
    })
    if (step.retry === 0) setResults((x) => [...x, { itemId: step.itemId, correct: r.correct, isNew: step.isNew }])
    let next = queue
    if (!r.correct && step.retry < MAX_RETRIES) {
      const retry = retryStep(step, { pool: items, tts, active: false, recentMistake: true })
      const at = Math.min(index + 4, queue.length)
      next = [...queue.slice(0, at), retry, ...queue.slice(at)]
      setQueue(next)
    }
    advance(next)
  }

  const onIntro = (known: boolean) => {
    elapsed()
    if (known) {
      markKnown(step.itemId)
      setResults((x) => [...x, { itemId: step.itemId, correct: true, isNew: true }])
      // the check exercise for this item is no longer needed
      let next = queue.filter((s, i) => i <= index || s.itemId !== step.itemId)
      // a known word does not count toward the daily goal: bring in the next new word instead
      const ex = step.exercise
      if ((mode === 'daily' || mode === 'new') && ex.type === 'intro' && ex.item.kind === 'word') {
        const st = useStore.getState()
        const c = st.courses[st.profile.targetLang]
        const inQueue = new Set(next.map((q) => q.itemId))
        const replacement = c ? nextNewItems(c, 'word', inQueue.size + 5).find((i) => !inQueue.has(i.id)) : undefined
        if (replacement) next = [...next, ...introSteps(replacement, { pool: items, tts, active: false, recentMistake: false })]
      }
      setQueue(next)
      advance(next)
    } else advance(queue)
  }

  if (finished) {
    return <Summary plan={plan} results={results} reached={reached} companion={companionOn} />
  }

  const progressValue = index / Math.max(1, queue.length)
  const s = useStore.getState()
  const meta = s.courses[s.profile.targetLang]?.meta[step.itemId]
  const prog = s.courses[s.profile.targetLang]?.progress[step.itemId]

  return (
    <div className="min-h-dvh bg-bg">
      <div className="safe-top sticky top-0 z-20 border-b border-line/60 bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[760px] items-center gap-4 px-4 sm:px-6">
          <IconButton label="Sitzung beenden" onClick={() => (results.length ? finish() : navigate('home'))}>
            <IconClose size={20} />
          </IconButton>
          <ProgressBar value={progressValue} className="flex-1" label="Fortschritt der Sitzung" />
          <span className="tabular w-16 text-right text-[13px] text-muted">
            {index + 1} / {queue.length}
          </span>
        </div>
      </div>
      <div className="mx-auto max-w-[760px] px-5 pb-24 pt-8 sm:px-8 sm:pt-12">
        <div className="mb-6 text-[13px] text-faint">{plan.title}</div>
        <ExerciseView
          key={step.key}
          step={step}
          tts={tts}
          progress={prog}
          extraAlternatives={meta?.alternatives ?? []}
          onDone={onDone}
          onIntro={onIntro}
        />
      </div>
    </div>
  )
}

function Summary({
  plan,
  results,
  reached,
  companion,
}: {
  plan: SessionPlan
  results: { itemId: string; correct: boolean; isNew: boolean }[]
  reached: MilestoneDef[]
  companion: boolean
}) {
  const course = useCourse()
  const profile = useStore((s) => s.profile)
  const snap = snapshot(course, profile)
  const answered = results.length
  const correct = results.filter((r) => r.correct).length
  const fresh = results.filter((r) => r.isNew).length
  const rate = answered ? correct / answered : 0
  const goalReached = snap.remainingNew === 0 && snap.dueToday === 0
  const note = sessionEndNote(rate, fresh, snap.streak, goalReached)
  const moreWork = snap.dueToday + Math.min(snap.remainingNew, snap.newWordsAvailable)
  const extraBatch = snap.remainingNew === 0 && snap.newWordsAvailable > 0 ? Math.min(profile.dailyNew, snap.newWordsAvailable) : 0
  const today = course.days[snap.today]

  if (plan.steps.length === 0) {
    return (
      <div className="grid min-h-dvh place-items-center bg-bg px-6">
        <div className="max-w-md">
          <EmptyState icon={<IconSpark size={24} />} title={plan.title} text={plan.note ?? 'Hier gibt es gerade nichts zu tun.'} />
          <div className="flex justify-center gap-3">
            <Button variant="secondary" onClick={() => navigate('learn')}>
              Lernbereich
            </Button>
            <Button onClick={() => navigate('home')}>Zur Übersicht</Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-5 py-10">
      <div className="anim-rise w-full max-w-lg">
        <div className="eyebrow mb-3">{plan.title} abgeschlossen</div>
        <h1 className="font-display text-[34px] font-medium leading-tight text-ink">{answered === 0 ? 'Sitzung beendet' : rate >= 0.8 ? 'Sehr gut gemacht.' : 'Gut gemacht.'}</h1>
        <div className="mt-8 grid grid-cols-3 gap-3">
          <SumStat label="Beantwortet" value={answered} />
          <SumStat label="Richtig" value={answered ? `${Math.round(rate * 100)} %` : '–'} />
          <SumStat label="Neu gelernt" value={fresh} />
        </div>
        <div className="mt-3 rounded-lg border border-line bg-surface px-5 py-4 text-[14px] text-muted">
          Heute insgesamt: <span className="text-ink">{snap.newToday}</span> neue Vokabeln · <span className="text-ink">{today?.reviews ?? 0}</span> Wiederholungen ·{' '}
          <span className="text-ink">{Math.round((today?.seconds ?? 0) / 60)}</span> Min.
        </div>
        {companion && (
          <div className="mt-6 rounded-lg border border-line bg-surface px-5 py-4">
            <CompanionBubble mood={note.mood} text={note.text} />
          </div>
        )}
        {reached.length > 0 && (
          <div className="mt-4 space-y-2">
            {reached.map((m) => (
              <div key={m.id} className="anim-pop flex items-center gap-3 rounded-lg border border-sand/40 bg-sand-soft/60 px-5 py-3.5">
                <IconSpark size={20} className="text-sand" />
                <div>
                  <div className="text-[14.5px] font-medium text-ink">Meilenstein: {m.title}</div>
                  <div className="text-[13px] text-muted">{m.text}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {plan.note && <p className="mt-4 text-[13.5px] text-muted">{plan.note}</p>}
        <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {extraBatch > 0 && (
            <Button size="lg" variant="secondary" onClick={() => navigate(`session/new?r=${Date.now()}`)}>
              {extraBatch} weitere neue Vokabeln
            </Button>
          )}
          {moreWork > 0 && (
            <Button size="lg" variant="secondary" onClick={() => navigate(`session/daily?r=${Date.now()}`)}>
              Weiterlernen ({moreWork})
            </Button>
          )}
          <Button size="lg" onClick={() => navigate('home')}>
            Zur Übersicht <IconArrowRight size={18} />
          </Button>
        </div>
      </div>
    </div>
  )
}

function SumStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-4">
      <div className="text-[12.5px] text-muted">{label}</div>
      <div className="tabular mt-1 font-display text-[26px] font-medium text-ink">{value}</div>
    </div>
  )
}
