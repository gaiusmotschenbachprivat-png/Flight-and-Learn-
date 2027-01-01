// Minimal key-value storage on IndexedDB (more robust and larger than localStorage).
// Falls back to localStorage when IndexedDB is unavailable (e.g. some private modes).

const DB = 'lingua'
const STORE = 'kv'

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode)
        const req = fn(t.objectStore(STORE))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      }),
  )
}

const hasIDB = () => {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null
  } catch {
    return false
  }
}

/** localStorage that never throws (blocked in some sandboxes); falls back to memory */
const memory = new Map<string, string>()
export const safeLocal = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key)
    } catch {
      return memory.get(key) ?? null
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
    } catch {
      memory.set(key, value)
    }
  },
  del(key: string) {
    try {
      localStorage.removeItem(key)
    } catch {
      memory.delete(key)
    }
  },
}

export const kv = {
  async get(key: string): Promise<string | null> {
    if (!hasIDB()) return safeLocal.get(key)
    try {
      return ((await tx('readonly', (s) => s.get(key))) as string | undefined) ?? null
    } catch {
      return safeLocal.get(key)
    }
  },
  async set(key: string, value: string): Promise<void> {
    if (!hasIDB()) return safeLocal.set(key, value)
    try {
      await tx('readwrite', (s) => s.put(value, key))
    } catch {
      safeLocal.set(key, value)
    }
  },
  async del(key: string): Promise<void> {
    if (!hasIDB()) return safeLocal.del(key)
    try {
      await tx('readwrite', (s) => s.delete(key))
    } catch {
      safeLocal.del(key)
    }
  },
}
