// Spaced repetition based on FSRS-4.5 (Free Spaced Repetition Scheduler, Jarrett Ye et al.).
//
// Every item has two memory variables:
//   stability S  – days until the recall probability drops to 90 %
//   difficulty D – 1 (easy) … 10 (hard), moves with every rating
// Retrievability after t days: R(t) = (1 + FACTOR · t / S) ^ DECAY
// The next interval is the time until R falls to the desired retention (default 0.9).
//
// Ratings: 1 Nicht gewusst (again), 2 Schwierig (hard), 3 Gewusst (good), 4 Sehr sicher (easy).
// New and forgotten items go through short in-session learning steps first; they are only
// scheduled in days once they were recalled.

import type { CardState, ItemProgress, Rating } from './types'

/** default FSRS-4.5 parameters, trained on a large population of reviews */
export const W = [
  0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587,
  0.2272, 2.8755,
]
/** short-term parameters (FSRS-5 defaults) for repetitions on the same day */
const SHORT_W17 = 0.51655
const SHORT_W18 = 0.6621
const DECAY = -0.5
const FACTOR = 19 / 81
export const DESIRED_RETENTION = 0.9
const MAX_INTERVAL = 3650
const MIN = 60_000
const DAY = 86_400_000

/** learning steps for new / lapsed items, in minutes */
const LEARNING_STEP_AGAIN = 2
const LEARNING_STEP_HARD = 8

/** stability (days) from which an item counts as "sicher beherrscht" */
export const MASTERED_STABILITY = 21
/** stability (days) from which an item counts as consolidated (used for stage unlocks) */
export const CONSOLIDATED_STABILITY = 4
/** lapses from which an item is considered problematic (leech) */
export const LEECH_LAPSES = 4

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0
  return Math.pow(1 + (FACTOR * Math.max(0, elapsedDays)) / stability, DECAY)
}

export function intervalFor(stability: number, retention = DESIRED_RETENTION): number {
  const i = (stability / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1)
  return clamp(Math.round(i), 1, MAX_INTERVAL)
}

const initStability = (g: Rating) => Math.max(W[g - 1], 0.1)
const initDifficulty = (g: Rating) => clamp(W[4] - (g - 3) * W[5], 1, 10)

function nextDifficulty(d: number, g: Rating): number {
  const next = d - W[6] * (g - 3)
  // mean reversion towards the initial difficulty of "good"
  return clamp(W[7] * initDifficulty(3) + (1 - W[7]) * next, 1, 10)
}

function recallStability(d: number, s: number, r: number, g: Rating): number {
  const hardPenalty = g === 2 ? W[15] : 1
  const easyBonus = g === 4 ? W[16] : 1
  return (
    s *
    (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - r) * W[10]) - 1) * hardPenalty * easyBonus)
  )
}

function forgetStability(d: number, s: number, r: number): number {
  const sf = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14])
  return Math.min(sf, s)
}

export function newProgress(itemId: string, now: Date): ItemProgress {
  return {
    itemId,
    state: 'new',
    stability: 0,
    difficulty: 0,
    due: now.toISOString(),
    introducedAt: now.toISOString(),
    reps: 0,
    lapses: 0,
    correct: 0,
    wrong: 0,
  }
}

/**
 * Applies a rating and returns the updated progress. Pure function.
 * `correct` is tracked separately from the rating (a "hard" answer is still correct).
 */
export function review(p: ItemProgress, g: Rating, now: Date): ItemProgress {
  const elapsed = p.lastReview ? (now.getTime() - new Date(p.lastReview).getTime()) / DAY : 0
  let { stability: s, difficulty: d } = p
  let state: CardState = p.state
  let lapses = p.lapses
  let due: Date

  if (p.state === 'new') {
    s = initStability(g)
    d = initDifficulty(g)
  } else {
    const r = retrievability(elapsed, s)
    d = nextDifficulty(d, g)
    if (elapsed < 1) {
      // same-day repetition: short-term stability update (FSRS-5 short-term formula)
      s = Math.max(s * Math.exp(SHORT_W17 * (g - 3 + SHORT_W18)), 0.1)
    } else if (g === 1) {
      s = forgetStability(d, s, r)
    } else {
      s = recallStability(d, s, r, g)
    }
  }

  if (g === 1) {
    if (p.state === 'review') lapses += 1
    state = p.state === 'new' || p.state === 'learning' ? 'learning' : 'relearning'
    due = new Date(now.getTime() + LEARNING_STEP_AGAIN * MIN)
  } else if (g === 2 && (p.state === 'new' || p.state === 'learning' || p.state === 'relearning')) {
    state = p.state === 'relearning' ? 'relearning' : 'learning'
    due = new Date(now.getTime() + LEARNING_STEP_HARD * MIN)
  } else {
    state = 'review'
    const ivl = intervalFor(s)
    due = new Date(now.getTime() + ivl * DAY)
  }

  const isCorrect = g >= 2
  return {
    ...p,
    state,
    stability: round(s),
    difficulty: round(d),
    due: due.toISOString(),
    lastReview: now.toISOString(),
    reps: p.reps + 1,
    lapses,
    correct: p.correct + (isCorrect ? 1 : 0),
    wrong: p.wrong + (isCorrect ? 0 : 1),
    lastRating: g,
  }
}

const round = (x: number) => Math.round(x * 1000) / 1000

/** Preview of the next interval per rating, as shown on the rating buttons */
export function previewIntervals(p: ItemProgress, now: Date): Record<Rating, string> {
  const out = {} as Record<Rating, string>
  for (const g of [1, 2, 3, 4] as Rating[]) {
    const n = review(p, g, now)
    out[g] = formatInterval(new Date(n.due).getTime() - now.getTime())
  }
  return out
}

export function formatInterval(ms: number): string {
  const min = Math.round(ms / MIN)
  if (min < 60) return `${Math.max(1, min)} Min.`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} Std.`
  const d = Math.round(ms / DAY)
  if (d < 31) return `${d} T.`
  if (d < 365) return `${Math.round(d / 30)} Mon.`
  return `${(d / 365).toFixed(1).replace('.', ',')} J.`
}

export type Mastery = 'new' | 'learning' | 'unsure' | 'solid' | 'mastered'

/** Human-friendly mastery level derived from the memory state */
export function mastery(p: ItemProgress | undefined): Mastery {
  if (!p || p.state === 'new') return 'new'
  if (p.state === 'learning' || p.state === 'relearning') return 'learning'
  if (p.stability >= MASTERED_STABILITY) return 'mastered'
  if (p.stability >= CONSOLIDATED_STABILITY && p.lapses < LEECH_LAPSES) return 'solid'
  return 'unsure'
}

export const MASTERY_LABEL: Record<Mastery, string> = {
  new: 'Neu',
  learning: 'In Lernphase',
  unsure: 'Unsicher',
  solid: 'Gefestigt',
  mastered: 'Sicher beherrscht',
}

export function isDue(p: ItemProgress, endOfToday: Date): boolean {
  return p.state !== 'new' && !!p.lastReview && new Date(p.due) <= endOfToday
}

export function isOverdue(p: ItemProgress, startOfToday: Date): boolean {
  return p.state === 'review' && new Date(p.due) < startOfToday
}

export function currentRetrievability(p: ItemProgress, now: Date): number {
  if (!p.lastReview || p.state === 'new') return 0
  return retrievability((now.getTime() - new Date(p.lastReview).getTime()) / DAY, p.stability)
}
