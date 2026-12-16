// Personal learning plan derived from the onboarding answers.

import { CEFR_VOCAB } from '../content'
import { addDays, dayKey, diffDays } from '../lib/dates'
import type { CEFR, Profile } from './types'

const ORDER: CEFR[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

/** seconds per new item (introduction + check) and per review – measured averages are similar */
const SEC_NEW = 25
const SEC_REVIEW = 8
/** after a few weeks reviews settle at roughly this multiple of the new items per day */
const REVIEW_FACTOR = 3

export interface Plan {
  startVocab: number
  targetVocab: number
  toLearn: number
  minutesPerDay: number
  reviewsPerDay: number
  daysNeeded: number
  eta: string
  /** set if a target date was given */
  feasible: boolean | null
  dailyNeededForDate: number | null
  suggestion: string | null
}

export function makePlan(p: Profile, today = dayKey()): Plan {
  const startIdx = ORDER.indexOf(p.level)
  const startVocab = startIdx > 0 ? CEFR_VOCAB[ORDER[startIdx - 1]] : 0
  const targetVocab = CEFR_VOCAB[p.targetLevel]
  const toLearn = Math.max(0, targetVocab - startVocab)
  const reviewsPerDay = p.dailyNew * REVIEW_FACTOR
  const minutesPerDay = Math.round((p.dailyNew * SEC_NEW + reviewsPerDay * SEC_REVIEW) / 60)
  const perCalendarDay = (p.dailyNew * p.weeklyDays) / 7
  const daysNeeded = perCalendarDay > 0 ? Math.ceil(toLearn / perCalendarDay) : 0
  const eta = addDays(today, daysNeeded)
  let feasible: boolean | null = null
  let dailyNeededForDate: number | null = null
  if (p.targetDate) {
    const left = diffDays(p.targetDate, today)
    if (left > 0) {
      dailyNeededForDate = Math.ceil((toLearn / left) * (7 / p.weeklyDays))
      feasible = dailyNeededForDate <= p.dailyNew
    } else feasible = false
  }
  let suggestion: string | null = null
  if (minutesPerDay > p.dailyMinutes * 1.25) {
    const fit = Math.max(3, Math.floor((p.dailyMinutes * 60) / (SEC_NEW + REVIEW_FACTOR * SEC_REVIEW)))
    suggestion = `Für ${p.dailyNew} neue Wörter täglich brauchst du mit Wiederholungen etwa ${minutesPerDay} Minuten. In ${p.dailyMinutes} Minuten passen ungefähr ${fit} neue Wörter.`
  } else if (feasible === false && dailyNeededForDate) {
    suggestion = `Bis zum Zieldatum wären etwa ${dailyNeededForDate} neue Wörter pro Lerntag nötig. Ein späteres Datum oder mehr Wörter pro Tag machen das Ziel realistisch.`
  }
  return { startVocab, targetVocab, toLearn, minutesPerDay, reviewsPerDay, daysNeeded, eta, feasible, dailyNeededForDate, suggestion }
}

export function levelsAbove(l: CEFR): CEFR[] {
  return ORDER.slice(ORDER.indexOf(l) + 1)
}

export const LEVEL_TEXT: Record<CEFR, string> = {
  A1: 'Einsteiger – einfache Wörter und Sätze',
  A2: 'Grundlagen – Alltag, einfache Gespräche',
  B1: 'Mittelstufe – zurechtkommen, Meinungen äußern',
  B2: 'Selbstständig – fließende Gespräche',
  C1: 'Fortgeschritten – komplexe Texte',
  C2: 'Nahezu muttersprachlich',
}
