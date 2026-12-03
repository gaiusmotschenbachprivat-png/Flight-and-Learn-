import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { AirportDatabase } from './data/airportDatabase'
import { MapVisualization, useMap } from './map/MapVisualization'
import { useApp } from './store/appStore'
import { engineFor, useActiveEngine } from './store/simulation'
import { createPlanNow, validateSelection } from './sim/FlightPlanner'
import { TopBar } from './features/shell/TopBar'
import { FlightPlannerScreen } from './features/planner/FlightPlannerScreen'
import { TicketScreen } from './features/ticket/TicketScreen'
import { FlightView } from './features/flight/FlightView'
import { FlightSummary } from './features/summary/FlightSummary'
import { StatisticsDashboard } from './features/logbook/StatisticsDashboard'
import { Button, Spinner } from './components/ui'
import { Icon } from './components/Icon'

function useMediaQuery(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const fn = () => setM(mq.matches)
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [q])
  return m
}

export default function App() {
  const [dbState, setDbState] = useState<'loading' | 'ready' | 'error'>(AirportDatabase.ready ? 'ready' : 'loading')
  const [dbError, setDbError] = useState('')
  const screen = useApp((s) => s.screen)
  const plan = useApp((s) => s.plan)
  const ticketRedeemed = useApp((s) => s.ticketRedeemed)
  const go = useApp((s) => s.go)
  const draft = useApp((s) => s.draft)
  const wide = useMediaQuery('(min-width: 1100px)')
  const mapError = useMap((s) => s.error)

  const load = () => {
    setDbState('loading')
    AirportDatabase.load()
      .then(() => setDbState('ready'))
      .catch((e: Error) => {
        setDbError(e.message)
        setDbState('error')
      })
  }
  useEffect(load, [])

  // Route guards: every step requires the previous one to be complete.
  useEffect(() => {
    if (screen === 'ticket' && !plan) go('plan')
    if (screen === 'flight' && (!plan || !ticketRedeemed)) go(plan ? 'ticket' : 'plan')
    if (screen === 'summary' && !plan) go('plan')
    if (!(['plan', 'ticket', 'flight', 'summary', 'logbook'] as string[]).includes(screen)) go('plan')
  }, [screen, plan, ticketRedeemed, go])

  // Planner preview: build a provisional engine from the draft so the globe shows the route.
  const previewEngine = useMemo(() => {
    if (dbState !== 'ready' || screen !== 'plan') return null
    const { origin, destination, aircraftId } = draft
    if (!origin || !destination) return null
    if (!validateSelection(origin, destination, aircraftId).ok) return null
    try {
      return engineFor(createPlanNow(origin, destination, aircraftId, '-preview'))
    } catch {
      return null
    }
  }, [dbState, screen, draft])
  const activeEngine = useActiveEngine()
  const mapEngine = screen === 'plan' ? previewEngine : screen === 'logbook' ? null : activeEngine

  const stage = screen === 'flight' ? 'flight' : mapEngine ? 'preview' : 'ambient'
  const viewShift = screen === 'plan' && wide ? (previewEngine ? 0.02 : 0.14) : 0
  // non-map screens sit on a softly dimmed map
  const dim = screen === 'plan' || screen === 'flight' ? 0 : screen === 'logbook' ? 0.7 : 0.55

  return (
    <div className="relative h-full w-full overflow-hidden bg-ink-950">
      <div className="absolute inset-0">
        <MapVisualization engine={mapEngine} stage={stage} viewShift={viewShift} focus={screen === 'plan' ? draft.origin : null} />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-ink-950 transition-opacity duration-700" style={{ opacity: dim }} />

      <div className="relative z-10 flex h-full flex-col">
        <TopBar />
        <main className="relative min-h-0 flex-1">
          {dbState === 'loading' && (
            <div className="grid h-full place-items-center">
              <div className="flex items-center gap-3 text-fg-muted">
                <Spinner /> Lade weltweite Flughafendatenbank …
              </div>
            </div>
          )}
          {dbState === 'error' && (
            <div className="grid h-full place-items-center p-6">
              <div className="panel max-w-md p-6 text-center">
                <Icon name="alert" size={28} className="mx-auto text-bad" />
                <h2 className="mt-3 text-lg font-semibold">Daten konnten nicht geladen werden</h2>
                <p className="mt-2 text-sm text-fg-muted">{dbError}</p>
                <Button className="mt-5" icon="restart" onClick={load}>
                  Erneut versuchen
                </Button>
              </div>
            </div>
          )}
          {dbState === 'ready' && (
            <AnimatePresence mode="wait">
              <motion.div
                key={screen}
                className="absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
              >
                {screen === 'plan' && <FlightPlannerScreen previewEngine={previewEngine} />}
                {screen === 'ticket' && plan && <TicketScreen />}
                {screen === 'flight' && plan && ticketRedeemed && <FlightView />}
                {screen === 'summary' && plan && <FlightSummary />}
                {screen === 'logbook' && <StatisticsDashboard />}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>
      {mapError && (
        <div className="absolute bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-warn/30 bg-ink-900/90 px-4 py-2 text-xs text-warn">{mapError}</div>
      )}
    </div>
  )
}
