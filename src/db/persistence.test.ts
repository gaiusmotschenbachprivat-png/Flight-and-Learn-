// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { deriveKey, randomSalt, seal } from '../lib/crypto'
import { idbClear, idbGet, idbSet, STORES } from '../lib/idb'
import { initialDB } from './defaults'
import { createVault, makeBackup, openVault, parseBackupFile, readBackup, saveVault, vaultMode, listSnapshots } from './persistence'
import { useStore } from './store'

const sample = () => initialDB({ displayName: 'Test', date: '2026-12-11', giro: 550, trCash: 1150, trDepot: 0, deka: 350, currentAge: 21 })

beforeEach(async () => {
  await idbClear(STORES.vault)
  await idbClear(STORES.snapshots)
})

describe('device vault (no password)', () => {
  it('creates, saves and reopens without a password, encrypted at rest', async () => {
    expect(await vaultMode()).toBe('none')
    const db = sample()
    const s = await createVault(db)
    expect(await vaultMode()).toBe('device')
    const rec = await idbGet<{ sealed: { ct: string; kdf: string } }>(STORES.vault, 'main')
    expect(rec!.sealed.kdf).toBe('device')
    expect(rec!.sealed.ct).not.toContain('Test')
    db.settings.hideAmounts = true
    await saveVault(s, db)
    const r = await openVault()
    expect(r.db.settings.hideAmounts).toBe(true)
    expect(r.db.accounts.length).toBe(db.accounts.length)
  })

  it('discards unreadable data from the earlier password version and starts fresh, no password asked', async () => {
    const db = sample()
    const salt = randomSalt()
    const key = await deriveKey('altes-passwort-123', salt, 1000)
    const sealed = await seal(key, salt, db, 1000)
    await idbSet(STORES.vault, 'main', { sealed, createdAt: 'x', savedAt: 'x' })
    await idbSet(STORES.snapshots, 'auto-2026-12-10', { sealed, savedAt: '2026-12-10T10:00:00Z', kind: 'auto' })
    expect(await vaultMode()).toBe('password')
    await useStore.getState().init()
    expect(useStore.getState().status).toBe('new')
    expect(await vaultMode()).toBe('none')
    expect(await listSnapshots()).toEqual([])
    await useStore.getState().create(sample())
    expect(useStore.getState().status).toBe('unlocked')
    await useStore.getState().init()
    expect(useStore.getState().status).toBe('unlocked')
  })

  it('backup files are plain JSON without password; old encrypted ones are rejected clearly', async () => {
    const db = sample()
    const f = parseBackupFile(await (await makeBackup(db)).text())
    expect(f.encrypted).toBe(false)
    expect((await readBackup(f)).accounts.length).toBe(db.accounts.length)
    expect(() => parseBackupFile(JSON.stringify({ format: 'wealth-backup', version: 1, createdAt: 'x', encrypted: true, sealed: {} }))).toThrow('früheren Version')
  })
})
