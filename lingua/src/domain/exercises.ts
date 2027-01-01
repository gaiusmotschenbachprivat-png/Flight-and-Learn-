// Exercise generation. Each exercise is a plain description; the UI renders it and the
// evaluation functions in evaluate.ts grade it.

import { acceptedTerms, displayTerm } from './course'
import { normalize, sentenceTokens, stripAccents } from './evaluate'
import { mastery } from './srs'
import type { ExerciseType, GrammarExercise, ItemProgress, LearnItem } from './types'

export type Exercise =
  | { type: 'intro'; item: LearnItem }
  | { type: 'flashcard'; item: LearnItem }
  | { type: 'choice'; item: LearnItem; direction: 'f2n' | 'n2f'; options: string[]; answer: string }
  | { type: 'listening'; item: LearnItem; options: string[]; answer: string }
  | { type: 'translate'; item: LearnItem }
  | { type: 'reverse'; item: LearnItem }
  | { type: 'spelling'; item: LearnItem }
  | { type: 'cloze'; item: LearnItem; before: string; after: string; answer: string; sentence: string; translation: string }
  | { type: 'order'; item: LearnItem; tokens: string[]; solution: string[]; translation: string; source: string }
  | { type: 'active'; item: LearnItem }
  | { type: 'free'; item: LearnItem; question: string; answers: string[]; explanation: string }
  | { type: 'grammar'; topicId: string; topicTitle: string; exercise: GrammarExercise }

export const EXERCISE_LABEL: Record<ExerciseType, string> = {
  intro: 'Neu',
  flashcard: 'Karteikarte',
  translate: 'Übersetzung',
  reverse: 'Rückübersetzung',
  choice: 'Auswahl',
  spelling: 'Rechtschreibung',
  cloze: 'Lückentext',
  order: 'Satzbau',
  active: 'Aktive Übersetzung',
  listening: 'Hörverständnis',
  grammar: 'Grammatik',
  free: 'Freie Abfrage',
  dialogue: 'Dialog',
  question: 'Frage & Antwort',
  writing: 'Freies Schreiben',
}

// ───────────────────────── randomness ─────────────────────────

export function shuffle<T>(a: T[], rnd = Math.random): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

const pick = <T>(a: T[], rnd = Math.random): T => a[Math.floor(rnd() * a.length)]

// ───────────────────────── builders ─────────────────────────

/** the German meaning shown as an answer option (first variant only, for readability) */
export const shortMeaning = (i: LearnItem) => (i.kind === 'word' ? i.translation.split(';')[0].trim() : i.translation)

function distractors(item: LearnItem, pool: LearnItem[], key: (i: LearnItem) => string, n = 3, rnd = Math.random): string[] {
  const own = normalize(key(item))
  const seen = new Set([own])
  const ranked = shuffle(
    pool.filter((p) => p.id !== item.id && p.kind === item.kind),
    rnd,
  ).sort((a, b) => score(b) - score(a))
  function score(p: LearnItem) {
    let s = 0
    if (p.pos && p.pos === item.pos) s += 2
    if (p.topic === item.topic) s += 1
    if (p.gender && p.gender === item.gender) s += 0.5
    return s + rnd() * 1.5
  }
  const out: string[] = []
  for (const p of ranked) {
    const v = key(p)
    const nv = normalize(v)
    if (seen.has(nv)) continue
    seen.add(nv)
    out.push(v)
    if (out.length === n) break
  }
  return out
}

export function choiceExercise(item: LearnItem, pool: LearnItem[], direction: 'f2n' | 'n2f', rnd = Math.random): Exercise {
  const key = direction === 'f2n' ? shortMeaning : displayTerm
  const answer = key(item)
  const options = shuffle([answer, ...distractors(item, pool, key, 3, rnd)], rnd)
  return { type: 'choice', item, direction, options, answer }
}

export function listeningExercise(item: LearnItem, pool: LearnItem[], rnd = Math.random): Exercise {
  const answer = shortMeaning(item)
  const options = shuffle([answer, ...distractors(item, pool, shortMeaning, 3, rnd)], rnd)
  return { type: 'listening', item, options, answer }
}

/** finds the item (or one of its forms) inside its example sentence */
export function clozeFor(item: LearnItem): Exercise | null {
  if (item.kind === 'word') {
    if (!item.example) return null
    const candidates = [item.term, ...(item.forms?.map((f) => f.value.split(' ').pop()!) ?? []), item.plural?.split(' ').pop() ?? '']
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
    const ex = item.example
    for (const c of candidates) {
      const re = new RegExp(`(^|[^\\p{L}])(${escapeRe(c)})(?=[^\\p{L}]|$)`, 'iu')
      const m = re.exec(ex)
      if (m) {
        const start = m.index + m[1].length
        const word = m[2]
        return {
          type: 'cloze',
          item,
          before: ex.slice(0, start),
          after: ex.slice(start + word.length),
          answer: word,
          sentence: ex,
          translation: item.exampleTranslation ?? '',
        }
      }
    }
    return null
  }
  // sentences / idioms / phrases: blank the longest content word
  const tokens = sentenceTokens(item.term)
  const content = tokens.filter((t) => stripAccents(t.toLowerCase()).replace(/[^a-z]/g, '').length >= 4)
  if (!content.length) return null
  const target = [...content].sort((a, b) => b.length - a.length)[0]
  const idx = item.term.indexOf(target)
  return {
    type: 'cloze',
    item,
    before: item.term.slice(0, idx),
    after: item.term.slice(idx + target.length),
    answer: target.replace(/[.,!?;:]+$/, ''),
    sentence: item.term,
    translation: item.translation,
  }
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function orderExercise(item: LearnItem, rnd = Math.random, useExample = false): Exercise | null {
  const source = useExample && item.kind === 'word' ? item.example : item.term
  const translation = useExample && item.kind === 'word' ? (item.exampleTranslation ?? '') : item.translation
  if (!source) return null
  const solution = sentenceTokens(source.replace(/^[–-]\s*/, ''))
  if (solution.length < 3 || solution.length > 12) return null
  let tokens = shuffle(solution, rnd)
  for (let i = 0; i < 5 && tokens.join(' ') === solution.join(' '); i++) tokens = shuffle(solution, rnd)
  return { type: 'order', item, tokens, solution, translation, source }
}

/** questions that need recall without options: forms, plurals, articles */
export function freeExercise(item: LearnItem, rnd = Math.random): Exercise | null {
  const opts: Exercise[] = []
  if (item.pos === 'verb' && item.forms?.length === 6) {
    const i = Math.floor(rnd() * 6)
    const f = item.forms[i]
    opts.push({
      type: 'free',
      item,
      question: `Wie lautet die Form von „${item.term}“ für „${f.label}“?`,
      answers: [f.value],
      explanation: `${item.term}: ${item.forms.map((x) => x.value).join(', ')}${item.irregular ? ' (unregelmäßig)' : ''}`,
    })
  }
  if (item.pos === 'noun' && item.plural && item.plural !== displayTerm(item)) {
    opts.push({
      type: 'free',
      item,
      question: `Wie lautet der Plural von „${displayTerm(item)}“ (mit Artikel)?`,
      answers: [item.plural],
      explanation: `${displayTerm(item)} → ${item.plural}`,
    })
  }
  if (item.pos === 'noun' && item.article) {
    opts.push({
      type: 'free',
      item,
      question: `Welcher bestimmte Artikel gehört zu „${item.term}“?`,
      answers: [item.article === "l'" ? "l'" : item.article],
      explanation: `${displayTerm(item)} – ${item.gender === 'f' ? 'feminin' : 'maskulin'}${item.grammarNote ? '. ' + item.grammarNote : ''}`,
    })
  }
  if (item.pos === 'adj' && item.forms?.length === 4 && item.forms[1].value !== item.forms[0].value) {
    opts.push({
      type: 'free',
      item,
      question: `Wie lautet die feminine Pluralform von „${item.term}“?`,
      answers: [item.forms[3].value],
      explanation: item.forms.map((f) => `${f.label} ${f.value}`).join(' · '),
    })
  }
  return opts.length ? pick(opts, rnd) : null
}

// ───────────────────────── adaptive choice ─────────────────────────

export interface ExerciseContext {
  pool: LearnItem[]
  tts: boolean
  /** stage 4 unlocked → more active production */
  active: boolean
  recentMistake: boolean
  rnd?: () => number
  /** restrict to these types (category training) */
  only?: ExerciseType[]
}

/** chooses a suitable exercise for an item given its memory state */
export function exerciseFor(item: LearnItem, p: ItemProgress | undefined, ctx: ExerciseContext): Exercise {
  const rnd = ctx.rnd ?? Math.random
  const m = mastery(p)
  const early = m === 'new' || m === 'learning' || m === 'unsure'
  let types: ExerciseType[]
  if (item.kind === 'word') {
    types = early
      ? ['choice', 'choice', 'flashcard', 'reverse', ...(ctx.tts ? (['listening'] as ExerciseType[]) : [])]
      : m === 'solid'
        ? ['reverse', 'translate', 'cloze', 'free', 'flashcard', ...(ctx.tts ? (['spelling'] as ExerciseType[]) : [])]
        : ['translate', 'translate', 'cloze', 'free', ...(ctx.tts ? (['spelling'] as ExerciseType[]) : [])]
    if (ctx.recentMistake) types = ['translate', 'reverse', 'cloze']
  } else if (item.kind === 'sentence') {
    types = early
      ? ['order', 'order', 'choice', ...(ctx.tts ? (['listening'] as ExerciseType[]) : [])]
      : ['active', 'cloze', 'order', ...(ctx.tts ? (['spelling', 'listening'] as ExerciseType[]) : []), ...(ctx.active ? (['active'] as ExerciseType[]) : [])]
  } else {
    // phrases and idioms
    types = early ? ['choice', 'flashcard', 'order', 'reverse'] : ['translate', 'reverse', 'cloze', 'order', ...(ctx.active ? (['translate'] as ExerciseType[]) : [])]
  }
  if (ctx.only) {
    const allowed = types.filter((t) => ctx.only!.includes(t))
    types = allowed.length ? allowed : ctx.only.filter((t) => t !== 'listening' && t !== 'spelling' ? true : ctx.tts)
  }
  for (const t of shuffle(types, rnd)) {
    const ex = build(item, t, ctx, rnd)
    if (ex) return ex
  }
  return build(item, 'flashcard', ctx, rnd)!
}

export function build(item: LearnItem, t: ExerciseType, ctx: ExerciseContext, rnd = Math.random): Exercise | null {
  switch (t) {
    case 'choice':
      return ctx.pool.filter((p) => p.kind === item.kind).length >= 4 ? choiceExercise(item, ctx.pool, rnd() < 0.6 ? 'f2n' : 'n2f', rnd) : null
    case 'listening':
      return ctx.tts && ctx.pool.filter((p) => p.kind === item.kind).length >= 4 ? listeningExercise(item, ctx.pool, rnd) : null
    case 'flashcard':
      return { type: 'flashcard', item }
    case 'translate':
      return { type: 'translate', item }
    case 'reverse':
      return { type: 'reverse', item }
    case 'spelling':
      return ctx.tts ? { type: 'spelling', item } : null
    case 'cloze':
      return clozeFor(item)
    case 'order':
      return orderExercise(item, rnd, item.kind === 'word')
    case 'active':
      return item.kind === 'word' ? null : { type: 'active', item }
    case 'free':
      return freeExercise(item, rnd)
    default:
      return null
  }
}

export { acceptedTerms }
