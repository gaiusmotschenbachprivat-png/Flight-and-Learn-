import { useEffect, useState, type ReactNode } from 'react'
import { useStore, update } from '../db/store'
import { addDays, diffDays, today, weekday } from '../lib/dates'
import { fmtDateTime } from '../lib/format'
import { Logo, NavIcon } from './icons'
import { cx, Sheet } from './kit'
import { openQuickExpense, openQuickIncome, QuickExpenseHost } from './quick'
import { go, ROUTES, type RouteId } from './router'

const MOBILE_MAIN: RouteId[] = ['dashboard', 'cashflow', 'konten', 'investments']

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  )
}

function SaveState() {
  const { saving, lastSavedAt, saveError } = useStore()
  if (saveError) return <span className="text-neg">{saveError}</span>
  if (saving) return <span>Speichert verschlüsselt …</span>
  return <span>{lastSavedAt ? `Gespeichert ${fmtDateTime(lastSavedAt).split(', ')[1] ?? ''}` : 'Lokal verschlüsselt'}</span>
}

function useReminders() {
  const db = useStore((s) => s.db)!
  const days = db.settings.backupReminderDays
  const last = db.settings.lastBackupAt
  const ageDays = diffDays((last ?? db.createdAt).slice(0, 10), today())
  const snoozed = !!db.settings.backupSnoozeUntil && db.settings.backupSnoozeUntil > today()
  const backupDue = days > 0 && !snoozed && (last ? ageDays >= days : ageDays >= 1)
  const lastReview = [...db.reviews].sort((a, b) => (a.date < b.date ? 1 : -1))[0]
  const reviewDue = weekday(today()) === 0 && lastReview?.date !== today()
  return { backupDue, reviewDue, neverBackedUp: !last }
}

export function Shell({ route, children }: { route: RouteId; children: ReactNode }) {
  const hide = useStore((s) => s.db?.settings.hideAmounts ?? false)
  const [more, setMore] = useState(false)
  const { backupDue, reviewDue, neverBackedUp } = useReminders()
  useEffect(() => setMore(false), [route])
  const toggleHide = () => update((d) => void (d.settings.hideAmounts = !d.settings.hideAmounts))

  return (
    <div className="min-h-dvh bg-bg md:flex">
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-line bg-[#0c1018] md:flex">
        <div className="flex items-center gap-2.5 px-5 pb-6 pt-6">
          <Logo size={30} />
          <div>
            <div className="text-[15px] font-semibold tracking-[0.18em] text-ink">WEALTH</div>
            <div className="text-[11px] text-faint">Privates Vermögens-Cockpit</div>
          </div>
        </div>
        <div className="space-y-2 px-3 pb-4">
          <button onClick={() => openQuickIncome()} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-pos/40 bg-pos/10 text-sm font-semibold text-pos hover:bg-pos/15">
            <NavIcon id="plus" /> Einnahme eintragen
          </button>
          <button onClick={() => openQuickExpense()} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-gold text-sm font-semibold text-[#16130c] hover:bg-gold-soft">
            <NavIcon id="plus" /> Ausgabe eintragen
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 scrollbar-thin">
          {ROUTES.map((r) => (
            <a
              key={r.id}
              href={`#/${r.id}`}
              className={cx('flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition-colors', route === r.id ? 'bg-surface-2 text-ink' : 'text-muted hover:bg-surface hover:text-ink-2')}
            >
              <span className={route === r.id ? 'text-gold' : ''}>
                <NavIcon id={r.id} />
              </span>
              <span className="truncate">{r.label}</span>
              {r.id === 'review' && reviewDue && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-gold" />}
            </a>
          ))}
        </nav>
        <div className="space-y-2 border-t border-line px-4 py-4 text-[11.5px] text-faint">
          <SaveState />
          <div className="flex gap-1.5">
            <button onClick={toggleHide} className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line text-muted hover:text-ink" title="Beträge verbergen">
              <EyeIcon off={hide} /> {hide ? 'Beträge zeigen' : 'Beträge verbergen'}
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* mobile top bar */}
        <div className="pt-safe sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur md:hidden">
          <div className="flex h-12 items-center justify-between px-4">
            <a href="#/dashboard" className="flex items-center gap-2">
              <Logo size={24} />
              <span className="text-[13px] font-semibold tracking-[0.18em]">WEALTH</span>
            </a>
            <div className="flex items-center gap-1.5 text-muted">
              <button onClick={toggleHide} aria-label={hide ? 'Beträge zeigen' : 'Beträge verbergen'} className="flex h-9 w-9 items-center justify-center rounded-lg hover:text-ink">
                <EyeIcon off={hide} />
              </button>
              <button onClick={() => openQuickExpense()} className="flex h-9 items-center gap-1 rounded-full bg-gold pl-2.5 pr-3.5 text-[13px] font-semibold text-[#16130c]">
                <NavIcon id="plus" /> Ausgabe
              </button>
            </div>
          </div>
        </div>

        {backupDue && (
          <div className="mx-auto max-w-[1240px] px-4 pt-4 sm:px-6 lg:px-10">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/25 bg-gold-dim/30 px-4 py-2.5 text-[13px] text-gold-soft">
              <span>{neverBackedUp ? 'Deine Daten liegen nur auf diesem Gerät. Erstelle eine Sicherung.' : 'Die letzte Sicherung ist schon eine Weile her.'}</span>
              <span className="flex gap-3">
                <button className="font-medium underline-offset-2 hover:underline" onClick={() => go('einstellungen', 'daten')}>
                  Jetzt sichern
                </button>
                <button className="text-muted hover:text-ink" onClick={() => update((d) => void (d.settings.backupSnoozeUntil = addDays(today(), 7)))}>
                  In 7 Tagen erinnern
                </button>
              </span>
            </div>
          </div>
        )}

        <main>{children}</main>
      </div>

      {/* mobile bottom navigation */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[#0c1018]/95 backdrop-blur md:hidden">
        <div className="grid h-[58px] grid-cols-5">
          {MOBILE_MAIN.map((id) => {
            const r = ROUTES.find((x) => x.id === id)!
            return (
              <a key={id} href={`#/${id}`} className={cx('flex flex-col items-center justify-center gap-0.5 text-[10.5px]', route === id ? 'text-gold-soft' : 'text-faint')}>
                <NavIcon id={id} />
                {r.short}
              </a>
            )
          })}
          <button onClick={() => setMore(true)} className={cx('relative flex flex-col items-center justify-center gap-0.5 text-[10.5px]', !MOBILE_MAIN.includes(route) ? 'text-gold-soft' : 'text-faint')}>
            <NavIcon id="more" />
            Mehr
            {reviewDue && <span className="absolute right-[30%] top-2 h-1.5 w-1.5 rounded-full bg-gold" />}
          </button>
        </div>
      </nav>
      <QuickExpenseHost />
      <Sheet open={more} onClose={() => setMore(false)} title="Menü">
        <div className="grid grid-cols-1 gap-1 pb-2">
          {ROUTES.filter((r) => !MOBILE_MAIN.includes(r.id)).map((r) => (
            <a key={r.id} href={`#/${r.id}`} onClick={() => setMore(false)} className={cx('flex items-center gap-3 rounded-xl px-3 py-3 text-[15px]', route === r.id ? 'bg-surface-2 text-ink' : 'text-ink-2')}>
              <span className="text-gold">
                <NavIcon id={r.id} />
              </span>
              {r.label}
              {r.id === 'review' && reviewDue && <span className="ml-auto text-xs text-gold-soft">heute fällig</span>}
            </a>
          ))}
          <div className="mt-3 border-t border-line px-3 pt-3 text-xs text-faint">
            <SaveState />
          </div>
        </div>
      </Sheet>
    </div>
  )
}
