// LINGUA component kit. Every screen is built from these pieces, so spacing, radii,
// typography and states stay consistent.

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { IconClose } from './icons'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ───────────────────────── Buttons ─────────────────────────

type Variant = 'primary' | 'secondary' | 'ghost' | 'soft' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover shadow-sm active:scale-[0.985]',
  secondary: 'bg-surface text-ink border border-line hover:border-line-strong hover:bg-surface-2/60 shadow-sm active:scale-[0.985]',
  soft: 'bg-sage-soft text-ink hover:brightness-[0.98] active:scale-[0.985]',
  ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
  danger: 'bg-clay-soft text-clay hover:brightness-[0.97] active:scale-[0.985]',
}
const SIZE: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-[14px] rounded-[10px] gap-1.5',
  md: 'h-11 px-5 text-[15px] rounded-md gap-2',
  lg: 'h-14 px-7 text-[16px] rounded-[14px] gap-2.5',
}

export function Button({
  variant = 'primary',
  size = 'md',
  block,
  className,
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; block?: boolean }) {
  return (
    <button
      className={cx(
        'inline-flex select-none items-center justify-center font-medium tracking-[-0.005em] transition duration-200 ease-[var(--ease-soft)] disabled:pointer-events-none disabled:opacity-45',
        VARIANT[variant],
        SIZE[size],
        block && 'w-full',
        className,
      )}
      {...p}
    >
      {children}
    </button>
  )
}

export function IconButton({ label, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx('inline-grid h-10 w-10 place-items-center rounded-full text-ink-2 transition hover:bg-surface-2 hover:text-ink active:scale-95', className)}
      {...p}
    >
      {children}
    </button>
  )
}

// ───────────────────────── Surfaces ─────────────────────────

export function Card({ className, children, as: As = 'div', ...p }: { className?: string; children: ReactNode; as?: 'div' | 'section' | 'button'; onClick?: () => void }) {
  return (
    <As
      className={cx('rounded-lg border border-line bg-surface shadow-sm', As === 'button' && 'text-left transition hover:border-line-strong hover:shadow-md active:scale-[0.995]', className)}
      {...p}
    >
      {children}
    </As>
  )
}

export function SectionTitle({ title, action, sub }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-[20px] font-medium leading-tight text-ink">{title}</h2>
        {sub && <p className="mt-0.5 text-[14px] text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export function PageHeader({ overline, title, sub, action }: { overline?: string; title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4 anim-rise">
      <div className="min-w-0">
        {overline && <div className="eyebrow mb-2">{overline}</div>}
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.015em] text-ink sm:text-[34px]">{title}</h1>
        {sub && <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {action}
    </header>
  )
}

export function Badge({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'green' | 'sand' | 'clay' | 'leaf'; children: ReactNode; className?: string }) {
  const t = {
    neutral: 'bg-surface-2 text-ink-2',
    green: 'bg-sage-soft text-primary dark:text-primary',
    leaf: 'bg-leaf-soft text-leaf',
    sand: 'bg-sand-soft text-sand',
    clay: 'bg-clay-soft text-clay',
  }[tone]
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-medium leading-5', t, className)}>{children}</span>
}

export function Stat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-muted">{label}</div>
      <div className={cx('tabular mt-1 font-display text-[28px] font-medium leading-none tracking-[-0.02em]', accent ? 'text-primary' : 'text-ink')}>{value}</div>
      {hint && <div className="mt-1.5 text-[12.5px] text-faint">{hint}</div>}
    </div>
  )
}

// ───────────────────────── Progress ─────────────────────────

export function ProgressBar({ value, className, tone = 'primary', label }: { value: number; className?: string; tone?: 'primary' | 'sand' | 'leaf'; label?: string }) {
  const v = Math.max(0, Math.min(1, value))
  const color = { primary: 'bg-primary', sand: 'bg-sand', leaf: 'bg-leaf' }[tone]
  return (
    <div
      className={cx('h-1.5 w-full overflow-hidden rounded-full bg-surface-3', className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
    >
      <div className={cx('h-full rounded-full transition-[width] duration-700 ease-[var(--ease-soft)]', color)} style={{ width: `${v * 100}%` }} />
    </div>
  )
}

export function ProgressRing({ value, size = 120, stroke = 7, children, label }: { value: number; size?: number; stroke?: number; children?: ReactNode; label?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset 900ms var(--ease-soft)' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

// ───────────────────────── Form controls ─────────────────────────

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="block">
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13.5px] font-medium text-ink-2">
        {label}
      </label>
      {children}
      {error ? <p className="mt-1.5 text-[13px] text-clay">{error}</p> : hint ? <p className="mt-1.5 text-[13px] text-faint">{hint}</p> : null}
    </div>
  )
}

const control =
  'w-full rounded-md border border-line bg-surface px-3.5 text-ink placeholder:text-faint shadow-[inset_0_1px_0_rgb(0_0_0/0.02)] transition focus:border-sage focus:outline-none focus:ring-4 focus:ring-sage-soft'

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input className={cx(control, 'h-12', className)} {...p} />
}

export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return <textarea className={cx(control, 'min-h-28 py-3 leading-relaxed', className)} {...p} />
}

export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cx(control, 'h-12 appearance-none pr-10', className)} {...p}>
        {children}
      </select>
      <svg className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  )
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-6 py-1">
      <span>
        <span className="block text-[15px] text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors duration-300', checked ? 'bg-primary' : 'bg-surface-3')}
      >
        <span className={cx('absolute left-0 top-0.5 h-6 w-6 rounded-full bg-surface shadow-sm transition-transform duration-300 ease-[var(--ease-soft)]', checked ? 'translate-x-[22px]' : 'translate-x-0.5')} />
      </button>
    </label>
  )
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  className,
  size = 'md',
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div className={cx('inline-flex rounded-[12px] bg-surface-2 p-1', className)} role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-[9px] font-medium transition duration-200',
            size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-9 px-4 text-[14px]',
            o.value === value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'h-9 shrink-0 rounded-full border px-3.5 text-[13.5px] font-medium transition',
        active ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink-2 hover:border-line-strong',
      )}
    >
      {children}
    </button>
  )
}

// ───────────────────────── Overlays ─────────────────────────

export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.focus()
    return () => {
      window.removeEventListener('keydown', k)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="anim-fade absolute inset-0 bg-[rgb(10_16_13/0.42)] backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        className={cx(
          'anim-sheet relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[24px] border border-line bg-surface shadow-lg outline-none sm:anim-pop sm:rounded-[22px]',
          wide ? 'sm:max-w-2xl' : 'sm:max-w-lg',
        )}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-surface/95 px-6 pb-3 pt-5 backdrop-blur">
          <div className="min-w-0 font-display text-[20px] font-medium">{title}</div>
          <IconButton label="Schließen" onClick={onClose} className="-mr-2">
            <IconClose size={20} />
          </IconButton>
        </div>
        <div className="safe-bottom px-6 pb-6">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function Confirm({
  open,
  title,
  text,
  confirm,
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  text: ReactNode
  confirm: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="text-[15px] leading-relaxed text-ink-2">{text}</div>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Abbrechen
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {confirm}
        </Button>
      </div>
    </Sheet>
  )
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-muted">{icon}</div>}
      <h3 className="font-display text-[19px] font-medium text-ink">{title}</h3>
      {text && <p className="mt-1.5 max-w-sm text-[14.5px] leading-relaxed text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Notice({ tone = 'info', children, icon }: { tone?: 'info' | 'warn'; children: ReactNode; icon?: ReactNode }) {
  return (
    <div className={cx('flex gap-3 rounded-md px-4 py-3 text-[13.5px] leading-relaxed', tone === 'warn' ? 'bg-sand-soft text-ink-2' : 'bg-surface-2 text-ink-2')}>
      {icon && <span className={cx('mt-0.5 shrink-0', tone === 'warn' ? 'text-sand' : 'text-muted')}>{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  )
}

// ───────────────────────── Toast ─────────────────────────

type ToastMsg = { id: number; text: string }
let pushToast: ((t: string) => void) | null = null
export const toast = (t: string) => pushToast?.(t)

export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([])
  useEffect(() => {
    pushToast = (text) => {
      const id = Date.now() + Math.random()
      setItems((x) => [...x, { id, text }])
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 2800)
    }
    return () => {
      pushToast = null
    }
  }, [])
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 nav:bottom-8" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="anim-rise rounded-full bg-ink px-4 py-2.5 text-[14px] text-bg shadow-lg">
          {t.text}
        </div>
      ))}
    </div>,
    document.body,
  )
}

// ───────────────────────── misc ─────────────────────────

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-[5px] border border-line bg-surface-2 px-1.5 py-px font-sans text-[11px] text-muted">{children}</kbd>
}

export function Divider() {
  return <div className="my-5 h-px bg-line" />
}

export function Spinner() {
  return (
    <div className="h-6 w-6 animate-spin rounded-full border-2 border-surface-3 border-t-primary" role="status" aria-label="Lädt" />
  )
}
