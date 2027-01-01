import type { ReactNode } from 'react'
import { LANGUAGES } from '../content'
import { useStore } from '../db/store'
import { IconChart, IconHome, IconLearn, IconRepeat, IconSettings, IconWords } from './icons'
import { cx } from './kit'
import { navigate, useRoute } from './router'
import { Flame } from './Companion'

export const NAV = [
  { id: 'home', label: 'Home', icon: IconHome },
  { id: 'learn', label: 'Lernen', icon: IconLearn },
  { id: 'review', label: 'Wiederholen', short: 'Wiederh.', icon: IconRepeat },
  { id: 'words', label: 'Wortschatz', icon: IconWords },
  { id: 'progress', label: 'Fortschritt', icon: IconChart },
  { id: 'settings', label: 'Einstellungen', short: 'Optionen', icon: IconSettings },
] as const

export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cx('flex items-center gap-2.5', className)}>
      <Flame size={22} />
      <span className="font-display text-[21px] font-medium tracking-[0.14em] text-ink">LINGUA</span>
    </div>
  )
}

export function Shell({ children, badge }: { children: ReactNode; badge?: Partial<Record<string, number>> }) {
  const route = useRoute()
  const active = route.path[0] ?? 'home'
  const lang = useStore((s) => s.profile.targetLang)
  const name = useStore((s) => s.profile.name)
  return (
    <div className="min-h-dvh bg-bg">
      {/* sidebar – tablets in landscape and desktops */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-surface/60 px-4 pb-5 pt-7 backdrop-blur nav:flex">
        <Wordmark className="px-3" />
        <nav className="mt-10 flex flex-col gap-1" aria-label="Hauptnavigation">
          {NAV.map((n) => {
            const on = active === n.id
            const Icon = n.icon
            const b = badge?.[n.id]
            return (
              <a
                key={n.id}
                href={`#/${n.id}`}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  'group flex h-11 items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium transition',
                  on ? 'bg-surface-2 text-ink' : 'text-muted hover:bg-surface-2/60 hover:text-ink',
                )}
              >
                <Icon size={20} className={on ? 'text-primary' : ''} />
                <span className="flex-1">{n.label}</span>
                {!!b && <span className="tabular rounded-full bg-sand-soft px-2 text-[12px] leading-5 text-sand">{b}</span>}
              </a>
            )
          })}
        </nav>
        <div className="mt-auto">
          <button
            onClick={() => navigate('settings')}
            className="flex w-full items-center gap-3 rounded-[14px] border border-line bg-surface px-3 py-3 text-left transition hover:border-line-strong"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-primary font-display text-[14px] text-on-primary">{LANGUAGES[lang].mono}</span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-medium text-ink">{LANGUAGES[lang].name}</span>
              <span className="block truncate text-[12.5px] text-muted">{name || 'Dein Kurs'}</span>
            </span>
          </button>
        </div>
      </aside>

      <main className="nav:pl-[248px]">
        <div className="safe-top mx-auto w-full max-w-[1080px] px-5 pb-32 pt-7 sm:px-8 sm:pt-10 nav:pb-16">{children}</div>
      </main>

      {/* bottom tab bar – phones and tablets in portrait */}
      <nav
        aria-label="Hauptnavigation"
        className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(env(safe-area-inset-bottom),10px)] nav:hidden"
      >
        <div className="mx-auto flex max-w-[640px] items-stretch justify-between rounded-[22px] border border-line bg-[var(--glass)] px-1.5 py-1.5 shadow-lg backdrop-blur-xl">
          {NAV.map((n) => {
            const on = active === n.id
            const Icon = n.icon
            const b = badge?.[n.id]
            return (
              <a
                key={n.id}
                href={`#/${n.id}`}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  'relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-[16px] py-1.5 transition',
                  on ? 'bg-surface-2 text-ink' : 'text-muted',
                )}
              >
                <Icon size={21} className={on ? 'text-primary' : ''} />
                <span className="w-full truncate text-center text-[10px] font-medium tracking-[-0.02em]">{'short' in n ? (<><span className="sm:hidden">{n.short}</span><span className="hidden sm:inline">{n.label}</span></>) : n.label}</span>
                {!!b && <span className="absolute right-[18%] top-1 h-2 w-2 rounded-full bg-sand" aria-label={`${b} offen`} />}
              </a>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
