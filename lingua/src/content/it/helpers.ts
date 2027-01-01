import type { CEFR, Gender, LearnItem, PartOfSpeech, TopicId, WordForm } from '../../domain/types'

export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

type Extra = Partial<Pick<LearnItem, 'alternatives' | 'termAlternatives' | 'grammarNote' | 'irregular' | 'forms' | 'situation'>>

const PERSONS = ['io', 'tu', 'lui/lei', 'noi', 'voi', 'loro']

/** noun with definite article */
export function noun(
  term: string,
  article: string,
  translation: string,
  plural: string | null,
  gender: Gender,
  pronunciation: string,
  topic: TopicId,
  level: CEFR,
  example: string,
  exampleTranslation: string,
  extra: Extra = {},
): LearnItem {
  return {
    id: `it:w:${slug(term)}`,
    lang: 'it',
    kind: 'word',
    pos: 'noun',
    term,
    article,
    translation,
    plural: plural ?? undefined,
    gender,
    pronunciation,
    topic,
    level,
    example,
    exampleTranslation,
    ...extra,
  }
}

/** verb with presente conjugation given as "a, b, c, d, e, f" */
export function verb(
  term: string,
  translation: string,
  pronunciation: string,
  presente: string,
  topic: TopicId,
  level: CEFR,
  example: string,
  exampleTranslation: string,
  extra: Extra = {},
): LearnItem {
  const forms: WordForm[] = presente.split(',').map((v, i) => ({ label: PERSONS[i], value: v.trim() }))
  return {
    id: `it:w:${slug(term)}`,
    lang: 'it',
    kind: 'word',
    pos: 'verb',
    term,
    translation,
    pronunciation,
    forms,
    topic,
    level,
    example,
    exampleTranslation,
    ...extra,
  }
}

/** any other word class */
export function word(
  pos: PartOfSpeech,
  term: string,
  translation: string,
  pronunciation: string,
  topic: TopicId,
  level: CEFR,
  example: string,
  exampleTranslation: string,
  extra: Extra = {},
): LearnItem {
  return {
    id: `it:w:${slug(term)}`,
    lang: 'it',
    kind: 'word',
    pos,
    term,
    translation,
    pronunciation,
    topic,
    level,
    example,
    exampleTranslation,
    ...extra,
  }
}

/** adjective with its four forms "m.sg, f.sg, m.pl, f.pl" */
export function adj(
  term: string,
  translation: string,
  pronunciation: string,
  formsList: string,
  topic: TopicId,
  level: CEFR,
  example: string,
  exampleTranslation: string,
  extra: Extra = {},
): LearnItem {
  const labels = ['m. Sg.', 'f. Sg.', 'm. Pl.', 'f. Pl.']
  const vals = formsList.split(',').map((s) => s.trim())
  const forms = vals.map((v, i) => ({ label: labels[i], value: v }))
  return { ...word('adj', term, translation, pronunciation, topic, level, example, exampleTranslation, extra), forms }
}
