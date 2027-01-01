// Tiny hash router: #/route/sub — works on GitHub Pages without server rewrites.
import { useEffect, useState } from 'react'

export type RouteId = 'dashboard' | 'konten' | 'cashflow' | 'investments' | 'prognose' | 'review' | 'einstellungen'

export const ROUTES: { id: RouteId; label: string; short: string }[] = [
  { id: 'dashboard', label: 'Übersicht', short: 'Übersicht' },
  { id: 'cashflow', label: 'Einnahmen & Ausgaben', short: 'Ein & Aus' },
  { id: 'konten', label: 'Konten', short: 'Konten' },
  { id: 'investments', label: 'Investments', short: 'Invest' },
  { id: 'prognose', label: 'Planung & Ziele', short: 'Planung' },
  { id: 'review', label: 'Weekly Review', short: 'Review' },
  { id: 'einstellungen', label: 'Einstellungen', short: 'Einstellungen' },
]

/** old addresses that now live under another page */
const ALIASES: Record<string, [RouteId, string]> = { ziele: ['prognose', 'ziele'], fi: ['prognose', 'fi'] }

function parse(): { route: RouteId; sub: string } {
  let [r = 'dashboard', sub = ''] = window.location.hash.replace(/^#\/?/, '').split('/')
  if (ALIASES[r]) [r, sub] = ALIASES[r]
  const route = (ROUTES.some((x) => x.id === r) ? r : 'dashboard') as RouteId
  return { route, sub: decodeURIComponent(sub) }
}

export function useRoute() {
  const [state, setState] = useState(parse)
  useEffect(() => {
    const on = () => {
      setState(parse())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return state
}

export function go(route: RouteId, sub?: string) {
  const h = `#/${route}${sub ? `/${encodeURIComponent(sub)}` : ''}`
  if (window.location.hash !== h) window.location.hash = h
}

/** Sub-tab synced with the URL (e.g. #/cashflow/import). */
export function useSubTab<T extends string>(allowed: readonly T[], fallback: T): [T, (t: T) => void] {
  const { route, sub } = useRoute()
  const value = (allowed as readonly string[]).includes(sub) ? (sub as T) : fallback
  return [value, (t: T) => go(route, t)]
}
