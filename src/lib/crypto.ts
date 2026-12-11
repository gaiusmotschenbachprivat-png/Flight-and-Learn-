// Client-side encryption with AES-GCM-256.
// App data: a random, non-extractable device key kept in IndexedDB (no password needed).
// Backup files: optional password → PBKDF2-SHA-256 (600.000 iterations). Nothing is sent to a server.
export interface Sealed {
  v: 1
  alg: 'AES-GCM'
  kdf: 'PBKDF2-SHA256' | 'device'
  iter: number
  salt: string
  iv: string
  ct: string
}

export const PBKDF2_ITERATIONS = 600_000

const enc = new TextEncoder()
const dec = new TextDecoder()

export function toB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
export function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function randomSalt(): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(16))
}

export async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

/** Random AES-GCM key that cannot be exported from the browser (stored as a CryptoKey object in IndexedDB). */
export function generateDeviceKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function seal(key: CryptoKey, salt: Uint8Array, data: unknown, iterations = PBKDF2_ITERATIONS, kdf: Sealed['kdf'] = 'PBKDF2-SHA256'): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data)))
  return { v: 1, alg: 'AES-GCM', kdf, iter: iterations, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) }
}

/** Throws if the key is wrong or the data was tampered with (GCM authentication). */
export async function open<T>(key: CryptoKey, s: Sealed): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(s.iv) }, key, fromB64(s.ct))
  return JSON.parse(dec.decode(pt)) as T
}

export function isSealed(x: unknown): x is Sealed {
  const s = x as Sealed
  return !!s && s.v === 1 && s.alg === 'AES-GCM' && typeof s.ct === 'string' && typeof s.salt === 'string'
}

/** Rough passphrase strength 0..4 */
export function passphraseScore(p: string): number {
  let score = 0
  if (p.length >= 10) score++
  if (p.length >= 14) score++
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) score++
  return Math.min(4, score)
}
