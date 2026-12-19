// Compact vocabulary format for the large Italian word list.
//
// Every line is one word; fields are separated by " | ". Section headers set level and topic:
//
//   # A2 food
//   n | la forchetta | die Gabel                    noun: article + term | German with article
//   n | l'uovo (m) | das Ei | le uova                 l' needs (m)/(f); 4th field = irregular plural
//   n | il latte | die Milch | -                      "-" = no plural (uncountable)
//   v | parlare | sprechen                            regular verb: presente is generated
//   v | finire | beenden | isc                        -ire verb of the capire/finire type
//   v | uscire | hinausgehen | esco, esci, esce, usciamo, uscite, escono
//   a | rosso | rot                                   adjective: four forms generated
//   a | bianco | weiß | bianchi                       -co/-go adjectives: masculine plural given
//   a | blu | blau | inv                              invariable
//   adv | spesso | oft                                any other word class: pos | term | German
//
// Stress: Italian stress is on the second-to-last syllable unless the word has a written accent
// (città). Where it falls elsewhere, the stressed vowel is written in CAPITALS (tAvolo, prEndere,
// farmacIa); the capital is only a marker and is removed from the term.
// German meanings are separated by ";" – each one is accepted as an answer.

import type { CEFR, Gender, LearnItem, PartOfSpeech, TopicId, WordForm } from '../../domain/types'
import { slug } from './helpers'

const PERSONS = ['io', 'tu', 'lui/lei', 'noi', 'voi', 'loro']
const REFLEXIVE = ['mi', 'ti', 'si', 'ci', 'vi', 'si']

// ───────────────────────── pronunciation ─────────────────────────

const VOWELS = 'aeiouàèéìòóù'
const isV = (c: string | undefined) => !!c && VOWELS.includes(c.toLowerCase())
/** remove the stress markers (capital vowels) but keep capitalised proper nouns (Natale) */
export const unmark = (s: string) => s.replace(/[AEIOU]/g, (v) => v.toLowerCase())

/**
 * German-reader transcription in the style of the hand-written entries: syllables joined by "-",
 * the stressed one in capitals. Open/closed e and o cannot be read from the spelling, so this
 * writes "ä" only where the spelling shows it (è).
 */
export function pronounce(marked: string): string {
  return marked
    .split(/\s+/)
    .map((w) => pronounceWord(w))
    .join(' ')
}

type Seg = { t: string; v: boolean; stress?: boolean; glide?: boolean; split?: boolean }

function pronounceWord(raw: string): string {
  const word = raw.replace(/[’']/g, '')
  if (!word) return raw
  // stress marker: an upper-case vowel in an otherwise lower-case word
  let stressIdx = -1
  for (let i = 0; i < word.length; i++) if (isV(word[i]) && word[i] !== word[i].toLowerCase()) stressIdx = i
  const w = word.toLowerCase()
  const accent = /[àèéìòóù]/.exec(w)
  if (stressIdx < 0 && accent) stressIdx = accent.index

  // 1. letters → sound segments
  const segs: Seg[] = []
  const push = (t: string, v = false, stress = false, glide = false, split = false) => segs.push({ t, v, stress, glide, split })
  let i = 0
  const front = (c: string | undefined) => !!c && 'eiéèì'.includes(c)
  while (i < w.length) {
    const c = w[i]
    const n = w[i + 1]
    const n2 = w[i + 2]
    const st = i === stressIdx
    // silent i after c/g/sc before another vowel (ciao, giorno, sciopero) unless stressed
    const silentI = (k: number) => w[k] === 'i' && isV(w[k + 1]) && k !== stressIdx
    if (isV(c)) {
      // falling/rising diphthongs written as one syllable: buono, uomo, autobus
      const cons2 = !!n2 && !isV(n2)
      if ((c === 'u' && n === 'o') || ('ae'.includes(c) && n === 'u' && cons2 && i + 1 !== stressIdx) || ('aeo'.includes(c) && n === 'i' && cons2 && i + 1 !== stressIdx)) {
        push(c + n, true, st || i + 1 === stressIdx)
        i += 2
        continue
      }
      if ((c === 'i' || c === 'u') && !st && isV(n)) {
        // unstressed i/u before another vowel is a glide: ieri → JÄ-ri, quando → KWAN-do
        if (c === 'i') {
          push('j', false, false, true)
          i++
          continue
        }
        if (i > 0 && !isV(w[i - 1])) {
          push('w', false, false, true)
          i++
          continue
        }
      }
      if (c === 'i' && !st && isV(w[i - 1]) && isV(n)) {
        push('j', false, false, true)
        i++
        continue
      }
      const out = c === 'è' ? 'ä' : c.normalize('NFD').replace(/[̀-ͯ]/g, '')
      push(out, true, st)
      i++
      continue
    }
    if (c === 'h') {
      i++
      continue
    }
    if (c === 'q' && n === 'u') {
      push('k')
      push('w', false, false, true)
      i += 2
      continue
    }
    if (c === 'c' && n === 'q') {
      push('k')
      i++
      continue
    }
    if (c === 's' && n === 'c' && front(n2)) {
      push('sch')
      i += 2
      if (silentI(i)) i++
      continue
    }
    if (c === 'c' && n === 'c' && front(n2)) {
      push('t')
      push('tsch')
      i += 2
      if (silentI(i)) i++
      continue
    }
    if (c === 'g' && n === 'g' && front(n2)) {
      push('d')
      push('dsch')
      i += 2
      if (silentI(i)) i++
      continue
    }
    if (c === 'c') {
      if (front(n)) {
        push('tsch')
        i++
        if (silentI(i)) i++
        continue
      }
      push('k')
      i++
      continue
    }
    if (c === 'g') {
      if (n === 'l' && n2 === 'i') {
        // gli: before a vowel the i only palatalises (famiglia → fa-MIL-ja)
        push('l')
        if (isV(w[i + 3]) && i + 2 !== stressIdx) {
          push('j', false, false, false, true)
          i += 3
        } else {
          push('l')
          i += 2
        }
        continue
      }
      if (n === 'n') {
        push('n')
        push('j', false, false, false, true)
        i += 2
        if (w[i] === 'i' && isV(w[i + 1]) && i !== stressIdx) i++
        continue
      }
      if (front(n)) {
        push('dsch')
        i++
        if (silentI(i)) i++
        continue
      }
      push('g')
      i++
      continue
    }
    if (c === 'z') {
      if (n === 'z') {
        push('t')
        push('ts')
        i += 2
        continue
      }
      push('ts')
      i++
      continue
    }
    if (c === 'v') {
      push('w')
      i++
      continue
    }
    push(c)
    i++
  }

  // io, mio, tuo, due, lui, zio: a lone glide + vowel is really two syllables, stress on the first
  const loneGlide = (x: Seg, k: number) => x.glide && !(x.t === 'w' && segs[k - 1]?.t === 'k')
  if (segs.filter((x) => x.v).length === 1 && !accent && segs.some(loneGlide)) {
    const g = segs.findIndex(loneGlide)
    segs[g] = { t: segs[g].t === 'j' ? 'i' : 'u', v: true, stress: stressIdx < 0 || segs.every((x) => !x.stress) }
  }

  // 2. syllables: nucleus = vowel; consonants between vowels split by Italian rules
  const nuclei = segs.map((s, k) => (s.v ? k : -1)).filter((k) => k >= 0)
  if (nuclei.length <= 1) return segs.map((s) => s.t).join('')
  const ONSET2 = /^(p|b|t|d|k|g|f|w)(r|l)$/
  const bounds: number[] = [] // index where each syllable after the first starts
  for (let k = 0; k < nuclei.length - 1; k++) {
    const a = nuclei[k]
    const b = nuclei[k + 1]
    const between = segs.slice(a + 1, b)
    const cons = between.map((s) => s.t)
    let split: number
    if (cons.length === 0) split = b
    else if (cons.length === 1) split = a + 1
    else {
      const last = between[between.length - 1]
      const pair = cons.slice(-2).join('')
      // obstruent + r/l, or consonant + glide, start a syllable; gn/gli and s + consonant split
      const onset = !last.split && (last.glide || ONSET2.test(pair)) && !(cons[cons.length - 2] === 's' && !last.glide)
      split = onset ? b - 2 : b - 1
    }
    bounds.push(split)
  }
  const sylls: Seg[][] = []
  let start = 0
  for (const bd of [...bounds, segs.length]) {
    sylls.push(segs.slice(start, bd))
    start = bd
  }
  let stressed = sylls.findIndex((s) => s.some((x) => x.stress))
  if (stressed < 0) stressed = sylls.length - 2
  return sylls.map((s, k) => (k === stressed ? s.map((x) => x.t).join('').toUpperCase() : s.map((x) => x.t).join(''))).join('-')
}

// ───────────────────────── conjugation ─────────────────────────

/** presente indicativo of a regular verb; `isc` for verbs like finire/capire */
export function conjugate(inf: string, isc = false): string[] {
  let base = inf
  let reflexive = false
  if (/(arsi|ersi|irsi)$/.test(inf)) {
    reflexive = true
    base = inf.slice(0, -2) + 'e'
  }
  const end = base.slice(-3)
  const stem = base.slice(0, -3)
  let forms: string[]
  if (end === 'are') {
    const hard = /[cg]$/.test(stem) ? stem + 'h' : stem
    const iStem = stem.endsWith('i') ? stem.slice(0, -1) : stem
    forms = [stem + 'o', (stem.endsWith('i') ? iStem : hard) + 'i', stem + 'a', (stem.endsWith('i') ? iStem : hard) + 'iamo', stem + 'ate', stem + 'ano']
  } else if (end === 'ere') {
    forms = [stem + 'o', stem + 'i', stem + 'e', (stem.endsWith('i') ? stem.slice(0, -1) : stem) + 'iamo', stem + 'ete', stem + 'ono']
  } else if (end === 'ire') {
    forms = isc
      ? [stem + 'isco', stem + 'isci', stem + 'isce', stem + 'iamo', stem + 'ite', stem + 'iscono']
      : [stem + 'o', stem + 'i', stem + 'e', stem + 'iamo', stem + 'ite', stem + 'ono']
  } else throw new Error(`Unbekannte Verbendung: ${inf}`)
  return reflexive ? forms.map((f, k) => `${REFLEXIVE[k]} ${f}`) : forms
}

// ───────────────────────── nouns & adjectives ─────────────────────────

const PLURAL_ARTICLE: Record<string, string> = { il: 'i', lo: 'gli', la: 'le' }

/** regular plural (without article); null where the ending is ambiguous and must be given */
export function regularPlural(term: string, gender: Gender, stressedI: boolean): string | null {
  const w = term
  if (/[àèéìòóù]$/.test(w) || /[^aeiou]$/.test(w) || /i$/.test(w)) return w // città, film, crisi: invariable
  if (gender === 'm') {
    if (/(co|go)$/.test(w)) return null // amico → amici, parco → parchi: must be given
    if (/io$/.test(w)) return stressedI ? null : w.slice(0, -1) // negozio → negozi (zio → zii given)
    if (/o$/.test(w)) return w.slice(0, -1) + 'i'
    if (/(ca|ga)$/.test(w)) return w.slice(0, -1) + 'hi' // il collega → i colleghi
    if (/a$/.test(w)) return w.slice(0, -1) + 'i' // il problema → i problemi
    if (/e$/.test(w)) return w.slice(0, -1) + 'i'
  } else {
    if (/(ca|ga)$/.test(w)) return w.slice(0, -1) + 'he'
    if (/(cia|gia)$/.test(w)) {
      if (stressedI) return w.slice(0, -1) + 'e' // farmacìa → farmacie
      return /[aeiou](cia|gia)$/.test(w) ? w.slice(0, -1) + 'e' : w.slice(0, -2) + 'e' // camicia → camicie, arancia → arance
    }
    if (/a$/.test(w)) return w.slice(0, -1) + 'e'
    if (/e$/.test(w)) return w.slice(0, -1) + 'i'
    if (/o$/.test(w)) return null // la mano → le mani, la foto → le foto: must be given
  }
  return null
}

function pluralArticle(article: string, gender: Gender, pluralTerm: string): string {
  if (article === "l'") return gender === 'f' ? 'le' : 'gli'
  if (article === 'il' && gender === 'm' && /^(s[^aeiou]|z|gn|ps|x|y|i[aeiou])/.test(pluralTerm)) return 'gli'
  return PLURAL_ARTICLE[article] ?? (gender === 'f' ? 'le' : 'i')
}

export function adjForms(term: string, spec?: string): string[] {
  if (spec === 'inv') return [term, term, term, term]
  if (spec && spec.includes(',')) return spec.split(',').map((s) => s.trim())
  if (/o$/.test(term)) {
    const stem = term.slice(0, -1)
    if (/(co|go)$/.test(term) && !spec) throw new Error(`Adjektiv auf -co/-go braucht den Plural: ${term}`)
    const mpl = spec ?? (term.endsWith('io') ? stem : stem + 'i')
    // -cio/-gio: liscio → lisce, selvaggio → selvagge, but grigio → grigie (vowel before)
    const fpl = /(co|go)$/.test(term)
      ? stem + 'he'
      : /[^aeiou](cio|gio)$/.test(term)
        ? stem.slice(0, -1) + 'e'
        : stem + 'e'
    return [term, stem + 'a', mpl, fpl]
  }
  if (/e$/.test(term)) return [term, term, term.slice(0, -1) + 'i', term.slice(0, -1) + 'i']
  if (/ista$/.test(term)) return [term, term, term.slice(0, -1) + 'i', term.slice(0, -1) + 'e']
  throw new Error(`Adjektivformen nicht ableitbar: ${term}`)
}

// ───────────────────────── parser ─────────────────────────

const POS: Record<string, PartOfSpeech> = {
  n: 'noun',
  v: 'verb',
  a: 'adj',
  adv: 'adv',
  prep: 'prep',
  pron: 'pron',
  conj: 'conj',
  num: 'num',
  interj: 'interj',
  expr: 'expr',
}

/** Parse a compact word list. Throws with the line number on any malformed entry. */
export function parseCompact(text: string, source: string): LearnItem[] {
  const out: LearnItem[] = []
  let level: CEFR = 'A1'
  let topic: TopicId = 'basics'
  text.split('\n').forEach((rawLine, ln) => {
    const line = rawLine.trim()
    if (!line || line.startsWith('//')) return
    const where = `${source}:${ln + 1}`
    if (line.startsWith('#')) {
      const [lv, tp] = line.slice(1).trim().split(/\s+/)
      level = lv as CEFR
      topic = tp as TopicId
      return
    }
    const f = line.split('|').map((s) => s.trim())
    const pos = POS[f[0]]
    if (!pos || f.length < 3) throw new Error(`${where}: ungültige Zeile „${line}“`)
    const base = { lang: 'it' as const, kind: 'word' as const, pos, level, topic, translation: f[2] }
    if (pos === 'noun') {
      // article (singular, or plural for plural-only nouns), the term, optional (m)/(f)
      const m = /^(?:(il|lo|la|l'|i|gli|le)\s*)?(.+?)(?:\s*\((m|f)\))?$/.exec(f[1].replace(/’/g, "'"))
      if (!m) throw new Error(`${where}: ungültiges Nomen „${f[1]}“`)
      const [, article, marked, g] = m
      const pluralOnly = article === 'i' || article === 'gli' || article === 'le'
      let gender: Gender
      if (g) gender = g as Gender
      else if (article === 'la' || article === 'le') gender = 'f'
      else if (article === "l'" || !article) throw new Error(`${where}: „${f[1]}“ braucht (m) oder (f)`)
      else gender = 'm'
      const term = unmark(marked)
      const stressedI = /I/.test(marked)
      let plural: string | undefined
      if (f[3] === '-' || pluralOnly) plural = undefined
      else if (f[3]) plural = f[3]
      else {
        if (/\s/.test(term)) throw new Error(`${where}: mehrteiliges Nomen „${term}“ braucht den Plural`)
        const p = regularPlural(term, gender, stressedI)
        if (p === null) throw new Error(`${where}: Plural von „${term}“ ist nicht eindeutig – bitte angeben`)
        plural = `${pluralArticle(article!, gender, p)} ${p}`
      }
      out.push({ ...base, id: `it:w:${slug(term)}`, term, article: article || undefined, gender, plural, pronunciation: pronounce(marked) })
      return
    }
    const marked = f[1]
    const term = unmark(marked)
    let forms: WordForm[] | undefined
    let irregular: boolean | undefined
    if (pos === 'verb') {
      const spec = f[3]
      const vals = spec && spec.includes(',') ? spec.split(',').map((s) => s.trim()) : conjugate(term, spec === 'isc')
      if (vals.length !== 6) throw new Error(`${where}: Verb braucht sechs Formen`)
      if (spec && spec.includes(',')) irregular = true
      forms = vals.map((v, k) => ({ label: PERSONS[k], value: v }))
    } else if (pos === 'adj') {
      const labels = ['m. Sg.', 'f. Sg.', 'm. Pl.', 'f. Pl.']
      let vals: string[]
      try {
        vals = adjForms(term, f[3])
      } catch (e) {
        throw new Error(`${where}: ${(e as Error).message}`)
      }
      forms = vals.map((v, k) => ({ label: labels[k], value: v }))
    }
    out.push({ ...base, id: `it:w:${slug(term)}`, term, forms, irregular, pronunciation: pronounce(marked) })
  })
  return out
}
