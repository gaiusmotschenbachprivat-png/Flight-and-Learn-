// Encrypted persistence in IndexedDB: the vault (current data) plus automatic daily snapshots
// (restore points), and backup files for export/import.
// The data is encrypted with a random device key – there is no password anywhere.
// Vaults from the earlier password version cannot be read without that password and are discarded.
import { generateDeviceKey, open, seal, type Sealed } from '../lib/crypto'
import { idbDel, idbGet, idbKeys, idbSet, STORES } from '../lib/idb'
import { today } from '../lib/dates'
import { emptyDB } from './defaults'
import { DB_VERSION, type WealthDB } from './schema'

export interface VaultRecord {
  sealed: Sealed
  createdAt: string
  savedAt: string
}

export interface Session {
  key: CryptoKey
  salt: Uint8Array<ArrayBuffer>
  iter: number
  kdf: Sealed['kdf']
}

const VAULT_KEY = 'main'
const DEVICE_KEY = 'deviceKey'
const KEEP_DAILY = 30
const KEEP_MONTHLY = 36

export type VaultMode = 'none' | 'device' | 'password'

export async function vaultMode(): Promise<VaultMode> {
  const rec = await idbGet<VaultRecord>(STORES.vault, VAULT_KEY)
  if (!rec) return 'none'
  return rec.sealed.kdf === 'device' ? 'device' : 'password'
}

async function deviceSession(): Promise<Session> {
  let key = await idbGet<CryptoKey>(STORES.vault, DEVICE_KEY)
  if (!key) {
    key = await generateDeviceKey()
    await idbSet(STORES.vault, DEVICE_KEY, key)
  }
  return { key, salt: new Uint8Array(0), iter: 0, kdf: 'device' }
}

export async function createVault(db: WealthDB): Promise<Session> {
  const session = await deviceSession()
  await saveVault(session, db)
  return session
}

export async function openVault(): Promise<{ session: Session; db: WealthDB }> {
  const rec = await idbGet<VaultRecord>(STORES.vault, VAULT_KEY)
  if (!rec) throw new Error('Keine Daten vorhanden.')
  const session = await deviceSession()
  let data: WealthDB
  try {
    data = await open<WealthDB>(session.key, rec.sealed)
  } catch {
    throw new Error('Die lokalen Daten konnten nicht entschlüsselt werden.')
  }
  return { session, db: migrate(data) }
}

export async function saveVault(s: Session, db: WealthDB): Promise<string> {
  const now = new Date().toISOString()
  const sealed = await seal(s.key, s.salt, db, s.iter, s.kdf)
  const prev = await idbGet<VaultRecord>(STORES.vault, VAULT_KEY)
  await idbSet(STORES.vault, VAULT_KEY, { sealed, createdAt: prev?.createdAt ?? now, savedAt: now } satisfies VaultRecord)
  return now
}

// ---- restore points -------------------------------------------------------------------------
export interface SnapshotInfo {
  id: string
  date: string
  savedAt: string
  kind: 'auto' | 'manual'
}

interface SnapshotRecord {
  sealed: Sealed
  savedAt: string
  kind: 'auto' | 'manual'
}

/** One automatic snapshot per day (first save of the day wins), plus manual ones. */
export async function writeSnapshot(s: Session, db: WealthDB, kind: 'auto' | 'manual' = 'auto'): Promise<void> {
  const id = kind === 'auto' ? `auto-${today()}` : `manual-${new Date().toISOString()}`
  if (kind === 'auto' && (await idbGet(STORES.snapshots, id))) return
  const sealed = await seal(s.key, s.salt, db, s.iter, s.kdf)
  await idbSet(STORES.snapshots, id, { sealed, savedAt: new Date().toISOString(), kind } satisfies SnapshotRecord)
  await pruneSnapshots()
}

async function pruneSnapshots() {
  const keys = (await idbKeys(STORES.snapshots)).filter((k) => k.startsWith('auto-')).sort().reverse()
  const keepMonthly = new Set<string>()
  const keep = new Set(keys.slice(0, KEEP_DAILY))
  for (const k of keys) {
    const month = k.slice(5, 12)
    if (!keepMonthly.has(month) && keepMonthly.size < KEEP_MONTHLY) {
      keepMonthly.add(month)
      keep.add(k)
    }
  }
  for (const k of keys) if (!keep.has(k)) await idbDel(STORES.snapshots, k)
}

export async function listSnapshots(): Promise<SnapshotInfo[]> {
  const keys = await idbKeys(STORES.snapshots)
  const out: SnapshotInfo[] = []
  for (const id of keys) {
    const r = await idbGet<SnapshotRecord>(STORES.snapshots, id)
    if (!r) continue
    out.push({ id, date: r.savedAt.slice(0, 10), savedAt: r.savedAt, kind: r.kind })
  }
  return out.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))
}

export async function readSnapshot(s: Session, id: string): Promise<WealthDB> {
  const r = await idbGet<SnapshotRecord>(STORES.snapshots, id)
  if (!r) throw new Error('Wiederherstellungspunkt nicht gefunden.')
  return migrate(await open<WealthDB>(s.key, r.sealed))
}

export const deleteSnapshot = (id: string) => idbDel(STORES.snapshots, id)

export async function wipeAll(): Promise<void> {
  await idbDel(STORES.vault, VAULT_KEY)
  await idbDel(STORES.vault, DEVICE_KEY)
  for (const id of await idbKeys(STORES.snapshots)) await idbDel(STORES.snapshots, id)
}

// ---- backup files ---------------------------------------------------------------------------
export interface BackupFile {
  format: 'wealth-backup'
  version: number
  createdAt: string
  encrypted: boolean
  data?: WealthDB
}

/** Backup file (plain JSON, no password). */
export async function makeBackup(db: WealthDB): Promise<Blob> {
  const file: BackupFile = { format: 'wealth-backup', version: DB_VERSION, createdAt: new Date().toISOString(), encrypted: false, data: db }
  return new Blob([JSON.stringify(file)], { type: 'application/json' })
}

export function parseBackupFile(text: string): BackupFile {
  let f: BackupFile
  try {
    f = JSON.parse(text)
  } catch {
    throw new Error('Die Datei ist keine gültige WEALTH-Sicherung.')
  }
  if (f?.format !== 'wealth-backup') throw new Error('Die Datei ist keine WEALTH-Sicherung.')
  if (f.encrypted) throw new Error('Diese Sicherung stammt aus der früheren Version mit Passwort und kann nicht geöffnet werden.')
  return f
}

export async function readBackup(f: BackupFile): Promise<WealthDB> {
  if (!f.data) throw new Error('Die Sicherung enthält keine Daten.')
  return migrate(f.data)
}

// ---- migration / validation -----------------------------------------------------------------
const ARRAY_KEYS = [
  'accounts',
  'anchors',
  'positions',
  'valuations',
  'transactions',
  'categories',
  'incomes',
  'fixedCosts',
  'budgets',
  'rules',
  'scenarios',
  'goals',
  'reserves',
  'reviews',
  'importProfiles',
] as const

/** Brings data of any older version to the current shape and validates the basics. */
export function migrate(raw: WealthDB): WealthDB {
  if (!raw || typeof raw !== 'object') throw new Error('Ungültige Daten.')
  const base = emptyDB(raw.createdAt)
  const db = { ...base, ...raw } as WealthDB
  for (const k of ARRAY_KEYS) if (!Array.isArray(db[k])) (db as unknown as Record<string, unknown>)[k] = []
  db.plan = { ...base.plan, ...(raw.plan ?? {}) }
  db.plan.bufferRule = { ...base.plan.bufferRule, ...(raw.plan?.bufferRule ?? {}) }
  db.plan.prestart = { ...base.plan.prestart, ...(raw.plan?.prestart ?? {}) }
  db.settings = { ...base.settings, ...(raw.settings ?? {}) }
  db.settings.basiszins = { ...base.settings.basiszins, ...(raw.settings?.basiszins ?? {}) }
  db.fi = { ...base.fi, ...(raw.fi ?? {}) }
  if (!db.categories.length) db.categories = base.categories
  db.version = DB_VERSION
  return db
}
