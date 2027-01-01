// Lume – a minimal flame. Personality comes from light and motion, not from a face:
// calm flickers softly, happy hops once, proud glows wider, sleepy dims and slows down.

import { useId } from 'react'
import type { Mood } from '../domain/companion'
import { cx } from './kit'

export function Flame({ mood = 'calm', size = 56, className }: { mood?: Mood; size?: number; className?: string }) {
  const id = useId().replace(/:/g, '')
  const glow = mood === 'proud' ? 0.95 : mood === 'happy' ? 0.8 : mood === 'sleepy' ? 0.35 : 0.6
  const scale = mood === 'sleepy' ? 0.86 : 1
  return (
    <div
      className={cx('relative inline-block shrink-0', mood === 'sleepy' && 'flame-sleepy', mood === 'happy' && 'flame-hop', className)}
      style={{ width: size, height: size * 1.15 }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 74" width={size} height={size * 1.15} style={{ overflow: 'visible' }}>
        <defs>
          <radialGradient id={`g-${id}`} cx="50%" cy="62%" r="50%">
            <stop offset="0%" stopColor="var(--flame-a)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--flame-a)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`b-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--flame-a)" />
            <stop offset="100%" stopColor="var(--flame-b)" />
          </linearGradient>
          <linearGradient id={`c-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--flame-core)" stopOpacity="0.95" />
            <stop offset="100%" stopColor="var(--flame-core)" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        <g className="flame-glow" style={{ opacity: glow }}>
          <ellipse cx="32" cy="46" rx={mood === 'proud' ? 34 : 28} ry={mood === 'proud' ? 32 : 26} fill={`url(#g-${id})`} />
        </g>
        <g style={{ transform: `scale(${scale})`, transformOrigin: '32px 70px', opacity: mood === 'sleepy' ? 0.82 : 1, transition: 'all .6s var(--ease-soft)' }}>
          <g className="flame-body">
            <path
              d="M32 4c3.6 9.4 13.8 16.5 17.6 27.4 3.4 9.7 1.3 21-6 27.9C39.9 62.8 36 64.5 32 64.5S24.1 62.8 20.4 59.3C13.1 52.4 11 41.6 14.6 32.3c1.6-4.2 4.3-7.7 6.9-10.5.2 4.6 1.6 8.7 4.8 11.2C25.6 22.6 28 12.3 32 4Z"
              fill={`url(#b-${id})`}
            />
          </g>
          <g className="flame-core">
            <path d="M32 33c2.4 5.2 8 8.6 8.6 15.2.5 5.6-3.6 10.4-8.6 10.4s-9.1-4.8-8.6-10.4C24 41.6 29.6 38.2 32 33Z" fill={`url(#c-${id})`} />
          </g>
        </g>
      </svg>
    </div>
  )
}

export function CompanionBubble({ mood, text, compact }: { mood: Mood; text: string; compact?: boolean }) {
  return (
    <div className={cx('flex items-center gap-4', compact ? '' : 'anim-rise')}>
      <Flame mood={mood} size={compact ? 34 : 46} />
      <p className={cx('text-ink-2 leading-snug', compact ? 'text-[13.5px]' : 'text-[15px]')}>{text}</p>
    </div>
  )
}
