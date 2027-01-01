import { describe, expect, it } from 'vitest'
import { defaultProfile, emptyCourse, initialData, migrate, parseImport, SCHEMA_VERSION, toExport } from '../db/schema'
import { snapshot, stageStatus } from '../domain/course'
import { buildSession } from '../domain/session'
import { newProgress, review } from '../domain/srs'
import { getPack } from '../content'
import type { CourseState, ItemProgress } from '../domain/types'

const now = new Date('2026-03-10T12:00:00')
const profile = { ...defaultProfile(), dailyNew: 6 }
let seed = 1
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

function plan(course: CourseState, mode: Parameters<typeof buildSession>[0]['mode'] = 'daily') {
  const snap = snapshot(course, profile, now)
  return buildSession({ course, profile, snap, stages: stageStatus(course, snap), mode, tts: false, now, rnd })
}

/** pretend `n` words were learned long ago with stable memory */
function withLearned(n: number, stability: number, logs: { ok: number; bad: number }): CourseState {
  const c = emptyCourse('it', new Date('2026-01-01'))
  const words = getPack('it').items.filter((i) => i.kind === 'word').slice(0, n)
  for (const w of words) {
    const p: ItemProgress = { ...newProgress(w.id, new Date('2026-02-01')), state: 'review', stability, difficulty: 5, reps: 4, lastReview: '2026-03-09T10:00:00.000Z', due: '2026-04-30T10:00:00.000Z', introducedAt: '2026-02-01T10:00:00.000Z', correct: 4 }
    c.progress[w.id] = p
  }
  const total = logs.ok + logs.bad
  for (let i = 0; i < total; i++) c.logs.push({ itemId: words[i % words.length].id, ts: new Date(now.getTime() - (total - i) * 60_000).toISOString(), rating: i < logs.ok ? 3 : 1, exercise: 'translate', correct: i < logs.ok, ms: 4000 })
  return c
}

describe('daily session', () => {
  it('a fresh course introduces exactly the daily goal, each with intro + check', () => {
    const p = plan(emptyCourse('it', now))
    const intros = p.steps.filter((s) => s.exercise.type === 'intro')
    expect(intros.length).toBe(6)
    expect(new Set(intros.map((s) => s.itemId)).size).toBe(6)
    for (const s of intros) expect(p.steps.filter((x) => x.itemId === s.itemId).length).toBe(2)
    // the very first items are words, in curriculum order
    expect(intros.every((s) => s.itemId.startsWith('it:w:'))).toBe(true)
  })

  it('due reviews come into the plan, ordered by lowest retrievability', () => {
    const c = emptyCourse('it', now)
    const words = getPack('it').items.filter((i) => i.kind === 'word').slice(0, 3)
    c.progress[words[0].id] = { ...review(newProgress(words[0].id, new Date('2026-03-01')), 3, new Date('2026-03-01')) }
    c.progress[words[1].id] = { ...review(newProgress(words[1].id, new Date('2026-03-06')), 3, new Date('2026-03-06')) }
    const snap = snapshot(c, profile, now)
    expect(snap.dueToday).toBe(2)
    expect(snap.overdue).toBeGreaterThanOrEqual(1)
    expect(snap.dueIds[0]).toBe(words[0].id)
    const p = plan(c, 'review')
    expect(p.steps.map((s) => s.itemId)).toEqual(expect.arrayContaining([words[0].id, words[1].id]))
    expect(p.steps.every((s) => !s.isNew)).toBe(true)
  })

  it('reaching the daily goal leaves no new items in the daily session', () => {
    const c = emptyCourse('it', now)
    const words = getPack('it').items.filter((i) => i.kind === 'word').slice(0, 6)
    for (const w of words) c.progress[w.id] = review(newProgress(w.id, now), 3, now)
    const snap = snapshot(c, profile, now)
    expect(snap.newToday).toBe(6)
    expect(snap.remainingNew).toBe(0)
    expect(plan(c, 'daily').steps.filter((s) => s.isNew).length).toBe(0)
  })

  it('words marked as already known do not use up the daily goal', () => {
    const c = emptyCourse('it', now)
    const w = getPack('it').items.find((i) => i.kind === 'word')!
    c.progress[w.id] = { ...review(newProgress(w.id, now), 4, now), known: true }
    expect(snapshot(c, profile, now).remainingNew).toBe(6)
  })

  it('an extra lesson brings exactly the daily amount of new words plus due reviews', () => {
    const c = emptyCourse('it', now)
    const words = getPack('it').items.filter((i) => i.kind === 'word')
    for (const w of words.slice(0, 6)) c.progress[w.id] = review(newProgress(w.id, now), 3, now)
    // something learned earlier is due today
    const old = words[50]
    c.progress[old.id] = review(newProgress(old.id, new Date('2026-03-01')), 3, new Date('2026-03-01'))
    const p = plan(c, 'new')
    expect(new Set(p.steps.filter((s) => s.isNew).map((s) => s.itemId)).size).toBe(6)
    expect(p.steps.some((s) => s.itemId === old.id && !s.isNew)).toBe(true)
  })

  it('word groups come in addition to the daily words once stage 2 is open', () => {
    const c = withLearned(40, 10, { ok: 36, bad: 4 })
    const p = plan(c, 'daily')
    const fresh = p.steps.filter((s) => s.exercise.type === 'intro')
    expect(fresh.filter((s) => s.itemId.includes(':w:')).length).toBe(6)
    expect(fresh.filter((s) => s.itemId.includes(':p:')).length).toBeGreaterThan(0)
  })
})

describe('stage unlocks depend on real learning state', () => {
  it('word count alone does not unlock stage 2', () => {
    const c = withLearned(40, 1, { ok: 40, bad: 0 })
    expect(stageStatus(c, snapshot(c, profile, now))[1].unlocked).toBe(false)
  })
  it('poor review accuracy keeps stage 2 locked', () => {
    const c = withLearned(40, 10, { ok: 15, bad: 25 })
    expect(stageStatus(c, snapshot(c, profile, now))[1].unlocked).toBe(false)
  })
  it('enough consolidated words and good accuracy unlock stage 2', () => {
    const c = withLearned(40, 10, { ok: 36, bad: 4 })
    const st = stageStatus(c, snapshot(c, profile, now))
    expect(st[1].unlocked).toBe(true)
    expect(st[2].unlocked).toBe(false)
  })
  it('manual unlock is respected and marked', () => {
    const c = withLearned(5, 1, { ok: 0, bad: 0 })
    c.manualUnlocks = [3]
    const st = stageStatus(c, snapshot(c, profile, now))
    expect(st[2].unlocked).toBe(true)
    expect(st[2].manual).toBe(true)
  })
})

describe('data export / import', () => {
  it('round-trips', () => {
    const d = initialData()
    d.onboarded = true
    d.courses.it = withLearned(3, 5, { ok: 2, bad: 1 })
    const back = parseImport(JSON.stringify(toExport(d)))
    expect(back.courses.it?.logs.length).toBe(3)
    expect(back.schemaVersion).toBe(SCHEMA_VERSION)
  })
  it('rejects foreign files with a readable message', () => {
    expect(() => parseImport('{"hello":1}')).toThrow()
    expect(() => parseImport('kein json')).toThrow()
  })
  it('migrate fills missing fields with defaults', () => {
    const m = migrate({ schemaVersion: 1, onboarded: true, profile: { name: 'A' }, courses: {} })
    expect(m.profile.dailyNew).toBe(defaultProfile().dailyNew)
    expect(m.prefs.theme).toBe('system')
  })
})

describe('exercise variety', () => {
  it('reviews mix several exercise types depending on mastery', () => {
    const c = withLearned(60, 6, { ok: 50, bad: 5 })
    for (const p of Object.values(c.progress)) p.due = '2026-03-09T10:00:00.000Z'
    const types = new Set(plan(c, 'review').steps.map((s) => s.exercise.type))
    expect(types.size).toBeGreaterThanOrEqual(3)
  })
})
