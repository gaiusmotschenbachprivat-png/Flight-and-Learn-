import { describe, expect, it } from 'vitest'
import { editDistance, evaluate, expandVariants, matchPattern, stripAccents } from '../domain/evaluate'

const it_ = { lang: 'it' as const }
const de = { lang: 'de' as const }

describe('evaluate', () => {
  it('accepts exact answers regardless of case and spacing', () => {
    expect(evaluate('  La Casa ', ['la casa'], it_).verdict).toBe('correct')
  })
  it('a missing article is fine, a wrong article is a mistake', () => {
    expect(evaluate('casa', ['la casa'], it_).ok).toBe(true)
    const r = evaluate('il casa', ['la casa'], it_)
    expect(r.verdict).toBe('article')
    expect(r.ok).toBe(false)
  })
  it('handles elided articles', () => {
    expect(evaluate("l'acqua", ["l'acqua"], it_).verdict).toBe('correct')
    expect(evaluate('acqua', ["l'acqua"], it_).ok).toBe(true)
  })
  it('missing accents are flagged but accepted when lenient', () => {
    const r = evaluate('perche', ['perché'], it_)
    expect(r.verdict).toBe('accent')
    expect(r.ok).toBe(true)
    expect(evaluate('perche', ['perché'], { ...it_, lenientAccents: false }).ok).toBe(false)
  })
  it('accepts German umlaut transcriptions', () => {
    expect(evaluate('schoen', ['schön'], de).ok).toBe(true)
    expect(evaluate('Strasse', ['die Straße'], de).ok).toBe(true)
  })
  it('tolerates small typos on longer words only', () => {
    expect(evaluate('ristornte', ['ristorante'], it_).verdict).toBe('typo')
    expect(evaluate('re', ['tre'], it_).verdict).toBe('wrong')
    expect(evaluate('sei', ['sie'], it_).ok).toBe(false)
  })
  it('accepts alternatives from parentheses and slashes', () => {
    expect(expandVariants('(sich) freuen', false)).toEqual(expect.arrayContaining(['sich freuen', 'freuen']))
    expect(evaluate('Tschüss', ['Hallo / Tschüss'], de).ok).toBe(true)
  })
  it('comma-separated meanings only split on request', () => {
    expect(evaluate('Hallo', ['Hallo, Tschüss'], { ...de, splitCommas: true }).ok).toBe(true)
    expect(evaluate('Hallo', ['Hallo, Tschüss'], de).ok).toBe(false)
  })
  it('empty input', () => {
    expect(evaluate('   ', ['ciao'], it_).verdict).toBe('empty')
  })
})

describe('helpers', () => {
  it('Damerau distance counts a transposition as one edit', () => {
    expect(editDistance('ab', 'ba')).toBe(1)
    expect(editDistance('kitten', 'sitting')).toBe(3)
  })
  it('stripAccents', () => {
    expect(stripAccents('è perché città')).toBe('e perche citta')
  })
  it('patterns with wildcards', () => {
    expect(matchPattern('Mi chiamo Giulia.', ['mi chiamo *']).ok).toBe(true)
    expect(matchPattern('Sono Giulia', ['mi chiamo *']).ok).toBe(false)
  })
})
