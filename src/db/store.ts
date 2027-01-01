// App state: startup status, the decrypted database in memory and autosave.
import { create } from 'zustand'
import type { Transaction, WealthDB } from './schema'
import { bookRecurring, dueRecurring } from '../domain/recurring'
import { createVault, openVault, saveVault, vaultMode, wipeAll, writeSnapshot, type Session } from './persistence'

type Status = 'loading' | 'new' | 'unlocked' | 'error'

interface State {
  status: Status
  db: WealthDB | null
  error: string | null
  saving: boolean
  lastSavedAt: string | null
  saveError: string | null
  init: () => Promise<void>
  create: (db: WealthDB) => Promise<void>
  /** applies a change to a deep copy and schedules an encrypted save */
  update: (recipe: (draft: WealthDB) => void) => void
  /** replaces the whole database (restore, import) and saves immediately */
  replace: (db: WealthDB) => Promise<void>
  flush: () => Promise<void>
  snapshot: () => Promise<void>
}

let session: Session | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let pending = false

export const useStore = create<State>((set, get) => {
  async function persist() {
    const db = get().db
    if (!session || !db) return
    pending = false
    set({ saving: true })
    try {
      const at = await saveVault(session, db)
      await writeSnapshot(session, db)
      set({ saving: false, lastSavedAt: at, saveError: null })
    } catch (e) {
      console.error(e)
      pending = true
      set({ saving: false, saveError: 'Speichern fehlgeschlagen – bitte nicht neu laden und eine Sicherung exportieren.' })
    }
  }
  function schedule() {
    pending = true
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => void persist(), 350)
  }
  return {
    status: 'loading',
    db: null,
    error: null,
    saving: false,
    lastSavedAt: null,
    saveError: null,
    async init() {
      try {
        const mode = await vaultMode()
        if (mode === 'password') {
          // data from the earlier password version: unreadable without the password → start fresh
          await wipeAll()
          return set({ status: 'new' })
        }
        if (mode === 'none') return set({ status: 'new' })
        const r = await openVault()
        session = r.session
        set({ status: 'unlocked', db: r.db, error: null })
        void writeSnapshot(r.session, r.db)
      } catch (e) {
        console.error(e)
        set({ status: 'error', error: e instanceof Error && e.message.startsWith('Die lokalen Daten') ? `${e.message} Bitte eine Sicherungsdatei wiederherstellen.` : 'Der lokale Speicher (IndexedDB) ist in diesem Browser nicht verfügbar. Im privaten Modus funktioniert WEALTH nicht.' })
      }
    },
    async create(db) {
      session = await createVault(db)
      await writeSnapshot(session, db)
      set({ status: 'unlocked', db, lastSavedAt: new Date().toISOString() })
    },
    update(recipe) {
      const db = get().db
      if (!db) return
      const next = structuredClone(db)
      recipe(next)
      next.updatedAt = new Date().toISOString()
      set({ db: next })
      schedule()
    },
    async replace(db) {
      db.updatedAt = new Date().toISOString()
      set({ db })
      await persist()
    },
    async flush() {
      if (timer) clearTimeout(timer)
      if (pending) await persist()
    },
    async snapshot() {
      const db = get().db
      if (session && db) await writeSnapshot(session, db, 'manual')
    },
  }
})

/** Session accessor for restore-point reading (same key). */
export const currentSession = () => session

/** Convenience hook: the loaded database (components below the start screen only). */
export function useDB(): WealthDB {
  const db = useStore((s) => s.db)
  if (!db) throw new Error('Datenbank nicht geladen.')
  return db
}

export const update = (recipe: (draft: WealthDB) => void) => useStore.getState().update(recipe)

/** Books due monthly fixed costs (rent, subscriptions …). Returns what was booked. */
export function runRecurring(): Transaction[] {
  const db = useStore.getState().db
  if (!db || dueRecurring(db).length === 0) return []
  let made: Transaction[] = []
  update((d) => void (made = bookRecurring(d)))
  return made
}
