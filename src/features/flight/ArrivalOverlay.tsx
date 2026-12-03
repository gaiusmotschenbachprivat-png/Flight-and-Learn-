// Arrival overlay: celebrates the completed study session.
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import type { FlightSimulationEngine, FlightSnapshot } from '../../sim/FlightSimulationEngine'
import { formatLocalDate, formatLocalTime, formatDuration } from '../../lib/time'
import { Button } from '../../components/ui'
import { Icon } from '../../components/Icon'

/** Arrival overlay shown once the study session (flight) is complete. */
export function ArrivalOverlay({ engine, snap, onSummary }: { engine: FlightSimulationEngine; snap: FlightSnapshot; onSummary: () => void }) {
  const [dismissed, setDismissed] = useState(false)
  const wasComplete = useRef(snap.complete)
  useEffect(() => {
    if (!snap.complete) {
      setDismissed(false)
      wasComplete.current = false
    }
  }, [snap.complete])
  const d = engine.plan.destination
  const show = snap.complete && !dismissed
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }} className="pointer-events-auto absolute inset-0 z-40 grid place-items-center bg-ink-950/55 p-4 backdrop-blur-[3px]">
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.9, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="panel relative w-full max-w-xl overflow-hidden p-7 text-center sm:p-10"
          >
            <motion.div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.4, delay: 0.6 }} />
            <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 16, delay: 0.6 }} className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-accent to-accent-strong text-white shadow-[0_12px_40px_-10px_rgba(47,134,255,0.9)]">
              <Icon name="landing" size={30} />
            </motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="eyebrow mt-6">
              {engine.plan.flightNumber} · Gelandet auf Piste {engine.route.arrRunway.ident}
            </motion.div>
            <motion.h2 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05 }} className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Geschafft! Willkommen in {d.city || d.name}
            </motion.h2>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} className="mt-3 text-[14px] text-fg-muted">
              Du hast <span className="font-semibold text-white">{formatDuration(engine.sessionDuration)}</span> konzentriert gelernt.
              <br />
              Ortszeit in {d.city || d.iata}: {formatLocalTime(snap.utc, d.timezone)} · {formatLocalDate(snap.utc, d.timezone, 'long')}
            </motion.p>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }} className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
              <Button size="lg" iconRight="arrowRight" onClick={onSummary}>
                Zusammenfassung
              </Button>
              <Button size="lg" variant="secondary" onClick={() => setDismissed(true)}>
                Noch umsehen
              </Button>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
