// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { deriveKey, randomSalt, seal } from '../lib/crypto'
import { idbClear, idbGet, idbSet, STORES } from '../lib/idb'
import { initialDB } from './defaults'
import { convertPasswordVault, createVault, makeBackup, openVault, parseBackupFile, readBackup, saveVault, vaultMode, writeSnapshot, listSnapshots, readSnapshot } from './persistence'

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

  it('converts a password vault from the earlier version once, including snapshots', async () => {
    const db = sample()
    const salt = randomSalt()
    const key = await deriveKey('altes-passwort-123', salt, 1000)
    const sealed = await seal(key, salt, db, 1000)
    await idbSet(STORES.vault, 'main', { sealed, createdAt: 'x', savedAt: 'x' })
    await idbSet(STORES.snapshots, 'auto-2026-12-10', { sealed, savedAt: '2026-12-10T10:00:00Z', kind: 'auto' })
    expect(await vaultMode()).toBe('password')
    await expect(convertPasswordVault('falsch')).rejects.toThrow('Passwort falsch.')
    const r = await convertPasswordVault('altes-passwort-123')
    expect(r.db.accounts.length).toBe(db.accounts.length)
    expect(await vaultMode()).toBe('device')
    expect((await openVault()).db.accounts.length).toBe(db.accounts.length)
    await writeSnapshot(r.session, r.db)
    const snaps = await listSnapshots()
    expect(snaps.length).toBe(2)
    for (const sn of snaps) expect((await readSnapshot(r.session, sn.id)).accounts.length).toBe(db.accounts.length)
  })

  it('backup files: with own password or plain', async () => {
    const db = sample()
    const enc = parseBackupFile(await (await makeBackup(db, 'sicherung-pw')).text())
    expect(enc.encrypted).toBe(true)
    await expect(readBackup(enc, 'x')).rejects.toThrow()
    expect((await readBackup(enc, 'sicherung-pw')).accounts.length).toBe(db.accounts.length)
    const plain = parseBackupFile(await (await makeBackup(db, null)).text())
    expect((await readBackup(plain, null)).accounts.length).toBe(db.accounts.length)
  })
})
