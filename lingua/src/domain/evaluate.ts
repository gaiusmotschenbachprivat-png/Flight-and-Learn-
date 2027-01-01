// Answer evaluation: tolerant where it helps learning (case, punctuation, missing article,
// small typos, accents), strict where it matters (wrong word, wrong gender), and always
// explaining the result.

import type { LangCode } from './types'

export type Verdict = 'correct' | 'accent' | 'article' | 'typo' | 'wrong' | 'empty'

export interface Evaluation {
  verdict: Verdict
  /** counts as correct for statistics and scheduling */
  ok: boolean
  /** the canonical answer closest to the user's input */
  expected: string
  message: string
  /** word-level comparison for sentence answers */
  diff?: DiffToken[]
}

export interface DiffToken {
  text: string
  status: 'ok' | 'missing' | 'extra' | 'accent'
}

const ARTICLES: Partial<Record<LangCode, string[]>> = {
  it: ["l'", 'il', 'lo', 'la', 'i', 'gli', 'le', "un'", 'un', 'uno', 'una'],
  de: ['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer'],
  fr: ["l'", 'le', 'la', 'les', 'un', 'une', 'des'],
  es: ['el', 'la', 'los', 'las', 'un', 'una'],
  pt: ['o', 'a', 'os', 'as', 'um', 'uma'],
  en: ['the', 'a', 'an'],
}

export function normalize(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[«»"“”„]/g, '')
    .replace(/[.,!?;:¿¡()…–—-]/g, ' ')
    .replace(/'\s+/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export function stripAccents(s: string): string {
  return s
    .replace(/ß/g, 'ss')
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

/** German learners often type ae/oe/ue for umlauts */
function foldGermanDigraphs(s: string): string {
  return s.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
}

export function splitArticle(s: string, lang: LangCode): { article: string | null; rest: string } {
  const list = ARTICLES[lang] ?? []
  for (const a of list) {
    if (a.endsWith("'")) {
      if (s.startsWith(a)) return { article: a, rest: s.slice(a.length).trim() }
    } else if (s.startsWith(a + ' ')) {
      return { article: a, rest: s.slice(a.length + 1).trim() }
    }
  }
  return { article: null, rest: s }
}

/** Damerau-Levenshtein distance (optimal string alignment) */
export function editDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (!m) return n
  if (!n) return m
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)])
  for (let j = 1; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[m][n]
}

function typoTolerance(len: number): number {
  if (len <= 3) return 0
  if (len <= 6) return 1
  if (len <= 14) return 2
  return Math.floor(len / 8)
}

/**
 * Expands an answer into accepted variants:
 *  "(sich) freuen"       → "sich freuen", "freuen"
 *  "schön, hübsch"       → "schön", "hübsch" (only when `splitCommas`)
 *  "Kellner/Kellnerin"   → "kellner", "kellnerin"
 *  "Hallo / Tschüss"     → "hallo", "tschüss"
 */
export function expandVariants(answer: string, splitCommas: boolean): string[] {
  const parts = (splitCommas ? answer.split(/[;,]/) : answer.split(/;/)).flatMap((x) => x.split(/\s+\/\s+/))
  const out = new Set<string>()
  for (const raw of parts) {
    const p = raw.trim()
    if (!p) continue
    const slash = /^[^\s/]+\/[^\s/]+$/.test(p) ? p.split('/') : [p]
    for (const s of slash) {
      out.add(s.replace(/[()]/g, '').trim())
      out.add(s.replace(/\([^)]*\)/g, '').trim())
    }
  }
  return [...out].map((s) => s.replace(/\s+/g, ' ')).filter(Boolean)
}

export interface EvalOptions {
  lang: LangCode
  /** the answers count as nouns: article mistakes are reported specifically */
  nounArticle?: string | null
  splitCommas?: boolean
  lenientAccents?: boolean
}

/** Evaluate a typed answer against the accepted answers. */
export function evaluate(input: string, accepted: string[], opts: EvalOptions): Evaluation {
  const given = normalize(input)
  const variants = [...new Set(accepted.flatMap((a) => expandVariants(a, !!opts.splitCommas)))]
  const primary = variants[0] ?? ''
  if (!given) return { verdict: 'empty', ok: false, expected: accepted[0] ?? '', message: 'Keine Antwort eingegeben.' }

  const norm = variants.map((v) => ({ raw: v, n: normalize(v) }))

  // 1. exact
  const exact = norm.find((v) => v.n === given)
  if (exact) return { verdict: 'correct', ok: true, expected: exact.raw, message: 'Richtig.' }

  // 2. article handling (missing article is fine, wrong article is a real mistake)
  const g = splitArticle(given, opts.lang)
  for (const v of norm) {
    const e = splitArticle(v.n, opts.lang)
    if (g.rest === e.rest) {
      if (!g.article) {
        return {
          verdict: 'correct',
          ok: true,
          expected: v.raw,
          message: e.article ? `Richtig. Mit Artikel: ${v.raw}` : 'Richtig.',
        }
      }
      if (e.article && g.article !== e.article && opts.lang !== 'de') {
        return {
          verdict: 'article',
          ok: false,
          expected: v.raw,
          message: `Das Wort stimmt, aber der Artikel lautet „${e.article}“: ${v.raw}`,
        }
      }
      if (!e.article) {
        return { verdict: 'correct', ok: true, expected: v.raw, message: 'Richtig.' }
      }
    }
  }

  // 3. accents / umlauts
  const gs = stripAccents(given)
  const gsRest = stripAccents(g.rest)
  for (const v of norm) {
    const vs = stripAccents(v.n)
    const vsRest = stripAccents(splitArticle(v.n, opts.lang).rest)
    const digraph = opts.lang === 'de' || /[äöü]/.test(v.n) ? foldGermanDigraphs(gs) === vs : false
    if (vs === gs || vsRest === gsRest || digraph) {
      const lenient = opts.lenientAccents !== false
      return {
        verdict: 'accent',
        ok: lenient,
        expected: v.raw,
        message: `Fast richtig – achte auf die Akzente: ${v.raw}`,
        diff: tokenDiff(input, v.raw),
      }
    }
  }

  // 4. typos
  let best = { d: Infinity, raw: primary }
  for (const v of norm) {
    const d = Math.min(editDistance(gs, stripAccents(v.n)), editDistance(gsRest, stripAccents(splitArticle(v.n, opts.lang).rest)))
    if (d < best.d) best = { d, raw: v.raw }
  }
  const ref = stripAccents(normalize(best.raw))
  if (best.d <= typoTolerance(ref.length)) {
    return {
      verdict: 'typo',
      ok: true,
      expected: best.raw,
      message: `Richtig, mit kleinem Tippfehler. Korrekt geschrieben: ${best.raw}`,
      diff: tokenDiff(input, best.raw),
    }
  }

  return {
    verdict: 'wrong',
    ok: false,
    expected: best.raw,
    message: `Leider falsch. Richtig ist: ${best.raw}`,
    diff: tokenDiff(input, best.raw),
  }
}

/** Rating suggestion for the scheduler from an evaluation */
export function suggestedRating(e: Evaluation): 1 | 2 | 3 {
  if (!e.ok) return 1
  if (e.verdict === 'correct') return 3
  return 2
}

/**
 * Word-level diff between given and expected text, aligned with an LCS on
 * accent-stripped tokens. Returned tokens describe the *expected* sentence plus extra words.
 */
export function tokenDiff(given: string, expected: string): DiffToken[] {
  const gt = normalize(given).split(' ').filter(Boolean)
  const etRaw = expected.split(/\s+/).filter(Boolean)
  const et = etRaw.map((t) => normalize(t))
  const key = (t: string) => stripAccents(t)
  const m = gt.length
  const n = et.length
  const L: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      L[i][j] = key(gt[i]) === key(et[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: DiffToken[] = []
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (key(gt[i]) === key(et[j])) {
      out.push({ text: etRaw[j], status: gt[i] === et[j] ? 'ok' : 'accent' })
      i++
      j++
    } else if (L[i + 1][j] >= L[i][j + 1]) {
      out.push({ text: gt[i], status: 'extra' })
      i++
    } else {
      out.push({ text: etRaw[j], status: 'missing' })
      j++
    }
  }
  while (i < m) out.push({ text: gt[i++], status: 'extra' })
  while (j < n) out.push({ text: etRaw[j++], status: 'missing' })
  return out
}

/** Checks a free answer against patterns where `*` stands for any text. */
export function matchPattern(input: string, patterns: string[]): { ok: boolean; accent: boolean; pattern?: string } {
  const given = normalize(input)
  if (!given) return { ok: false, accent: false }
  for (const p of patterns) {
    const re = patternRegex(normalize(p))
    if (re.test(given)) return { ok: true, accent: false, pattern: p }
  }
  for (const p of patterns) {
    const re = patternRegex(stripAccents(normalize(p)))
    if (re.test(stripAccents(given))) return { ok: true, accent: true, pattern: p }
  }
  return { ok: false, accent: false }
}

function patternRegex(p: string): RegExp {
  const esc = p
    .split('*')
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.+')
  return new RegExp(`^${esc}$`)
}

/** Tokenize a sentence into words for the sentence-building exercise */
export function sentenceTokens(s: string): string[] {
  return s
    .replace(/([.,!?;:])/g, ' $1')
    .split(/\s+/)
    .filter((t) => t && !/^[.,!?;:]$/.test(t))
}
