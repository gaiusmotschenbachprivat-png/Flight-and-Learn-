import { describe, expect, it } from 'vitest'
import { CONSOLIDATED_STABILITY, intervalFor, mastery, newProgress, retrievability, review } from '../domain/srs'

const DAY = 86_400_000
const t0 = new Date('2026-03-02T10:00:00')

describe('FSRS', () => {
  it('retrievability is 90 % after exactly one stability interval', () => {
    expect(retrievability(10, 10)).toBeCloseTo(0.9, 5)
    expect(intervalFor(10)).toBe(10)
  })

  it('"again" on a new card schedules a short learning step', () => {
    const p = review(newProgress('x', t0), 1, t0)
    expect(p.state).toBe('learning')
    expect(new Date(p.due).getTime() - t0.getTime()).toBe(2 * 60_000)
    expect(p.wrong).toBe(1)
  })

  it('ratings order the first intervals: again < hard < good < easy', () => {
    const s = ([1, 2, 3, 4] as const).map((g) => review(newProgress('x', t0), g, t0).stability)
    expect(s[0]).toBeLessThan(s[1])
    expect(s[1]).toBeLessThan(s[2])
    expect(s[2]).toBeLessThan(s[3])
  })

  it('successful reviews grow stability, a lapse shrinks it and counts', () => {
    let p = review(newProgress('x', t0), 3, t0)
    let now = new Date(p.due)
    p = review(p, 3, now)
    const grown = p.stability
    now = new Date(p.due)
    p = review(p, 3, now)
    expect(p.stability).toBeGreaterThan(grown)
    now = new Date(p.due)
    const lapsed = review(p, 1, now)
    expect(lapsed.stability).toBeLessThan(p.stability)
    expect(lapsed.lapses).toBe(1)
    expect(lapsed.state).toBe('relearning')
  })

  it('same-day repetition barely changes stability', () => {
    const p = review(newProgress('x', t0), 3, t0)
    const again = review(p, 3, new Date(t0.getTime() + 10 * 60_000))
    expect(again.stability).toBeGreaterThan(p.stability * 0.9)
    expect(again.stability).toBeLessThan(p.stability * 2)
  })

  it('a card reaches "solid" after several spaced good reviews', () => {
    let p = review(newProgress('x', t0), 3, t0)
    for (let i = 0; i < 4; i++) p = review(p, 3, new Date(new Date(p.due).getTime() + DAY / 4))
    expect(p.stability).toBeGreaterThan(CONSOLIDATED_STABILITY)
    expect(['solid', 'mastered']).toContain(mastery(p))
  })

  it('is pure: input progress is not mutated', () => {
    const p = newProgress('x', t0)
    const copy = JSON.stringify(p)
    review(p, 4, t0)
    expect(JSON.stringify(p)).toBe(copy)
  })
})
