import { lazy, Suspense, useEffect } from 'react'
import { useStore } from './db/store'
import { LockScreen } from './pages/Lock'
import { Shell } from './ui/Shell'
import { Toaster } from './ui/kit'
import { useRoute, type RouteId } from './ui/router'

const pages: Record<RouteId, React.LazyExoticComponent<() => React.JSX.Element>> = {
  dashboard: lazy(() => import('./pages/Dashboard')),
  konten: lazy(() => import('./pages/Accounts')),
  cashflow: lazy(() => import('./pages/Cashflow')),
  investments: lazy(() => import('./pages/Investments')),
  prognose: lazy(() => import('./pages/Forecast')),
  ziele: lazy(() => import('./pages/Goals')),
  fi: lazy(() => import('./pages/Independence')),
  review: lazy(() => import('./pages/Review')),
  einstellungen: lazy(() => import('./pages/Settings')),
}

function useAutoLock() {
  const status = useStore((s) => s.status)
  const minutes = useStore((s) => s.db?.settings.autoLockMinutes ?? 5)
  useEffect(() => {
    if (status !== 'unlocked' || !minutes) return
    let last = Date.now()
    const bump = () => (last = Date.now())
    const check = () => {
      if (Date.now() - last > minutes * 60_000) useStore.getState().lock()
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart']
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    const onVis = () => (document.visibilityState === 'visible' ? check() : void useStore.getState().flush())
    document.addEventListener('visibilitychange', onVis)
    const iv = setInterval(check, 10_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump))
      document.removeEventListener('visibilitychange', onVis)
      clearInterval(iv)
    }
  }, [status, minutes])
}

export function App() {
  const status = useStore((s) => s.status)
  const { route } = useRoute()
  useEffect(() => {
    void useStore.getState().init()
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (useStore.getState().saving) e.preventDefault()
      void useStore.getState().flush()
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [])
  useAutoLock()

  if (status === 'loading') return <div className="min-h-dvh bg-bg" />
  if (status !== 'unlocked')
    return (
      <>
        <LockScreen />
        <Toaster />
      </>
    )
  const P = pages[route]
  return (
    <Shell route={route}>
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <P key={route} />
      </Suspense>
      <Toaster />
    </Shell>
  )
}
