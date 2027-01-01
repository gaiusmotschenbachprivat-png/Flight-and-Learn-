// LINGUA domain model. Everything the app persists is described here.
// Content (LearnItem, GrammarTopic, Dialogue, …) is static per language pack plus the
// user's own custom items; learning state (ItemProgress, ReviewLog, …) lives per course.

export type LangCode = 'it' | 'fr' | 'en' | 'es' | 'de' | 'pt'
export type CEFR = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'
export const CEFR_LEVELS: CEFR[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

/** word = Vokabel, phrase = Wortgruppe, idiom = Redewendung, sentence = Satz */
export type ItemKind = 'word' | 'phrase' | 'idiom' | 'sentence'

export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adj'
  | 'adv'
  | 'prep'
  | 'pron'
  | 'conj'
  | 'num'
  | 'interj'
  | 'expr'

export type Gender = 'm' | 'f' | 'mf'

export type TopicId =
  | 'basics'
  | 'people'
  | 'food'
  | 'home'
  | 'city'
  | 'travel'
  | 'time'
  | 'work'
  | 'study'
  | 'leisure'
  | 'body'
  | 'nature'
  | 'shopping'
  | 'feelings'
  | 'communication'

export type SituationId =
  | 'restaurant'
  | 'hotel'
  | 'shopping'
  | 'travel'
  | 'university'
  | 'work'
  | 'family'
  | 'leisure'
  | 'conversation'
  | 'phone'

export interface WordForm {
  label: string
  value: string
}

export interface LearnItem {
  id: string
  lang: LangCode
  kind: ItemKind
  /** foreign-language term, without article for nouns (see `article`) */
  term: string
  /** German translation; nouns carry their German article ("die Pizza") */
  translation: string
  /** further accepted German answers */
  alternatives?: string[]
  /** further accepted foreign-language answers */
  termAlternatives?: string[]
  pronunciation?: string
  pos?: PartOfSpeech
  gender?: Gender
  /** definite article, e.g. "il", "la", "l'", "lo" */
  article?: string
  plural?: string
  irregular?: boolean
  /** conjugation / inflection table (e.g. presente) */
  forms?: WordForm[]
  example?: string
  exampleTranslation?: string
  grammarNote?: string
  level: CEFR
  topic: TopicId
  situation?: SituationId
  /** explanation of important structures (sentences, idioms) */
  explanation?: string
  /** typical situation the sentence is used in */
  context?: string
  /** ids of word items this phrase/sentence builds on */
  components?: string[]
  custom?: boolean
  createdAt?: string
}

/** FSRS card state */
export type CardState = 'new' | 'learning' | 'review' | 'relearning'

/** 1 = Nicht gewusst, 2 = Schwierig, 3 = Gewusst, 4 = Sehr sicher */
export type Rating = 1 | 2 | 3 | 4

export interface ItemProgress {
  itemId: string
  state: CardState
  /** FSRS stability in days (interval at which recall probability falls to 90 %) */
  stability: number
  /** FSRS difficulty 1..10 */
  difficulty: number
  /** ISO timestamp of the next due time */
  due: string
  lastReview?: string
  introducedAt: string
  reps: number
  lapses: number
  correct: number
  wrong: number
  lastRating?: Rating
  /** marked as "already known" at its introduction – does not count as a newly learned word */
  known?: boolean
}

export type ExerciseType =
  | 'intro'
  | 'flashcard'
  | 'translate' // B: de → foreign typed
  | 'reverse' // C: foreign → de typed
  | 'choice' // D: multiple choice
  | 'spelling' // E: dictation
  | 'cloze' // F: gap in sentence
  | 'order' // G: sentence building
  | 'active' // H: full sentence translation
  | 'listening' // I: listening comprehension
  | 'grammar' // J
  | 'free' // K: free recall question
  | 'dialogue'
  | 'question'
  | 'writing'

export interface ReviewLog {
  itemId: string
  ts: string
  rating: Rating
  exercise: ExerciseType
  correct: boolean
  ms: number
}

export interface Mistake {
  itemId: string
  ts: string
  exercise: ExerciseType
  given: string
  expected: string
  /** set once the item was answered correctly in a later mistakes session */
  resolved?: boolean
}

export interface DayStat {
  newLearned: number
  reviews: number
  correct: number
  wrong: number
  seconds: number
  sessions: number
  /** answers in dialogues, questions and writing tasks */
  practice?: number
}

export interface WordList {
  id: string
  name: string
  itemIds: string[]
  createdAt: string
}

export interface ItemMeta {
  favorite?: boolean
  /** manually marked as problematic */
  flagged?: boolean
  note?: string
  /** additional answers the user wants accepted for a built-in item */
  alternatives?: string[]
}

export interface GrammarExercise {
  id: string
  prompt: string
  /** shown below the prompt, e.g. "(mangiare, io)" */
  hint?: string
  answer: string
  alternatives?: string[]
  explanation: string
}

export interface GrammarTopic {
  id: string
  lang: LangCode
  title: string
  level: CEFR
  summary: string
  /** short rules / tables shown before the exercises */
  rules: { title: string; body: string }[]
  exercises: GrammarExercise[]
}

export interface DialogueLine {
  speaker: string
  text: string
  translation: string
  /** if set, the user must supply this part of `text` */
  gap?: { answer: string; alternatives?: string[] }
}

export interface Dialogue {
  id: string
  lang: LangCode
  title: string
  situation: SituationId
  level: CEFR
  intro: string
  lines: DialogueLine[]
}

export interface QuestionPrompt {
  id: string
  lang: LangCode
  level: CEFR
  question: string
  translation: string
  /** accepted answers as patterns; `*` stands for any free text (a name, a city …) */
  accept: string[]
  model: string
  modelTranslation: string
}

export interface WritingPrompt {
  id: string
  lang: LangCode
  level: CEFR
  title: string
  task: string
  /** words the text should contain (lemmas), used for feedback */
  suggested: string[]
  model: string
  modelTranslation: string
  minWords: number
}

export interface LanguagePack {
  lang: LangCode
  items: LearnItem[]
  grammar: GrammarTopic[]
  dialogues: Dialogue[]
  questions: QuestionPrompt[]
  writing: WritingPrompt[]
}

export interface Milestone {
  id: string
  reachedAt: string
}

export interface CourseState {
  lang: LangCode
  startedAt: string
  progress: Record<string, ItemProgress>
  logs: ReviewLog[]
  mistakes: Mistake[]
  days: Record<string, DayStat>
  lists: WordList[]
  meta: Record<string, ItemMeta>
  customItems: LearnItem[]
  milestones: Milestone[]
  /** stages the user opened manually before meeting the requirements */
  manualUnlocks: number[]
  /** finished writing tasks (self-assessed) */
  writings: { promptId: string; text: string; ts: string }[]
}

export type ThemePref = 'system' | 'light' | 'dark'

export interface Profile {
  name: string
  nativeLang: LangCode
  targetLang: LangCode
  level: CEFR
  targetLevel: CEFR
  dailyNew: number
  dailyMinutes: number
  goal: string
  targetDate?: string
  reminderEnabled: boolean
  reminderTime: string
  weeklyDays: number
  monthlyWords: number
}

export interface Preferences {
  theme: ThemePref
  companion: boolean
  speechRate: number
  autoplayAudio: boolean
  /** accept answers without accents as correct (still shown as hint) */
  lenientAccents: boolean
}

export interface AppData {
  schemaVersion: number
  onboarded: boolean
  profile: Profile
  prefs: Preferences
  courses: Partial<Record<LangCode, CourseState>>
  lastCompanionNote?: string
}
