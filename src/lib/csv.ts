// Small, dependency-free CSV reader/writer (RFC 4180 quoting, delimiter detection, encodings).

/** Decodes a bank export: UTF-8 if valid (BOM stripped), otherwise Windows-1252 (typical for Sparkasse). */
export function decodeBytes(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

const CANDIDATES = [';', ',', '\t', '|']

/** Picks the delimiter that splits the first lines into the most consistent number of columns. */
export function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10)
  let best = ';'
  let bestScore = -1
  for (const d of CANDIDATES) {
    const counts = lines.map((l) => splitLine(l, d).length)
    if (!counts.length || counts[0] < 2) continue
    const same = counts.filter((c) => c === counts[0]).length
    const score = same * 100 + counts[0]
    if (score > bestScore) {
      bestScore = score
      best = d
    }
  }
  return best
}

function splitLine(line: string, d: string): string[] {
  return parseCSV(line, d)[0] ?? []
}

/** Parses CSV text into rows of trimmed cells. Handles quotes, escaped quotes and newlines in quotes. */
export function parseCSV(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += c
      continue
    }
    if (c === '"' && cell.trim() === '') {
      quoted = true
      cell = ''
    } else if (c === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell.trim())
      if (row.some((x) => x !== '')) rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  row.push(cell.trim())
  if (row.some((x) => x !== '')) rows.push(row)
  return rows
}

/** Finds the header row: the first row (within the first 15) with the most non-empty cells. */
export function findHeader(rows: string[][]): number {
  let best = 0
  let bestCount = 0
  rows.slice(0, 15).forEach((r, i) => {
    const n = r.filter((c) => c && !/^-?[\d.,]+$/.test(c)).length
    if (n > bestCount) {
      bestCount = n
      best = i
    }
  })
  return best
}

/** CSV for Excel (German locale): semicolon, CRLF, UTF-8 BOM. */
export function toCSV(rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return ''
    const s = typeof v === 'number' ? v.toLocaleString('de-DE', { useGrouping: false, maximumFractionDigits: 6 }) : v
    return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + rows.map((r) => r.map(esc).join(';')).join('\r\n')
}
