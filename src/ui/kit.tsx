// Design system primitives: cards, figures, inputs, sheets, tabs. Minimal, calm, dark.
import { createPortal } from 'react-dom'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useStore } from '../db/store'
import { fmtEUR, fmtEUR0, fmtPct, fmtPctSigned, fmtSigned, parseAmount } from '../lib/format'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ---- layout ---------------------------------------------------------------------------------
export function Page({ title, subtitle, actions, children }: { title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · WEALTH`
  }, [title])
  return (
    <div className="fade-in mx-auto w-full max-w-[1240px] px-4 pb-28 pt-5 sm:px-6 md:pb-12 md:pt-8 lg:px-10">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3 md:mb-8">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight text-ink md:text-[26px]">{title}</h1>
          {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="space-y-5 md:space-y-6">{children}</div>
    </div>
  )
}

/** Content of a sub-tab: optional intro line and actions, then the sections. */
export function SubPage({ intro, actions, children }: { intro?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-5 md:space-y-6">
      {(intro || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {intro ? <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-muted">{intro}</p> : <span />}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  )
}

export function Card({ title, action, children, className, pad = true, sub }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean; sub?: ReactNode }) {
  return (
    <section className={cx('min-w-0 rounded-[var(--radius-card)] border border-line bg-surface', pad && 'p-4 sm:p-5', className)}>
      {(title || action) && (
        <div className={cx('mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2', !pad && 'px-4 pt-4 sm:px-5 sm:pt-5')}>
          <div className="min-w-0 flex-1">
            {title && <h2 className="text-[13px] font-medium uppercase tracking-[0.08em] text-muted">{title}</h2>}
            {sub && <div className="mt-1 text-xs text-faint">{sub}</div>}
          </div>
          {action && <div className="max-w-full shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Grid({ children, cols = 'md:grid-cols-2', className }: { children: ReactNode; cols?: string; className?: string }) {
  return <div className={cx('grid grid-cols-1 gap-5 md:gap-6', cols, className)}>{children}</div>
}

// ---- figures --------------------------------------------------------------------------------
export function useHidden() {
  return useStore((s) => s.db?.settings.hideAmounts ?? false)
}

export function Money({ v, signed, whole, className, tone }: { v: number | null | undefined; signed?: boolean; whole?: boolean; className?: string; tone?: boolean }) {
  const hidden = useHidden()
  if (v === null || v === undefined || !Number.isFinite(v)) return <span className={cx('num text-faint', className)}>–</span>
  const text = hidden ? '••••• €' : signed ? fmtSigned(v) : whole ? fmtEUR0(v) : fmtEUR(v)
  const color = tone ? (v > 0.004 ? 'text-pos' : v < -0.004 ? 'text-neg' : 'text-muted') : ''
  return <span className={cx('num whitespace-nowrap', color, className)}>{text}</span>
}

export function Pct({ v, signed, tone, className }: { v: number | null | undefined; signed?: boolean; tone?: boolean; className?: string }) {
  if (v === null || v === undefined || !Number.isFinite(v)) return <span className={cx('num text-faint', className)}>–</span>
  const color = tone ? (v > 0.00005 ? 'text-pos' : v < -0.00005 ? 'text-neg' : 'text-muted') : ''
  return <span className={cx('num whitespace-nowrap', color, className)}>{signed ? fmtPctSigned(v) : fmtPct(v)}</span>
}

export function Stat({ label, value, hint, accent, size = 'md' }: { label: ReactNode; value: ReactNode; hint?: ReactNode; accent?: boolean; size?: 'md' | 'lg' | 'sm' }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] text-muted">{label}</div>
      <div className={cx('mt-1 font-semibold tracking-tight', size === 'lg' ? 'text-[30px] leading-9 md:text-[38px] md:leading-[44px]' : size === 'sm' ? 'text-base' : 'text-[19px] md:text-[21px]', accent ? 'text-gold-soft' : 'text-ink')}>{value}</div>
      {hint && <div className="mt-1 text-xs text-faint">{hint}</div>}
    </div>
  )
}

export function KpiCard({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <Stat label={label} value={value} hint={hint} />
    </div>
  )
}

export function Progress({ value, tone = 'gold', className }: { value: number; tone?: 'gold' | 'pos' | 'neg' | 'muted'; className?: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  const bg = { gold: 'bg-gold', pos: 'bg-pos', neg: 'bg-neg', muted: 'bg-muted' }[tone]
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-surface-3', className)} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', bg)} style={{ width: `${v * 100}%` }} />
    </div>
  )
}

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'gold' | 'pos' | 'neg' | 'warn' }) {
  const cls = {
    muted: 'border-line-strong text-muted',
    gold: 'border-gold/40 text-gold-soft',
    pos: 'border-pos/40 text-pos',
    neg: 'border-neg/40 text-neg',
    warn: 'border-warn/40 text-warn',
  }[tone]
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium', cls)}>{children}</span>
}

export function Note({ children, tone = 'muted', className }: { children: ReactNode; tone?: 'muted' | 'warn' | 'neg' | 'gold'; className?: string }) {
  const cls = { muted: 'border-line text-muted', warn: 'border-warn/30 text-warn/90 bg-warn/5', neg: 'border-neg/30 text-neg bg-neg-dim/40', gold: 'border-gold/25 text-gold-soft bg-gold-dim/30' }[tone]
  return <div className={cx('rounded-xl border px-3.5 py-2.5 text-[13px] leading-relaxed', cls, className)}>{children}</div>
}

export function Disclaimer({ children }: { children?: ReactNode }) {
  return (
    <p className="text-xs leading-relaxed text-faint">
      {children ?? 'Modellrechnung mit vereinfachten Annahmen – keine Garantie, keine Anlage- oder Steuerberatung. Tatsächliche Renditen schwanken und können negativ sein.'}
    </p>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
      <div className="text-sm font-medium text-ink-2">{title}</div>
      {children && <div className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Row({ label, children, sub }: { label: ReactNode; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 last:border-0">
      <div className="min-w-0">
        <div className="truncate text-sm text-ink-2">{label}</div>
        {sub && <div className="text-xs text-faint">{sub}</div>}
      </div>
      <div className="shrink-0 text-right text-sm">{children}</div>
    </div>
  )
}

// ---- buttons --------------------------------------------------------------------------------
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' }
export function Button({ variant = 'secondary', size = 'md', className, ...p }: BtnProps) {
  const v = {
    primary: 'bg-gold text-[#16130c] hover:bg-gold-soft border-transparent font-semibold',
    secondary: 'bg-surface-2 border-line-strong text-ink hover:bg-surface-3',
    ghost: 'bg-transparent border-transparent text-ink-2 hover:bg-surface-2 hover:text-ink',
    danger: 'bg-transparent border-neg/40 text-neg hover:bg-neg-dim',
  }[variant]
  const s = size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-sm'
  return <button type="button" {...p} className={cx('inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-40', v, s, className)} />
}

export function IconButton({ label, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...p} className={cx('inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-40', className)}>
      {children}
    </button>
  )
}

// ---- inputs ---------------------------------------------------------------------------------
const inputCls = 'h-10 w-full min-w-0 rounded-lg border border-line-strong bg-surface-2 px-3 text-ink placeholder:text-faint outline-none transition-colors focus:border-gold/60'

export function Field({ label, hint, error, children, className }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block min-w-0', className)}>
      <span className="mb-1.5 block text-[12px] font-medium text-muted">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-neg">{error}</span> : hint ? <span className="mt-1 block text-xs text-faint">{hint}</span> : null}
    </label>
  )
}

export function TextInput({ value, onChange, className, ...p }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void }) {
  return <input {...p} value={value} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, className)} />
}

export function TextArea({ value, onChange, rows = 3 }: { value: string; onChange: (v: string) => void; rows?: number }) {
  return <textarea value={value} rows={rows} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, 'h-auto py-2')} />
}

/** Euro input accepting German notation; commits a number or null. */
export function MoneyInput({ value, onChange, allowNegative, placeholder = '0,00', className, autoFocus, id }: { value: number | null | undefined; onChange: (v: number | null) => void; allowNegative?: boolean; placeholder?: string; className?: string; autoFocus?: boolean; id?: string }) {
  const fmt = (v: number | null | undefined) => (v === null || v === undefined ? '' : v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }))
  const [text, setText] = useState(fmt(value))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(fmt(value))
  }, [value])
  return (
    <div className={cx('relative', className)}>
      <input
        id={id}
        inputMode="decimal"
        autoFocus={autoFocus}
        value={text}
        placeholder={placeholder}
        onFocus={(e) => {
          focused.current = true
          e.target.select()
        }}
        onBlur={() => {
          focused.current = false
          setText(fmt(value))
        }}
        onChange={(e) => {
          setText(e.target.value)
          const v = parseAmount(e.target.value)
          if (e.target.value.trim() === '') onChange(null)
          else if (v !== null) onChange(allowNegative ? v : Math.abs(v))
        }}
        className={cx(inputCls, 'num pr-8 text-right')}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-faint">€</span>
    </div>
  )
}

export function NumberInput({ value, onChange, suffix, step, min, max, className }: { value: number | null | undefined; onChange: (v: number | null) => void; suffix?: string; step?: number; min?: number; max?: number; className?: string }) {
  const [text, setText] = useState(value === null || value === undefined ? '' : String(value).replace('.', ','))
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) setText(value === null || value === undefined ? '' : String(Math.round(value * 1e6) / 1e6).replace('.', ','))
  }, [value])
  return (
    <div className={cx('relative', className)}>
      <input
        inputMode="decimal"
        value={text}
        step={step}
        onFocus={() => (focused.current = true)}
        onBlur={() => (focused.current = false)}
        onChange={(e) => {
          setText(e.target.value)
          if (e.target.value.trim() === '') return onChange(null)
          const v = parseAmount(e.target.value)
          if (v === null) return
          onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)))
        }}
        className={cx(inputCls, 'num text-right', suffix && 'pr-10')}
      />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-faint">{suffix}</span>}
    </div>
  )
}

/** Percentage input (stores a fraction, shows percent). */
export function PercentInput({ value, onChange, className, min = -100, max = 100 }: { value: number | null | undefined; onChange: (v: number) => void; className?: string; min?: number; max?: number }) {
  return <NumberInput value={value === null || value === undefined ? null : Math.round(value * 1e6) / 1e4} onChange={(v) => onChange((v ?? 0) / 100)} suffix="%" min={min} max={max} className={className} />
}

export function DateInput({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  return <input type="date" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} className={cx(inputCls, 'num', className)} />
}

export function Select<T extends string>({ value, onChange, options, className, disabled }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string; disabled?: boolean }) {
  return (
    <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)} className={cx(inputCls, 'appearance-none bg-[length:12px] bg-[right_12px_center] bg-no-repeat pr-8', className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M3 4.5l3 3 3-3' fill='none' stroke='%238a91a2' stroke-width='1.5'/%3E%3C/svg%3E\")" }}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4 py-1">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <div className="text-sm text-ink-2">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-faint">{hint}</div>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={typeof label === 'string' ? label : undefined}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-6 w-10 shrink-0 rounded-full border transition-colors', checked ? 'border-gold/60 bg-gold/80' : 'border-line-strong bg-surface-3')}
      >
        <span className={cx('absolute top-0.5 h-[18px] w-[18px] rounded-full bg-ink transition-[left]', checked ? 'left-[19px]' : 'left-0.5')} />
      </button>
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex max-w-full flex-wrap rounded-lg border border-line bg-surface-2 p-0.5" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('shrink-0 rounded-md px-2.5 font-medium transition-colors', size === 'sm' ? 'h-7 text-xs' : 'h-8 text-[13px]', value === o.value ? 'bg-surface-3 text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]' : 'text-muted hover:text-ink-2')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; badge?: number }[] }) {
  return (
    <nav className="flex flex-wrap gap-1.5 md:flex-nowrap md:gap-1 md:overflow-x-auto md:border-b md:border-line md:scrollbar-thin" aria-label="Bereiche">
      {tabs.map((t) => {
        const on = value === t.value
        return (
          <button
            key={t.value}
            type="button"
            aria-current={on ? 'page' : undefined}
            onClick={() => onChange(t.value)}
            className={cx(
              'relative flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition-colors md:text-[13.5px]',
              'md:-mb-px md:h-auto md:rounded-none md:border-0 md:border-b-2 md:px-3 md:py-2.5',
              on ? 'border-gold/60 bg-gold/10 text-ink md:border-gold md:bg-transparent' : 'border-line text-muted hover:text-ink-2 md:border-transparent',
            )}
          >
            {t.label}
            {!!t.badge && <span className="rounded-full bg-gold/20 px-1.5 text-[10px] text-gold-soft">{t.badge}</span>}
          </button>
        )
      })}
    </nav>
  )
}

// ---- overlay --------------------------------------------------------------------------------
export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  // portal: page animations create stacking contexts that would trap the sheet below the bottom nav
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cx('sheet-in relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-line-strong bg-surface sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
          <IconButton label="Schließen" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scrollbar-thin">{children}</div>
        {footer && <div className="pb-safe flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** Simple confirm dialog state helper. */
export function useConfirm() {
  const [state, setState] = useState<{ text: ReactNode; action: () => void; label?: string } | null>(null)
  const ui = (
    <Sheet open={!!state} onClose={() => setState(null)} title="Bitte bestätigen" footer={
      <>
        <Button variant="ghost" onClick={() => setState(null)}>Abbrechen</Button>
        <Button variant="danger" onClick={() => { state?.action(); setState(null) }}>{state?.label ?? 'Löschen'}</Button>
      </>
    }>
      <div className="text-sm leading-relaxed text-ink-2">{state?.text}</div>
    </Sheet>
  )
  return { ask: (text: ReactNode, action: () => void, label?: string) => setState({ text, action, label }), ui }
}

// ---- toast ----------------------------------------------------------------------------------
type ToastMsg = { id: number; text: string; tone: 'ok' | 'err' }
let pushToast: ((t: ToastMsg) => void) | null = null
let toastId = 0
export function toast(text: string, tone: 'ok' | 'err' = 'ok') {
  pushToast?.({ id: ++toastId, text, tone })
}
export function Toaster() {
  const [list, setList] = useState<ToastMsg[]>([])
  useEffect(() => {
    pushToast = (t) => {
      setList((l) => [...l.slice(-1), t])
      setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), 3000)
    }
    return () => {
      pushToast = null
    }
  }, [])
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={cx('sheet-in pointer-events-auto max-w-md rounded-xl border bg-surface-2 px-4 py-2.5 text-sm shadow-lg', t.tone === 'ok' ? 'border-line-strong text-ink' : 'border-neg/50 text-neg')}>
          {t.text}
        </div>
      ))}
    </div>
  )
}

// ---- table ----------------------------------------------------------------------------------
export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cx('-mx-4 overflow-x-auto px-4 scrollbar-thin sm:mx-0 sm:px-0', className)}>
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left text-[11.5px] uppercase tracking-[0.06em] text-faint">
            {head.map((h, i) => (
              <th key={i} className={cx('whitespace-nowrap py-2 pr-3 font-medium', i > 0 && 'text-right')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export const td = 'py-2.5 pr-3 text-right num whitespace-nowrap'
export const tdFirst = 'py-2.5 pr-3 text-left'
