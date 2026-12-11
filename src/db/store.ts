// App state: lock status, the decrypted database (in memory only while unlocked) and autosave.
import { create } from 'zustand'
import type { WealthDB } from './schema'
import { changePassphrase, createVault, hasVault, saveVault, unlockVault, writeSnapshot, type Session } from './persistence'

type Status = 'loading' | 'new' | 'locked' | 'unlocked' | 'error'

interface State {
  status: Status
  db: WealthDB | null
  error: string | null
  saving: boolean
  lastSavedAt: string | null
  saveError: string | null
  init: () => Promise<void>
  create: (passphrase: string, db: WealthDB) => Promise<void>
  unlock: (passphrase: string) => Promise<void>
  lock: () => void
  /** applies a change to a deep copy and schedules an encrypted save */
  update: (recipe: (draft: WealthDB) => void) => void
  /** replaces the whole database (restore, import) and saves immediately */
  replace: (db: WealthDB) => Promise<void>
  flush: () => Promise<void>
  changePassphrase: (next: string) => Promise<void>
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
        set({ status: (await hasVault()) ? 'locked' : 'new' })
      } catch (e) {
        console.error(e)
        set({ status: 'error', error: 'Der lokale Speicher (IndexedDB) ist in diesem Browser nicht verfügbar. Im privaten Modus funktioniert WEALTH nicht.' })
      }
    },
    async create(passphrase, db) {
      session = await createVault(passphrase, db)
      await writeSnapshot(session, db)
      set({ status: 'unlocked', db, lastSavedAt: new Date().toISOString() })
    },
    async unlock(passphrase) {
      const r = await unlockVault(passphrase)
      session = r.session
      set({ status: 'unlocked', db: r.db, error: null })
      void writeSnapshot(r.session, r.db)
    },
    lock() {
      if (pending) void persist()
      // give a pending save the chance to finish before dropping the key
      const s = session
      setTimeout(() => {
        if (session === s) session = null
      }, 1500)
      set({ status: 'locked', db: null })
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
    async changePassphrase(next) {
      const db = get().db
      if (!session || !db) return
      await get().flush()
      session = await changePassphrase(session, next, db)
    },
    async snapshot() {
      const db = get().db
      if (session && db) await writeSnapshot(session, db, 'manual')
    },
  }
})

/** Session accessor for restore-point reading (same key). */
export const currentSession = () => session

/** Convenience hook: the unlocked database (components below the lock screen only). */
export function useDB(): WealthDB {
  const db = useStore((s) => s.db)
  if (!db) throw new Error('Datenbank ist gesperrt.')
  return db
}

export const update = (recipe: (draft: WealthDB) => void) => useStore.getState().update(recipe)
