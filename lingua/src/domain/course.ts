// Course-level logic: item catalogue, learning snapshot, stage unlocks, streaks,
// milestones and forecasts. All functions are pure (state in, numbers out).

import { CEFR_VOCAB, getPack } from '../content'
import { addDays, dayKey, diffDays, endOfDay, monthKey, parseDayKey, weekStart } from '../lib/dates'
import { CONSOLIDATED_STABILITY, LEECH_LAPSES, MASTERED_STABILITY, currentRetrievability, isDue, mastery } from './srs'
import type { CEFR, CourseState, ItemKind, ItemProgress, LearnItem, Profile } from './types'

export function allItems(course: CourseState): LearnItem[] {
  return [...course.customItems, ...getPack(course.lang).items]
}

export function itemMap(course: CourseState): Map<string, LearnItem> {
  return new Map(allItems(course).map((i) => [i.id, i]))
}

/** "il libro", "l’amico", "mangiare" */
export function displayTerm(i: LearnItem): string {
  if (!i.article) return i.term
  return i.article.endsWith("'") ? `${i.article.replace("'", '’')}${i.term}` : `${i.article} ${i.term}`
}

/** All foreign-language answers accepted for an item */
export function acceptedTerms(i: LearnItem): string[] {
  const base = [displayTerm(i), ...(i.termAlternatives ?? [])]
  if (i.article) base.push(i.term)
  return [...new Set(base)]
}

/** All German answers accepted for an item (incl. user-added alternatives) */
export function acceptedTranslations(i: LearnItem, extra: string[] = []): string[] {
  return [...new Set([i.translation, ...(i.alternatives ?? []), ...extra])]
}

export const isLearned = (p?: ItemProgress) => !!p && p.state !== 'new' && !!p.lastReview
export const isMastered = (p?: ItemProgress) => !!p && p.state === 'review' && p.stability >= MASTERED_STABILITY
export const isConsolidated = (p?: ItemProgress) => !!p && p.state === 'review' && p.stability >= CONSOLIDATED_STABILITY
export const isLeech = (p?: ItemProgress) => !!p && p.lapses >= LEECH_LAPSES

export interface KindCounts {
  total: number
  learned: number
  consolidated: number
  mastered: number
}

export interface Snapshot {
  today: string
  byKind: Record<ItemKind, KindCounts>
  learned: number
  mastered: number
  unsure: number
  learning: number
  dueToday: number
  overdue: number
  dueIds: string[]
  /** new vocabulary words introduced today (without those marked as already known) */
  newToday: number
  /** word groups, idioms and sentences introduced today */
  combosToday: number
  reviewsToday: number
  remainingNew: number
  newAvailable: number
  /** words of the course not introduced yet */
  newWordsAvailable: number
  retention: number | null
  retentionSample: number
  streak: number
  activeToday: boolean
  learningDay: number
  problematic: number
}

const emptyCounts = (): KindCounts => ({ total: 0, learned: 0, consolidated: 0, mastered: 0 })

export function snapshot(course: CourseState, profile: Profile, now = new Date()): Snapshot {
  const today = dayKey(now)
  const end = endOfDay(today)
  const start = endOfDay(addDays(today, -1))
  const items = allItems(course)
  const byKind: Record<ItemKind, KindCounts> = {
    word: emptyCounts(),
    phrase: emptyCounts(),
    idiom: emptyCounts(),
    sentence: emptyCounts(),
  }
  let learned = 0
  let mastered = 0
  let unsure = 0
  let learning = 0
  let problematic = 0
  let newAvailable = 0
  let newWordsAvailable = 0
  let newToday = 0
  let combosToday = 0
  const due: { id: string; r: number }[] = []
  let overdue = 0
  for (const it of items) {
    const p = course.progress[it.id]
    const k = byKind[it.kind]
    k.total++
    if (!isLearned(p)) {
      newAvailable++
      if (it.kind === 'word') newWordsAvailable++
      continue
    }
    // introduced today (words count toward the daily goal, combinations have their own share)
    if (!p!.known && dayKey(new Date(p!.introducedAt)) === today) {
      if (it.kind === 'word') newToday++
      else combosToday++
    }
    k.learned++
    learned++
    const m = mastery(p)
    if (m === 'mastered') {
      mastered++
      k.mastered++
    }
    if (isConsolidated(p)) k.consolidated++
    if (m === 'unsure') unsure++
    if (m === 'learning') learning++
    if (isLeech(p) || course.meta[it.id]?.flagged) problematic++
    if (isDue(p!, end)) {
      due.push({ id: it.id, r: currentRetrievability(p!, now) })
      if (new Date(p!.due) < start) overdue++
    }
  }
  due.sort((a, b) => a.r - b.r)
  const day = course.days[today]
  const { retention, sample } = retentionRate(course, now)
  return {
    today,
    byKind,
    learned,
    mastered,
    unsure,
    learning,
    dueToday: due.length,
    overdue,
    dueIds: due.map((d) => d.id),
    newToday,
    combosToday,
    reviewsToday: day?.reviews ?? 0,
    remainingNew: Math.max(0, profile.dailyNew - newToday),
    newAvailable,
    newWordsAvailable,
    retention,
    retentionSample: sample,
    streak: streak(course, today),
    activeToday: isActive(course, today),
    learningDay: Object.keys(course.days).filter((k) => isActive(course, k)).length + (isActive(course, today) ? 0 : 1),
    problematic,
  }
}

const isActive = (c: CourseState, k: string) => {
  const d = c.days[k]
  return !!d && d.reviews + d.newLearned + (d.practice ?? 0) > 0
}

/** consecutive active days ending today (or yesterday, if today is still open) */
export function streak(course: CourseState, today: string): number {
  let k = isActive(course, today) ? today : addDays(today, -1)
  let n = 0
  while (isActive(course, k)) {
    n++
    k = addDays(k, -1)
  }
  return n
}

export function longestStreak(course: CourseState): number {
  const keys = Object.keys(course.days)
    .filter((k) => isActive(course, k))
    .sort()
  let best = 0
  let cur = 0
  let prev: string | null = null
  for (const k of keys) {
    cur = prev && diffDays(k, prev) === 1 ? cur + 1 : 1
    best = Math.max(best, cur)
    prev = k
  }
  return best
}

/** share of correct answers on genuine reviews (not first encounters) in the last 30 days */
export function retentionRate(course: CourseState, now = new Date()): { retention: number | null; sample: number } {
  const since = now.getTime() - 30 * 86_400_000
  let ok = 0
  let n = 0
  for (let i = course.logs.length - 1; i >= 0; i--) {
    const l = course.logs[i]
    if (new Date(l.ts).getTime() < since) break
    if (l.exercise === 'intro') continue
    n++
    if (l.correct) ok++
  }
  return { retention: n ? ok / n : null, sample: n }
}

// ───────────────────────── stages ─────────────────────────

export interface Requirement {
  label: string
  current: number
  target: number
  /** formats the value, e.g. percentages */
  percent?: boolean
}

export interface StageStatus {
  stage: 1 | 2 | 3 | 4
  title: string
  subtitle: string
  unlocked: boolean
  manual: boolean
  requirements: Requirement[]
  /** 0..1 */
  progress: number
}

export const STAGES = [
  { stage: 1, title: 'Vokabeln', subtitle: 'Das Fundament: Wörter mit Bedeutung, Aussprache und Beispiel.' },
  { stage: 2, title: 'Wortgruppen', subtitle: 'Bekannte Wörter verbinden sich zu festen Ausdrücken.' },
  { stage: 3, title: 'Sätze & Redewendungen', subtitle: 'Vollständige Sätze für echte Alltagssituationen.' },
  { stage: 4, title: 'Aktive Anwendung', subtitle: 'Selbst formulieren: übersetzen, antworten, schreiben.' },
] as const

const MIN_RETENTION_SAMPLE = 30

export function stageStatus(course: CourseState, snap: Snapshot): StageStatus[] {
  const w = snap.byKind.word
  const ret = snap.retentionSample >= MIN_RETENTION_SAMPLE ? (snap.retention ?? 0) : 0
  const retReq = (target: number): Requirement => ({
    label: `Trefferquote in Wiederholungen (mind. ${MIN_RETENTION_SAMPLE} Antworten)`,
    current: Math.round(ret * 100),
    target,
    percent: true,
  })
  const defs: Requirement[][] = [
    [],
    [
      { label: 'Gelernte Vokabeln', current: w.learned, target: 25 },
      { label: 'Gefestigte Vokabeln', current: w.consolidated, target: 10 },
      retReq(70),
    ],
    [
      { label: 'Gelernte Vokabeln', current: w.learned, target: 70 },
      { label: 'Gefestigte Vokabeln', current: w.consolidated, target: 35 },
      { label: 'Gelernte Wortgruppen', current: snap.byKind.phrase.learned, target: 8 },
      retReq(75),
    ],
    [
      { label: 'Gelernte Vokabeln', current: w.learned, target: 130 },
      { label: 'Gefestigte Vokabeln', current: w.consolidated, target: 70 },
      { label: 'Gelernte Sätze & Redewendungen', current: snap.byKind.sentence.learned + snap.byKind.idiom.learned, target: 15 },
      retReq(80),
    ],
  ]
  return STAGES.map((s, i) => {
    const reqs = defs[i]
    const met = reqs.every((r) => r.current >= r.target)
    const progress = reqs.length ? reqs.reduce((a, r) => a + Math.min(1, r.current / r.target), 0) / reqs.length : 1
    const manual = course.manualUnlocks.includes(s.stage)
    return { ...s, unlocked: met || manual || i === 0, manual: manual && !met, requirements: reqs, progress }
  }) as StageStatus[]
}

export function currentStage(stages: StageStatus[]): StageStatus {
  return [...stages].reverse().find((s) => s.unlocked) ?? stages[0]
}

export function nextStage(stages: StageStatus[]): StageStatus | null {
  return stages.find((s) => !s.unlocked) ?? null
}

// ───────────────────────── period goals ─────────────────────────

export function weekActiveDays(course: CourseState, today: string): number {
  const ws = weekStart(today)
  let n = 0
  for (let i = 0; i < 7; i++) if (isActive(course, addDays(ws, i))) n++
  return n
}

export function monthNewWords(course: CourseState, today: string): number {
  const m = monthKey(today)
  return Object.entries(course.days)
    .filter(([k]) => monthKey(k) === m)
    .reduce((a, [, d]) => a + d.newLearned, 0)
}

// ───────────────────────── forecast ─────────────────────────

/** average new items per calendar day over the last 28 days (min. 1 active day) */
export function recentPace(course: CourseState, today: string): number {
  let sum = 0
  let first: string | null = null
  for (let i = 27; i >= 0; i--) {
    const k = addDays(today, -i)
    const d = course.days[k]
    if (d && (d.newLearned || d.reviews)) first ??= k
    if (d) sum += d.newLearned
  }
  if (!first) return 0
  const span = diffDays(today, first) + 1
  return sum / Math.max(span, 7)
}

export interface Forecast {
  target: number
  current: number
  pacePerDay: number
  planPerDay: number
  daysAtPace: number | null
  daysAtPlan: number
  dateAtPace: string | null
  dateAtPlan: string
  /** per day needed to reach the target by the planned date */
  neededPerDay: number | null
}

export function forecast(course: CourseState, profile: Profile, learnedWords: number, today: string, target?: number): Forecast {
  const t = target ?? CEFR_VOCAB[profile.targetLevel]
  const remaining = Math.max(0, t - learnedWords)
  const pace = recentPace(course, today)
  // the plan learns `dailyNew` per study day, `weeklyDays` days a week
  const plan = (profile.dailyNew * profile.weeklyDays) / 7
  const daysAtPace = pace > 0 ? Math.ceil(remaining / pace) : null
  const daysAtPlan = plan > 0 ? Math.ceil(remaining / plan) : 0
  let needed: number | null = null
  if (profile.targetDate) {
    const left = diffDays(profile.targetDate, today)
    needed = left > 0 ? Math.ceil((remaining / left) * (7 / profile.weeklyDays)) : null
  }
  return {
    target: t,
    current: learnedWords,
    pacePerDay: pace,
    planPerDay: plan,
    daysAtPace,
    daysAtPlan,
    dateAtPace: daysAtPace !== null ? addDays(today, daysAtPace) : null,
    dateAtPlan: addDays(today, daysAtPlan),
    neededPerDay: needed,
  }
}

/** Estimated vocabulary: learned items plus the assumed base of the self-reported starting level */
export function levelProgress(profile: Profile, learnedWords: number): { from: CEFR; to: CEFR; value: number; base: number } {
  const order: CEFR[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
  const startIdx = order.indexOf(profile.level)
  const base = startIdx > 0 ? CEFR_VOCAB[order[startIdx - 1]] : 0
  const target = CEFR_VOCAB[profile.targetLevel]
  const value = Math.min(1, (base + learnedWords) / target)
  return { from: profile.level, to: profile.targetLevel, value, base }
}

// ───────────────────────── milestones ─────────────────────────

export interface MilestoneDef {
  id: string
  title: string
  text: string
  reached: (s: Snapshot, stages: StageStatus[]) => boolean
}

export const MILESTONES: MilestoneDef[] = [
  { id: 'first', title: 'Der erste Schritt', text: 'Deine erste Lerneinheit ist geschafft.', reached: (s) => s.learned >= 1 },
  ...[25, 50, 100, 200, 500, 1000].map((n) => ({
    id: `words-${n}`,
    title: `${n} Einträge gelernt`,
    text: `Dein Wortschatz umfasst jetzt ${n} gelernte Einträge.`,
    reached: (s: Snapshot) => s.learned >= n,
  })),
  ...[10, 50, 100].map((n) => ({
    id: `mastered-${n}`,
    title: `${n} sicher beherrscht`,
    text: `${n} Einträge sitzen so fest, dass sie nur noch selten wiederholt werden müssen.`,
    reached: (s: Snapshot) => s.mastered >= n,
  })),
  ...[3, 7, 30, 100].map((n) => ({
    id: `streak-${n}`,
    title: `${n} Tage in Folge`,
    text: `Du hast an ${n} Tagen hintereinander gelernt.`,
    reached: (s: Snapshot) => s.streak >= n,
  })),
  ...[2, 3, 4].map((n) => ({
    id: `stage-${n}`,
    title: `Stufe ${n} erreicht`,
    text: `Freigeschaltet durch deinen Lernstand: ${STAGES[n - 1].title}.`,
    reached: (_s: Snapshot, st: StageStatus[]) => st[n - 1].unlocked && !st[n - 1].manual,
  })),
]

export function newMilestones(course: CourseState, s: Snapshot, stages: StageStatus[]): MilestoneDef[] {
  const have = new Set(course.milestones.map((m) => m.id))
  return MILESTONES.filter((m) => !have.has(m.id) && m.reached(s, stages))
}

// ───────────────────────── history series ─────────────────────────

export interface DayPoint {
  key: string
  date: Date
  newLearned: number
  reviews: number
  correct: number
  wrong: number
  seconds: number
}

export function daySeries(course: CourseState, today: string, n: number): DayPoint[] {
  const out: DayPoint[] = []
  for (let i = n - 1; i >= 0; i--) {
    const k = addDays(today, -i)
    const d = course.days[k]
    out.push({
      key: k,
      date: parseDayKey(k),
      newLearned: d?.newLearned ?? 0,
      reviews: d?.reviews ?? 0,
      correct: d?.correct ?? 0,
      wrong: d?.wrong ?? 0,
      seconds: d?.seconds ?? 0,
    })
  }
  return out
}

/** cumulative learned / mastered items over time, reconstructed from introduction dates and logs */
export function growthSeries(course: CourseState, today: string, n: number): { key: string; learned: number; mastered: number }[] {
  const intro = Object.values(course.progress)
    .filter(isLearned)
    .map((p) => dayKey(new Date(p.introducedAt)))
    .sort()
  // a mastered item is counted from its last review day (approximation from the current state)
  const mast = Object.values(course.progress)
    .filter(isMastered)
    .map((p) => dayKey(new Date(p.lastReview!)))
    .sort()
  const out = []
  let a = 0
  let b = 0
  const startKey = addDays(today, -(n - 1))
  while (a < intro.length && intro[a] < startKey) a++
  while (b < mast.length && mast[b] < startKey) b++
  for (let i = n - 1; i >= 0; i--) {
    const k = addDays(today, -i)
    while (a < intro.length && intro[a] <= k) a++
    while (b < mast.length && mast[b] <= k) b++
    out.push({ key: k, learned: a, mastered: b })
  }
  return out
}
