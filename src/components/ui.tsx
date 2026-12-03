// Reusable UI primitives.
import { motion, type HTMLMotionProps } from 'framer-motion'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
export function Button({
  variant = 'primary',
  icon,
  iconRight,
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; iconRight?: IconName; size?: 'sm' | 'md' | 'lg' }) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 select-none disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 active:scale-[0.98]'
  const sizes = { sm: 'h-8 px-3 text-[13px]', md: 'h-10 px-4 text-sm', lg: 'h-12 px-6 text-[15px]' }
  const variants: Record<Variant, string> = {
    primary:
      'bg-gradient-to-b from-[#6db1ff] to-[#2f86ff] text-white shadow-[0_8px_24px_-8px_rgba(47,134,255,0.7),inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-110',
    secondary: 'bg-white/[0.05] text-fg border border-line hover:bg-white/[0.09] hover:border-line-strong',
    ghost: 'text-fg-muted hover:text-fg hover:bg-white/[0.05]',
    danger: 'bg-bad/10 text-bad border border-bad/30 hover:bg-bad/20',
  }
  return (
    <button className={cx(base, sizes[size], variants[variant], className)} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} />}
      {children}
      {iconRight && <Icon name={iconRight} size={size === 'sm' ? 15 : 17} />}
    </button>
  )
}

export function Panel({ className, children, ...rest }: HTMLMotionProps<'div'> & { children?: ReactNode }) {
  return (
    <motion.div className={cx('panel', className)} {...rest}>
      {children}
    </motion.div>
  )
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('eyebrow', className)}>{children}</div>
}

export function Stat({
  label,
  value,
  unit,
  sub,
  className,
  size = 'md',
  accent,
}: {
  label: ReactNode
  value: ReactNode
  unit?: ReactNode
  sub?: ReactNode
  className?: string
  size?: 'sm' | 'md' | 'lg'
  accent?: boolean
}) {
  const vs = { sm: 'text-[15px]', md: 'text-[19px]', lg: 'text-[28px]' }[size]
  return (
    <div className={cx('min-w-0', className)}>
      <div className="eyebrow truncate">{label}</div>
      <div className={cx('mt-1 font-mono tabular font-medium leading-none tracking-tight truncate', vs, accent ? 'text-accent' : 'text-fg')}>
        {value}
        {unit && <span className="ml-1 text-[0.6em] font-sans font-medium text-fg-muted">{unit}</span>}
      </div>
      {sub && <div className="mt-1 text-[11.5px] text-fg-dim truncate">{sub}</div>}
    </div>
  )
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'ok' | 'warn' | 'bad'; className?: string }) {
  const t = {
    neutral: 'bg-white/[0.05] text-fg-muted border-line',
    accent: 'bg-accent-soft text-accent border-accent/30',
    ok: 'bg-ok/10 text-ok border-ok/30',
    warn: 'bg-warn/10 text-warn border-warn/30',
    bad: 'bg-bad/10 text-bad border-bad/30',
  }[tone]
  return <span className={cx('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider', t, className)}>{children}</span>
}

export function FormField({ label, error, hint, children, className }: { label: string; error?: string | null; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="eyebrow mb-1.5 block">{label}</span>
      {children}
      {error ? <span className="mt-1.5 block text-xs text-bad">{error}</span> : hint ? <span className="mt-1.5 block text-xs text-fg-dim">{hint}</span> : null}
    </label>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; disabled?: boolean }[]
  className?: string
}) {
  return (
    <div className={cx('relative inline-flex rounded-xl border border-line bg-black/30 p-1', className)} role="radiogroup">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative z-10 flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-35',
              active ? 'text-white' : 'text-fg-muted hover:text-fg',
            )}
          >
            {active && (
              <motion.span layoutId={`seg-${options.map((x) => x.value).join('')}`} className="absolute inset-0 -z-10 rounded-lg bg-accent-strong/80 shadow-[0_4px_16px_-4px_rgba(47,134,255,0.7)]" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />
            )}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function ProgressBar({ value, className, glow = true }: { value: number; className?: string; glow?: boolean }) {
  return (
    <div className={cx('relative h-1.5 overflow-hidden rounded-full bg-white/[0.07]', className)}>
      <div
        className={cx('absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-accent-strong to-[#9ccbff]', glow && 'shadow-[0_0_14px_rgba(94,168,255,0.8)]')}
        style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }}
      />
    </div>
  )
}

export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin text-accent" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" fill="none" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export const fadeUp = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
}
