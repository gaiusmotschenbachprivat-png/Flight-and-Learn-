// Language registry. Adding a language = adding a pack here (content/<code>/…).
// Languages without a pack can still be studied with self-added vocabulary.

import type { CEFR, LangCode, LanguagePack, LearnItem, SituationId, TopicId } from '../domain/types'
import { WORDS } from './it/words'
import { buildVocabulary } from './it/vocab'
import { IDIOMS, PHRASES, SENTENCES } from './it/phrases'
import { GRAMMAR } from './it/grammar'
import { DIALOGUES, QUESTIONS, WRITING } from './it/practice'

export interface LanguageInfo {
  code: LangCode
  name: string
  native: string
  /** BCP-47 tag for speech synthesis */
  speech: string
  /** ISO flag-free monogram for the UI */
  mono: string
}

export const LANGUAGES: Record<LangCode, LanguageInfo> = {
  it: { code: 'it', name: 'Italienisch', native: 'Italiano', speech: 'it-IT', mono: 'It' },
  fr: { code: 'fr', name: 'Französisch', native: 'Français', speech: 'fr-FR', mono: 'Fr' },
  en: { code: 'en', name: 'Englisch', native: 'English', speech: 'en-GB', mono: 'En' },
  es: { code: 'es', name: 'Spanisch', native: 'Español', speech: 'es-ES', mono: 'Es' },
  de: { code: 'de', name: 'Deutsch', native: 'Deutsch', speech: 'de-DE', mono: 'De' },
  pt: { code: 'pt', name: 'Portugiesisch', native: 'Português', speech: 'pt-PT', mono: 'Pt' },
}

export const LANGUAGE_ORDER: LangCode[] = ['it', 'fr', 'es', 'en', 'pt', 'de']

/** Native languages for which translations exist. Course content is written for German speakers. */
export const SUPPORTED_NATIVE: LangCode[] = ['de']

function resolveComponents(items: LearnItem[]): LearnItem[] {
  const ids = new Set(items.map((i) => i.id))
  return items.map((i) =>
    i.components
      ? {
          ...i,
          components: i.components
            .map((c) => (ids.has(c) ? c : ['p', 'i', 's'].map((k) => c.replace(':w:', `:${k}:`)).find((x) => ids.has(x))))
            .filter((c): c is string => !!c),
        }
      : i,
  )
}

const itItems = resolveComponents([...WORDS, ...buildVocabulary(WORDS), ...PHRASES, ...IDIOMS, ...SENTENCES])

const PACKS: Partial<Record<LangCode, LanguagePack>> = {
  it: { lang: 'it', items: itItems, grammar: GRAMMAR, dialogues: DIALOGUES, questions: QUESTIONS, writing: WRITING },
}

const EMPTY = (lang: LangCode): LanguagePack => ({ lang, items: [], grammar: [], dialogues: [], questions: [], writing: [] })

export function getPack(lang: LangCode): LanguagePack {
  return PACKS[lang] ?? EMPTY(lang)
}

export function hasCourse(lang: LangCode): boolean {
  return !!PACKS[lang]?.items.length
}

/** Rough CEFR vocabulary sizes (receptive). Orientation values only – research ranges vary widely. */
export const CEFR_VOCAB: Record<CEFR, number> = {
  A1: 500,
  A2: 1000,
  B1: 2000,
  B2: 4000,
  C1: 8000,
  C2: 16000,
}

export const TOPIC_LABEL: Record<TopicId, string> = {
  basics: 'Grundlagen',
  people: 'Menschen & Familie',
  food: 'Essen & Trinken',
  home: 'Zuhause',
  city: 'Stadt & Orientierung',
  travel: 'Reisen',
  time: 'Zeit',
  work: 'Beruf',
  study: 'Studium & Lernen',
  leisure: 'Freizeit',
  body: 'Körper & Gesundheit',
  nature: 'Natur & Wetter',
  shopping: 'Einkaufen',
  feelings: 'Gefühle',
  communication: 'Kommunikation',
}

export const SITUATION_LABEL: Record<SituationId, string> = {
  restaurant: 'Restaurant & Bar',
  hotel: 'Hotel',
  shopping: 'Einkaufen',
  travel: 'Reisen',
  university: 'Universität',
  work: 'Beruf',
  family: 'Familie',
  leisure: 'Freizeit',
  conversation: 'Gespräche',
  phone: 'Telefonieren',
}

export const POS_LABEL: Record<string, string> = {
  noun: 'Nomen',
  verb: 'Verb',
  adj: 'Adjektiv',
  adv: 'Adverb',
  prep: 'Präposition',
  pron: 'Pronomen',
  conj: 'Konjunktion',
  num: 'Zahlwort',
  interj: 'Ausruf',
  expr: 'Ausdruck',
}

export const KIND_LABEL = {
  word: 'Vokabel',
  phrase: 'Wortgruppe',
  idiom: 'Redewendung',
  sentence: 'Satz',
} as const
