import { lazy, Suspense, useEffect } from 'react'
import { useStore } from './db/store'
import { StartScreen } from './pages/Lock'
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

/** Saves pending changes when the app goes to the background. */
function useFlushOnHide() {
  useEffect(() => {
    const onVis = () => void (document.visibilityState === 'hidden' && useStore.getState().flush())
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])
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
  useFlushOnHide()

  if (status === 'loading') return <div className="min-h-dvh bg-bg" />
  if (status !== 'unlocked')
    return (
      <>
        <StartScreen />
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
