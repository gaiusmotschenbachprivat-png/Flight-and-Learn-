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

const hasIDB = () => typeof indexedDB !== 'undefined'

export const kv = {
  async get(key: string): Promise<string | null> {
    if (!hasIDB()) return localStorage.getItem(key)
    try {
      return ((await tx('readonly', (s) => s.get(key))) as string | undefined) ?? null
    } catch {
      return localStorage.getItem(key)
    }
  },
  async set(key: string, value: string): Promise<void> {
    if (!hasIDB()) return localStorage.setItem(key, value)
    try {
      await tx('readwrite', (s) => s.put(value, key))
    } catch {
      localStorage.setItem(key, value)
    }
  },
  async del(key: string): Promise<void> {
    if (!hasIDB()) return localStorage.removeItem(key)
    try {
      await tx('readwrite', (s) => s.delete(key))
    } catch {
      localStorage.removeItem(key)
    }
  },
}
