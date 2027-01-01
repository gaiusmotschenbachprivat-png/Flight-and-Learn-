import { useSyncExternalStore } from 'react'

export interface Route {
  path: string[]
  query: URLSearchParams
}

function parse(): Route {
  const h = window.location.hash.replace(/^#\/?/, '')
  const [p, q] = h.split('?')
  return { path: p ? p.split('/').filter(Boolean).map(decodeURIComponent) : [], query: new URLSearchParams(q ?? '') }
}

let current = parse()
const listeners = new Set<() => void>()
window.addEventListener('hashchange', () => {
  current = parse()
  listeners.forEach((l) => l())
})

export function useRoute(): Route {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
  )
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  const target = to.startsWith('#') ? to : `#/${to.replace(/^\//, '')}`
  if (opts.replace) {
    history.replaceState(null, '', target)
    current = parse()
    listeners.forEach((l) => l())
  } else {
    window.location.hash = target
  }
}

// in-app history depth: only go "back" when we navigated inside the app before
let depth = 0
window.addEventListener('hashchange', () => depth++)

export function back(fallback = 'home') {
  if (depth > 0) {
    depth -= 2 // the back navigation itself fires another hashchange
    history.back()
  } else navigate(fallback)
}
