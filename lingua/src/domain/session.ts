// Builds learning sessions: the daily unit (reviews + new items, interleaved) and
// focused trainings chosen by the user.

import { getPack } from '../content'
import { addDays, dayKey, endOfDay } from '../lib/dates'
import { allItems, isLeech, isLearned, type Snapshot, type StageStatus } from './course'
import { exerciseFor, shuffle, choiceExercise, orderExercise, type Exercise, type ExerciseContext } from './exercises'
import { currentRetrievability, isDue } from './srs'
import type { CourseState, ExerciseType, ItemKind, LearnItem, Profile } from './types'

export type SessionMode =
  | 'daily'
  | 'new'
  | 'review'
  | 'ahead'
  | 'phrase'
  | 'idiom'
  | 'sentence'
  | 'listening'
  | 'writing'
  | 'order'
  | 'mistakes'
  | 'problem'
  | 'list'
  | 'grammar'

export interface Step {
  key: string
  exercise: Exercise
  itemId: string
  /** first encounter of this item */
  isNew: boolean
  /** a repeated attempt after a mistake in this session */
  retry: number
}

export interface SessionPlan {
  mode: SessionMode
  title: string
  steps: Step[]
  /** honest explanation if the plan is empty or shortened */
  note?: string
}

export interface BuildArgs {
  course: CourseState
  profile: Profile
  snap: Snapshot
  stages: StageStatus[]
  mode: SessionMode
  tts: boolean
  listId?: string
  topicId?: string
  now?: Date
  rnd?: () => number
}

let seq = 0
const key = () => `s${++seq}`

export const MODE_TITLE: Record<SessionMode, string> = {
  daily: 'Tageseinheit',
  new: 'Weitere neue Vokabeln',
  review: 'Wiederholung',
  ahead: 'Vorausarbeiten',
  phrase: 'Wortgruppen',
  idiom: 'Redewendungen',
  sentence: 'Sätze',
  listening: 'Hörverständnis',
  writing: 'Schreibtraining',
  order: 'Satzbau',
  mistakes: 'Fehler wiederholen',
  problem: 'Problemwörter',
  list: 'Wortliste',
  grammar: 'Grammatik',
}

/** unlearned items of a kind, ordered for learning */
export function nextNewItems(course: CourseState, kind: ItemKind, n: number): LearnItem[] {
  if (n <= 0) return []
  const items = allItems(course).filter((i) => i.kind === kind && !isLearned(course.progress[i.id]))
  if (kind === 'word') {
    // own words first (the user added them on purpose), then the curriculum order
    const custom = items.filter((i) => i.custom)
    const pack = items.filter((i) => !i.custom)
    return [...custom, ...pack].slice(0, n)
  }
  // combinations: prefer items whose component words are already known
  const known = (i: LearnItem) => {
    const c = i.components ?? []
    if (!c.length) return 0.5
    return c.filter((id) => isLearned(course.progress[id])).length / c.length
  }
  return items
    .map((i, idx) => ({ i, idx, k: known(i) }))
    .sort((a, b) => b.k - a.k || a.idx - b.idx)
    .slice(0, n)
    .map((x) => x.i)
}

/**
 * Daily share of word groups, idioms and sentences. They come *in addition* to the daily
 * vocabulary goal (which counts words only) once the matching stage is unlocked.
 */
export function comboQuota(stages: StageStatus[], dailyNew: number): number {
  if (stages[2].unlocked) return Math.min(6, Math.max(2, Math.round(dailyNew * 0.4)))
  if (stages[1].unlocked) return Math.min(4, Math.max(1, Math.round(dailyNew * 0.25)))
  return 0
}

/** new words (exactly `words`, as far as the course has them) plus the open share of combinations */
function newMix(course: CourseState, stages: StageStatus[], words: number, combos: number): LearnItem[] {
  let phrases = 0
  let sents = 0
  if (stages[2].unlocked) {
    phrases = Math.ceil(combos / 2)
    sents = combos - phrases
  } else if (stages[1].unlocked) phrases = combos
  const p = nextNewItems(course, 'phrase', phrases)
  const halfS = Math.ceil(sents / 2)
  const idi = nextNewItems(course, 'idiom', sents - halfS)
  const sen = nextNewItems(course, 'sentence', sents - idi.length)
  const w = nextNewItems(course, 'word', words)
  // keep words first, then combinations (they build on words)
  return [...w, ...p, ...sen, ...idi]
}

function checkFor(item: LearnItem, ctx: ExerciseContext): Exercise {
  const rnd = ctx.rnd ?? Math.random
  if (item.kind === 'sentence') return orderExercise(item, rnd) ?? choiceExercise(item, ctx.pool, 'f2n', rnd)
  if (ctx.pool.filter((p) => p.kind === item.kind).length >= 4) return choiceExercise(item, ctx.pool, 'f2n', rnd)
  return { type: 'flashcard', item }
}

/** intro + check for one new item (used to replace a word the learner already knows) */
export function introSteps(item: LearnItem, ctx: ExerciseContext): Step[] {
  return [
    { key: key(), exercise: { type: 'intro', item }, itemId: item.id, isNew: true, retry: 0 },
    { key: key(), exercise: checkFor(item, ctx), itemId: item.id, isNew: true, retry: 0 },
  ]
}

/** groups of three new items: intro, intro, intro, check, check, check – then some reviews */
function interleave(newItems: LearnItem[], reviews: Step[], ctx: ExerciseContext): Step[] {
  const steps: Step[] = []
  let r = 0
  for (let g = 0; g < newItems.length; g += 3) {
    const group = newItems.slice(g, g + 3)
    for (const it of group) steps.push({ key: key(), exercise: { type: 'intro', item: it }, itemId: it.id, isNew: true, retry: 0 })
    for (const it of group) steps.push({ key: key(), exercise: checkFor(it, ctx), itemId: it.id, isNew: true, retry: 0 })
    for (let k = 0; k < 4 && r < reviews.length; k++) steps.push(reviews[r++])
  }
  while (r < reviews.length) steps.push(reviews[r++])
  return steps
}

export function buildSession(a: BuildArgs): SessionPlan {
  const { course, profile, snap, stages, mode, tts } = a
  const now = a.now ?? new Date()
  const rnd = a.rnd ?? Math.random
  const items = allItems(course)
  const byId = new Map(items.map((i) => [i.id, i]))
  const ctx: ExerciseContext = { pool: items, tts, active: stages[3].unlocked, recentMistake: false, rnd }
  const recentMistakes = new Set(
    course.mistakes.filter((m) => !m.resolved && new Date(m.ts).getTime() > now.getTime() - 7 * 86_400_000).map((m) => m.itemId),
  )
  const reviewStep = (it: LearnItem, only?: ExerciseType[]): Step => ({
    key: key(),
    exercise: exerciseFor(it, course.progress[it.id], { ...ctx, recentMistake: recentMistakes.has(it.id), only }),
    itemId: it.id,
    isNew: false,
    retry: 0,
  })
  const dueItems = snap.dueIds.map((id) => byId.get(id)).filter((i): i is LearnItem => !!i)
  const title = MODE_TITLE[mode]
  const maxReviews = Math.max(20, profile.dailyMinutes * 5)

  const learnedOf = (pred: (i: LearnItem) => boolean, n: number) => {
    const end = endOfDay(dayKey(now))
    return items
      .filter((i) => pred(i) && isLearned(course.progress[i.id]))
      .map((i) => {
        const p = course.progress[i.id]
        return { i, due: isDue(p, end), r: currentRetrievability(p, now) }
      })
      .sort((x, y) => Number(y.due) - Number(x.due) || x.r - y.r)
      .slice(0, n)
      .map((x) => x.i)
  }

  switch (mode) {
    case 'daily': {
      const reviews = dueItems.slice(0, maxReviews).map((i) => reviewStep(i))
      const combos = Math.max(0, comboQuota(stages, profile.dailyNew) - snap.combosToday)
      const fresh = newMix(course, stages, snap.remainingNew, combos)
      const steps = interleave(fresh, reviews, ctx)
      const note =
        dueItems.length > maxReviews
          ? `${dueItems.length - maxReviews} weitere Wiederholungen warten – sie passen nicht mehr in deine geplante Lernzeit.`
          : undefined
      return { mode, title, steps, note }
    }
    case 'new': {
      // a further batch of exactly the daily amount (or what is left of today's goal), together with
      // whatever is due – so extra lessons never let the reviews pile up
      const n = snap.remainingNew > 0 ? snap.remainingNew : profile.dailyNew
      const fresh = nextNewItems(course, 'word', n)
      const reviews = dueItems.slice(0, maxReviews).map((i) => reviewStep(i))
      return {
        mode,
        title,
        steps: interleave(fresh, reviews, ctx),
        note: fresh.length ? undefined : 'Alle Vokabeln dieses Kurses sind eingeführt. Füge eigene Vokabeln hinzu, um weiterzumachen.',
      }
    }
    case 'review':
      return {
        mode,
        title,
        steps: shuffle(dueItems.slice(0, maxReviews), rnd).map((i) => reviewStep(i)),
        note: dueItems.length ? undefined : 'Heute ist nichts fällig. Dein Gedächtnis ist auf dem neuesten Stand.',
      }
    case 'ahead': {
      const list = learnedOf((i) => !snap.dueIds.includes(i.id), 15)
      return { mode, title, steps: list.map((i) => reviewStep(i)), note: list.length ? undefined : 'Noch keine gelernten Einträge.' }
    }
    case 'phrase':
    case 'idiom':
    case 'sentence': {
      const due = dueItems.filter((i) => i.kind === mode).slice(0, 15)
      const fresh = nextNewItems(course, mode, 5)
      const practice = due.length < 5 ? learnedOf((i) => i.kind === mode && !due.includes(i), 5 - due.length) : []
      const steps = interleave(fresh, [...due, ...practice].map((i) => reviewStep(i)), ctx)
      return { mode, title, steps, note: steps.length ? undefined : 'In diesem Bereich gibt es gerade nichts zu lernen.' }
    }
    case 'listening': {
      if (!tts) return { mode, title, steps: [], note: 'Auf diesem Gerät ist keine Sprachausgabe verfügbar. Hörübungen sind daher deaktiviert.' }
      const list = learnedOf(() => true, 15)
      return {
        mode,
        title,
        steps: list.map((i) => reviewStep(i, ['listening', 'spelling'])),
        note: list.length ? undefined : 'Lerne zuerst ein paar Vokabeln – Hörübungen nutzen deinen bekannten Wortschatz.',
      }
    }
    case 'writing': {
      const list = learnedOf(() => true, 15)
      return {
        mode,
        title,
        steps: list.map((i) => reviewStep(i, ['translate', 'active', 'free', 'cloze'])),
        note: list.length ? undefined : 'Lerne zuerst ein paar Einträge – das Schreibtraining nutzt deinen bekannten Wortschatz.',
      }
    }
    case 'order': {
      const list = learnedOf((i) => i.kind !== 'word' || (i.example?.split(' ').length ?? 0) >= 3, 12)
      return {
        mode,
        title,
        steps: list.map((i) => reviewStep(i, ['order'])),
        note: list.length ? undefined : 'Lerne zuerst ein paar Einträge mit Beispielsätzen.',
      }
    }
    case 'mistakes': {
      const ids = [...new Set([...course.mistakes].reverse().filter((m) => !m.resolved).map((m) => m.itemId))].slice(0, 25)
      const list = ids.map((id) => byId.get(id)).filter((i): i is LearnItem => !!i)
      return {
        mode,
        title,
        steps: list.map((i) => ({ ...reviewStep(i), exercise: exerciseFor(i, course.progress[i.id], { ...ctx, recentMistake: true }) })),
        note: list.length ? undefined : 'Keine offenen Fehler. Sehr gut!',
      }
    }
    case 'problem': {
      const list = items.filter((i) => isLearned(course.progress[i.id]) && (isLeech(course.progress[i.id]) || course.meta[i.id]?.flagged))
      return {
        mode,
        title,
        steps: list.slice(0, 25).map((i) => reviewStep(i)),
        note: list.length ? undefined : 'Keine Problemwörter – weder markiert noch häufig vergessen.',
      }
    }
    case 'list': {
      const l = course.lists.find((x) => x.id === a.listId)
      const its = (l?.itemIds ?? []).map((id) => byId.get(id)).filter((i): i is LearnItem => !!i)
      const fresh = its.filter((i) => !isLearned(course.progress[i.id]))
      const known = its.filter((i) => isLearned(course.progress[i.id]))
      return {
        mode,
        title: l ? l.name : title,
        steps: interleave(fresh, shuffle(known, rnd).map((i) => reviewStep(i)), ctx),
        note: its.length ? undefined : 'Diese Liste ist noch leer.',
      }
    }
    case 'grammar': {
      const topic = getPack(course.lang).grammar.find((g) => g.id === a.topicId)
      if (!topic) return { mode, title, steps: [], note: 'Grammatikthema nicht gefunden.' }
      const exercises = shuffle(topic.exercises, rnd)
      return {
        mode,
        title: topic.title,
        steps: exercises.map((e) => ({
          key: key(),
          exercise: { type: 'grammar', topicId: topic.id, topicTitle: topic.title, exercise: e },
          itemId: e.id,
          isNew: !course.progress[e.id],
          retry: 0,
        })),
      }
    }
  }
}

/** a simpler re-try exercise after a wrong answer */
export function retryStep(step: Step, ctx: ExerciseContext): Step {
  const ex = step.exercise
  if (ex.type === 'grammar') return { ...step, key: key(), retry: step.retry + 1 }
  const item = ex.item
  const easier =
    step.retry === 0 && ex.type !== 'choice' && ctx.pool.filter((p) => p.kind === item.kind).length >= 4
      ? choiceExercise(item, ctx.pool, 'f2n', ctx.rnd)
      : ex.type === 'intro'
        ? checkFor(item, ctx)
        : { ...ex }
  return { ...step, key: key(), exercise: easier, isNew: false, retry: step.retry + 1 }
}

/** is there work for the companion to point at, and how much? */
export function workToday(snap: Snapshot): { reviews: number; fresh: number; total: number } {
  const fresh = Math.min(snap.remainingNew, snap.newWordsAvailable)
  return { reviews: snap.dueToday, fresh, total: snap.dueToday + fresh }
}

export const tomorrow = (today: string) => addDays(today, 1)
