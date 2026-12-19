import { describe, expect, it } from 'vitest'
import { getPack, hasCourse, LANGUAGE_ORDER } from '../content'
import { normalize } from '../domain/evaluate'

const pack = getPack('it')
const ids = new Set(pack.items.map((i) => i.id))

describe('Italian content pack', () => {
  it('has content and unique ids', () => {
    expect(pack.items.length).toBeGreaterThan(250)
    expect(ids.size).toBe(pack.items.length)
  })
  it('has no duplicate term+translation pairs', () => {
    const keys = pack.items.map((i) => `${i.kind}|${normalize(i.term)}|${normalize(i.translation)}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
  it('every item has the fields the exercises rely on', () => {
    for (const i of pack.items) {
      expect(i.term.trim(), i.id).not.toBe('')
      expect(i.translation.trim(), i.id).not.toBe('')
      expect(i.lang).toBe('it')
      if (i.kind === 'word' && i.pos === 'noun') {
        expect(i.gender, i.id).toBeTruthy()
        // only month names and similar are used without an article
        if (!i.article) expect(i.plural, i.id).toBeUndefined()
      }
      if (i.example) expect(i.exampleTranslation, i.id).toBeTruthy()
    }
  })
  it('verbs carry six present-tense forms', () => {
    const verbs = pack.items.filter((i) => i.pos === 'verb' && i.forms)
    expect(verbs.length).toBeGreaterThan(30)
    for (const v of verbs) expect(v.forms!.length, v.id).toBeGreaterThanOrEqual(6)
  })
  it('components of combinations resolve to existing items', () => {
    for (const i of pack.items) for (const c of i.components ?? []) expect(ids.has(c), `${i.id} → ${c}`).toBe(true)
  })
  it('covers all four kinds', () => {
    for (const k of ['word', 'phrase', 'idiom', 'sentence']) expect(pack.items.some((i) => i.kind === k)).toBe(true)
  })
  it('grammar exercises contain a gap and an answer', () => {
    const gids = new Set<string>()
    for (const t of pack.grammar) {
      expect(t.exercises.length).toBeGreaterThan(5)
      for (const e of t.exercises) {
        expect(e.prompt, e.id).toContain('___')
        expect(e.answer.trim()).not.toBe('')
        expect(e.id).toContain(':g:')
        gids.add(e.id)
      }
    }
    expect(gids.size).toBe(pack.grammar.reduce((a, t) => a + t.exercises.length, 0))
  })
  it('dialogue gaps are part of their line', () => {
    for (const d of pack.dialogues) for (const l of d.lines) if (l.gap) expect(l.text, d.id).toContain(l.gap.answer)
  })
  it('only Italian has a built-in course; the others are marked as such', () => {
    expect(hasCourse('it')).toBe(true)
    for (const l of LANGUAGE_ORDER.filter((x) => x !== 'it')) expect(hasCourse(l)).toBe(false)
  })
  it('has a vocabulary of well over 2000 words from A1 to B1', () => {
    const words = pack.items.filter((i) => i.kind === 'word')
    expect(words.length).toBeGreaterThan(2000)
    for (const lvl of ['A1', 'A2', 'B1']) expect(words.filter((w) => w.level === lvl).length).toBeGreaterThan(500)
  })
  it('every word has a pronunciation, every verb six present forms', () => {
    for (const w of pack.items.filter((i) => i.kind === 'word')) {
      expect(w.pronunciation, w.term).toBeTruthy()
      expect(w.term, w.id).not.toMatch(/[a-z][AEIOU]/)
      if (w.pos === 'verb') expect(w.forms?.length, w.term).toBeGreaterThanOrEqual(6)
    }
  })
})
