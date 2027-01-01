// The large Italian word list: parsed from the compact files, in curriculum order (A1 → B1).
// The hand-written starter words (../words.ts) come first and win over any duplicate here.

import type { LearnItem } from '../../../domain/types'
import { parseCompact } from '../compact'
import a1 from './a1'
import a2 from './a2'
import b1 from './b1'

export function buildVocabulary(starter: LearnItem[]): LearnItem[] {
  const seen = new Set(starter.map((w) => `${w.pos}|${w.article ?? ''}|${w.term}`))
  const ids = new Set(starter.map((w) => w.id))
  const out: LearnItem[] = []
  for (const [text, name] of [
    [a1, 'a1'],
    [a2, 'a2'],
    [b1, 'b1'],
  ] as const) {
    for (const item of parseCompact(text, name)) {
      const key = `${item.pos}|${item.article ?? ''}|${item.term}`
      if (seen.has(key)) continue // already in the starter set
      seen.add(key)
      // same spelling, different word class (e.g. "dopo" adverb and preposition): stable suffix
      let id = item.id
      if (ids.has(id)) id = `${item.id}-${item.pos}`
      ids.add(id)
      out.push({ ...item, id })
    }
  }
  return out
}
