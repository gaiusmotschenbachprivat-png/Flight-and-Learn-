import type { AppData, CourseState, LangCode, Preferences, Profile } from '../domain/types'

export const SCHEMA_VERSION = 1
export const STORAGE_KEY = 'lingua-data'
/** caps keep the stored document small and fast to (de)serialize */
export const MAX_LOGS = 25_000
export const MAX_MISTAKES = 2_000

export const defaultProfile = (): Profile => ({
  name: '',
  nativeLang: 'de',
  targetLang: 'it',
  level: 'A1',
  targetLevel: 'B1',
  dailyNew: 10,
  dailyMinutes: 15,
  goal: 'Alltag & Reisen',
  targetDate: undefined,
  reminderEnabled: false,
  reminderTime: '19:00',
  weeklyDays: 5,
  monthlyWords: 200,
})

export const defaultPrefs = (): Preferences => ({
  theme: 'system',
  companion: true,
  speechRate: 0.9,
  autoplayAudio: true,
  lenientAccents: true,
})

export const emptyCourse = (lang: LangCode, now = new Date()): CourseState => ({
  lang,
  startedAt: now.toISOString(),
  progress: {},
  logs: [],
  mistakes: [],
  days: {},
  lists: [],
  meta: {},
  customItems: [],
  milestones: [],
  manualUnlocks: [],
  writings: [],
})

export const initialData = (): AppData => ({
  schemaVersion: SCHEMA_VERSION,
  onboarded: false,
  profile: defaultProfile(),
  prefs: defaultPrefs(),
  courses: {},
})

/** Upgrades older documents and fills missing fields so that the app never crashes on old data. */
export function migrate(raw: unknown): AppData {
  const base = initialData()
  if (!raw || typeof raw !== 'object') return base
  const d = raw as Partial<AppData>
  const courses: AppData['courses'] = {}
  for (const [lang, c] of Object.entries(d.courses ?? {})) {
    if (!c) continue
    courses[lang as LangCode] = { ...emptyCourse(lang as LangCode), ...c }
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    onboarded: !!d.onboarded,
    profile: { ...base.profile, ...(d.profile ?? {}) },
    prefs: { ...base.prefs, ...(d.prefs ?? {}) },
    courses,
    lastCompanionNote: d.lastCompanionNote,
  }
}

export interface ExportFile {
  app: 'LINGUA'
  exportedAt: string
  data: AppData
}

export function toExport(data: AppData): ExportFile {
  return { app: 'LINGUA', exportedAt: new Date().toISOString(), data }
}

/** Validates an imported backup. Throws a user-readable error when the file is unusable. */
export function parseImport(text: string): AppData {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('Die Datei ist kein gültiges JSON.')
  }
  const f = json as Partial<ExportFile>
  if (!f || f.app !== 'LINGUA' || !f.data) throw new Error('Das ist keine LINGUA-Sicherungsdatei.')
  const v = (f.data as AppData).schemaVersion
  if (typeof v === 'number' && v > SCHEMA_VERSION)
    throw new Error('Die Sicherung stammt aus einer neueren LINGUA-Version und kann hier nicht gelesen werden.')
  const courses = (f.data as AppData).courses
  if (courses && typeof courses !== 'object') throw new Error('Die Sicherung ist beschädigt (Kurse).')
  for (const c of Object.values(courses ?? {})) {
    if (c && (typeof c.progress !== 'object' || !Array.isArray(c.logs ?? [])))
      throw new Error('Die Sicherung ist beschädigt (Lernstand).')
  }
  return migrate(f.data)
}
