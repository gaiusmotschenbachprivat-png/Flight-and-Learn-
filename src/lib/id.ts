export function uid(prefix = ''): string {
  const b = crypto.getRandomValues(new Uint8Array(9))
  return prefix + Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 14)
}
