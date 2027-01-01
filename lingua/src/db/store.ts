// Central app state (Zustand) persisted to IndexedDB.
// Writes are debounced and flushed when the page is hidden, so no answer is lost on reload.
// The data layer is a single document (AppData); a later cloud sync can replicate it as-is.

import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { dayKey } from '../lib/dates'
import { kv } from '../lib/idb'
import { uid } from '../lib/id'
import { newProgress, review } from '../domain/srs'
import { allItems, displayTerm } from '../domain/course'
import { normalize } from '../domain/evaluate'
import type { AppData, CourseState, DayStat, ExerciseType, ItemMeta, LangCode, LearnItem, Preferences, Profile, Rating } from '../domain/types'
import { MAX_LOGS, MAX_MISTAKES, STORAGE_KEY, emptyCourse, initialData, migrate } from './schema'

// ───────────────────────── storage with debounce ─────────────────────────

let pending: { key: string; value: string } | null = null
let timer: ReturnType<typeof setTimeout> | null = null
export let lastSaveError: string | null = null

async function flush() {
  if (!pending) return
  const p = pending
  pending = null
  try {
    await kv.set(p.key, p.value)
    lastSaveError = null
  } catch (e) {
    lastSaveError = e instanceof Error ? e.message : String(e)
    console.error('LINGUA: Speichern fehlgeschlagen', e)
  }
}

const storage: StateStorage = {
  getItem: (k) => kv.get(k),
  setItem: (k, v) => {
    pending = { key: k, value: v }
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, 300)
  },
  removeItem: (k) => kv.del(k),
}

if (typeof window !== 'undefined') {
  const now = () => void flush()
  window.addEventListener('pagehide', now)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && now())
}

export const flushNow = flush

// ───────────────────────── state & actions ─────────────────────────

export interface AnswerInput {
  itemId: string
  rating: Rating
  exercise: ExerciseType
  correct: boolean
  ms: number
  given?: string
  expected?: string
  /** answered inside a "mistakes" session → resolves open mistakes on success */
  resolvesMistakes?: boolean
}

export type DuplicateCheck = { exact: LearnItem | null; sameTerm: LearnItem[] }

interface Actions {
  completeOnboarding: (p: Profile) => void
  updateProfile: (p: Partial<Profile>) => void
  updatePrefs: (p: Partial<Preferences>) => void
  switchLanguage: (lang: LangCode) => void
  answer: (a: AnswerInput) => void
  markKnown: (itemId: string) => void
  addSeconds: (s: number) => void
  sessionDone: () => void
  logPractice: (correct: number, wrong: number) => void
  setMeta: (itemId: string, m: Partial<ItemMeta>) => void
  resetItem: (itemId: string) => void
  checkDuplicate: (term: string, translation: string, excludeId?: string) => DuplicateCheck
  saveCustomItem: (item: Omit<LearnItem, 'id' | 'lang' | 'custom' | 'createdAt'> & { id?: string }) => string
  deleteCustomItem: (id: string) => void
  createList: (name: string) => string
  renameList: (id: string, name: string) => void
  deleteList: (id: string) => void
  toggleInList: (listId: string, itemId: string) => void
  unlockStage: (stage: number) => void
  saveWriting: (promptId: string, text: string) => void
  recordMilestones: (ids: string[]) => void
  replaceAll: (d: AppData) => void
  resetAll: () => void
  resetCourse: () => void
}

export type Store = AppData & Actions & { hydrated: boolean }

const emptyDay = (): DayStat => ({ newLearned: 0, reviews: 0, correct: 0, wrong: 0, seconds: 0, sessions: 0 })

function withCourse(s: AppData, fn: (c: CourseState) => CourseState): Partial<AppData> {
  const lang = s.profile.targetLang
  const c = s.courses[lang] ?? emptyCourse(lang)
  return { courses: { ...s.courses, [lang]: fn(c) } }
}

function bumpDay(c: CourseState, f: (d: DayStat) => DayStat): CourseState {
  const k = dayKey()
  return { ...c, days: { ...c.days, [k]: f(c.days[k] ?? emptyDay()) } }
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...initialData(),
      hydrated: false,

      completeOnboarding: (p) =>
        set((s) => ({
          profile: p,
          onboarded: true,
          courses: s.courses[p.targetLang] ? s.courses : { ...s.courses, [p.targetLang]: emptyCourse(p.targetLang) },
        })),

      updateProfile: (p) =>
        set((s) => {
          const profile = { ...s.profile, ...p }
          const courses = s.courses[profile.targetLang] ? s.courses : { ...s.courses, [profile.targetLang]: emptyCourse(profile.targetLang) }
          return { profile, courses }
        }),

      updatePrefs: (p) => set((s) => ({ prefs: { ...s.prefs, ...p } })),

      switchLanguage: (lang) => get().updateProfile({ targetLang: lang }),

      answer: (a) =>
        set((s) =>
          withCourse(s, (c) => {
            const now = new Date()
            const prev = c.progress[a.itemId]
            const wasNew = !prev || prev.state === 'new'
            const base = prev ?? newProgress(a.itemId, now)
            const next = review(wasNew ? { ...base, introducedAt: now.toISOString() } : base, a.rating, now)
            let mistakes = c.mistakes
            if (!a.correct) {
              mistakes = [
                ...mistakes,
                { itemId: a.itemId, ts: now.toISOString(), exercise: a.exercise, given: a.given ?? '', expected: a.expected ?? '' },
              ].slice(-MAX_MISTAKES)
            } else if (a.resolvesMistakes) {
              mistakes = mistakes.map((m) => (m.itemId === a.itemId && !m.resolved ? { ...m, resolved: true } : m))
            }
            const logs = [...c.logs, { itemId: a.itemId, ts: now.toISOString(), rating: a.rating, exercise: wasNew ? ('intro' as const) : a.exercise, correct: a.correct, ms: a.ms }]
            const c2: CourseState = {
              ...c,
              progress: { ...c.progress, [a.itemId]: next },
              logs: logs.length > MAX_LOGS ? logs.slice(-MAX_LOGS) : logs,
              mistakes,
            }
            return bumpDay(c2, (d) => ({
              ...d,
              newLearned: d.newLearned + (wasNew && !a.itemId.includes(':g:') ? 1 : 0),
              reviews: d.reviews + (wasNew ? 0 : 1),
              correct: d.correct + (a.correct ? 1 : 0),
              wrong: d.wrong + (a.correct ? 0 : 1),
            }))
          }),
        ),

      markKnown: (itemId) =>
        set((s) =>
          withCourse(s, (c) => {
            const now = new Date()
            const p = { ...review(newProgress(itemId, now), 4, now), known: true }
            const c2 = {
              ...c,
              progress: { ...c.progress, [itemId]: p },
              logs: [...c.logs, { itemId, ts: now.toISOString(), rating: 4 as Rating, exercise: 'intro' as const, correct: true, ms: 0 }],
            }
            // already known: not a newly learned word, the daily goal stays open for a real new one
            return bumpDay(c2, (d) => ({ ...d, practice: (d.practice ?? 0) + 1 }))
          }),
        ),

      addSeconds: (sec) => set((s) => withCourse(s, (c) => bumpDay(c, (d) => ({ ...d, seconds: d.seconds + Math.round(sec) })))),

      logPractice: (correct, wrong) =>
        set((s) =>
          withCourse(s, (c) =>
            bumpDay(c, (d) => ({ ...d, practice: (d.practice ?? 0) + correct + wrong, correct: d.correct + correct, wrong: d.wrong + wrong, sessions: d.sessions + 1 })),
          ),
        ),

      sessionDone: () => set((s) => withCourse(s, (c) => bumpDay(c, (d) => ({ ...d, sessions: d.sessions + 1 })))),

      setMeta: (itemId, m) =>
        set((s) => withCourse(s, (c) => ({ ...c, meta: { ...c.meta, [itemId]: { ...c.meta[itemId], ...m } } }))),

      resetItem: (itemId) =>
        set((s) =>
          withCourse(s, (c) => {
            const progress = { ...c.progress }
            delete progress[itemId]
            return { ...c, progress }
          }),
        ),

      checkDuplicate: (term, translation, excludeId) => {
        const s = get()
        const c = s.courses[s.profile.targetLang] ?? emptyCourse(s.profile.targetLang)
        const nt = normalize(term)
        const ntr = normalize(translation)
        const same = allItems(c).filter((i) => i.id !== excludeId && (normalize(i.term) === nt || normalize(displayTerm(i)) === nt))
        const exact = same.find((i) => normalize(i.translation) === ntr || (i.alternatives ?? []).some((x) => normalize(x) === ntr)) ?? null
        return { exact, sameTerm: same }
      },

      saveCustomItem: (item) => {
        const s = get()
        const lang = s.profile.targetLang
        const id = item.id ?? uid(`${lang}:c:`)
        set((st) =>
          withCourse(st, (c) => {
            const existing = c.customItems.find((i) => i.id === id)
            const full: LearnItem = {
              ...existing,
              ...item,
              id,
              lang,
              custom: true,
              createdAt: existing?.createdAt ?? new Date().toISOString(),
            }
            const customItems = existing ? c.customItems.map((i) => (i.id === id ? full : i)) : [...c.customItems, full]
            return { ...c, customItems }
          }),
        )
        return id
      },

      deleteCustomItem: (id) =>
        set((s) =>
          withCourse(s, (c) => {
            const progress = { ...c.progress }
            delete progress[id]
            return {
              ...c,
              customItems: c.customItems.filter((i) => i.id !== id),
              progress,
              lists: c.lists.map((l) => ({ ...l, itemIds: l.itemIds.filter((x) => x !== id) })),
            }
          }),
        ),

      createList: (name) => {
        const id = uid('list:')
        set((s) => withCourse(s, (c) => ({ ...c, lists: [...c.lists, { id, name, itemIds: [], createdAt: new Date().toISOString() }] })))
        return id
      },
      renameList: (id, name) => set((s) => withCourse(s, (c) => ({ ...c, lists: c.lists.map((l) => (l.id === id ? { ...l, name } : l)) }))),
      deleteList: (id) => set((s) => withCourse(s, (c) => ({ ...c, lists: c.lists.filter((l) => l.id !== id) }))),
      toggleInList: (listId, itemId) =>
        set((s) =>
          withCourse(s, (c) => ({
            ...c,
            lists: c.lists.map((l) =>
              l.id !== listId ? l : { ...l, itemIds: l.itemIds.includes(itemId) ? l.itemIds.filter((x) => x !== itemId) : [...l.itemIds, itemId] },
            ),
          })),
        ),

      unlockStage: (stage) =>
        set((s) => withCourse(s, (c) => ({ ...c, manualUnlocks: [...new Set([...c.manualUnlocks, stage])] }))),

      saveWriting: (promptId, text) =>
        set((s) =>
          withCourse(s, (c) =>
            bumpDay({ ...c, writings: [...c.writings, { promptId, text, ts: new Date().toISOString() }] }, (d) => ({
              ...d,
              sessions: d.sessions + 1,
              practice: (d.practice ?? 0) + 1,
            })),
          ),
        ),

      recordMilestones: (ids) =>
        set((s) =>
          withCourse(s, (c) => ({ ...c, milestones: [...c.milestones, ...ids.map((id) => ({ id, reachedAt: new Date().toISOString() }))] })),
        ),

      replaceAll: (d) => set(() => ({ ...migrate(d) })),
      resetAll: () => set(() => ({ ...initialData() })),
      resetCourse: () => set((s) => ({ courses: { ...s.courses, [s.profile.targetLang]: emptyCourse(s.profile.targetLang) } })),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => storage),
      partialize: (s) => ({
        schemaVersion: s.schemaVersion,
        onboarded: s.onboarded,
        profile: s.profile,
        prefs: s.prefs,
        courses: s.courses,
        lastCompanionNote: s.lastCompanionNote,
      }),
      merge: (persisted, current) => ({ ...current, ...migrate(persisted) }),
      onRehydrateStorage: () => () => {
        useStore.setState({ hydrated: true })
      },
    },
  ),
)

/** current course (created lazily) */
export function useCourse(): CourseState {
  const lang = useStore((s) => s.profile.targetLang)
  const course = useStore((s) => s.courses[lang])
  return course ?? emptyCourse(lang)
}

export function exportData(): AppData {
  const s = useStore.getState()
  return migrate({ schemaVersion: s.schemaVersion, onboarded: s.onboarded, profile: s.profile, prefs: s.prefs, courses: s.courses })
}
