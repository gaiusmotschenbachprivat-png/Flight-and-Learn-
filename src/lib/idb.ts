// Minimal promise wrapper around IndexedDB (one database, key-value stores).
const DB_NAME = 'wealth'
const DB_VER = 1
export const STORES = { vault: 'vault', snapshots: 'snapshots' } as const
type Store = (typeof STORES)[keyof typeof STORES]

let dbp: Promise<IDBDatabase> | null = null

function openDB(): Promise<IDBDatabase> {
  if (dbp) return dbp
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORES.vault)) db.createObjectStore(STORES.vault)
      if (!db.objectStoreNames.contains(STORES.snapshots)) db.createObjectStore(STORES.snapshots)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbp = null
      reject(req.error)
    }
  })
  return dbp
}

function tx<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode)
        const s = t.objectStore(store)
        const r = fn(s)
        let result: T
        if (r) r.onsuccess = () => (result = r.result)
        t.oncomplete = () => resolve(result)
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error ?? new Error('IndexedDB transaction aborted'))
      }),
  )
}

export const idbGet = <T>(store: Store, key: string) => tx<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>)
export const idbSet = (store: Store, key: string, value: unknown) => tx<IDBValidKey>(store, 'readwrite', (s) => s.put(value, key))
export const idbDel = (store: Store, key: string) => tx<undefined>(store, 'readwrite', (s) => s.delete(key))
export const idbKeys = (store: Store) => tx<IDBValidKey[]>(store, 'readonly', (s) => s.getAllKeys()).then((k) => k.map(String))
export const idbClear = (store: Store) => tx<undefined>(store, 'readwrite', (s) => s.clear())

/** Resets the cached connection (tests). */
export function _resetIDB() {
  dbp = null
}
