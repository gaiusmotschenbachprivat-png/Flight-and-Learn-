import { motion } from 'framer-motion'
import { useEffect } from 'react'
import { useApp } from '../../store/appStore'
import { AIRCRAFT } from '../../data/aircraft'
import { boardingGroupFor } from '../../data/seatMap'
import { Button, Panel } from '../../components/ui'
import { StepHeader } from './CheckInSystem'
import { BoardingPassCard, makeBoardingPass } from './BoardingPassCard'

export function BoardingPassStep() {
  const plan = useApp((s) => s.plan)!
  const passenger = useApp((s) => s.passenger)!
  const seat = useApp((s) => s.seat)!
  const pass = useApp((s) => s.boardingPass)
  const setPass = useApp((s) => s.setBoardingPass)
  const go = useApp((s) => s.go)

  useEffect(() => {
    if (!pass) setPass(makeBoardingPass(plan, passenger, seat, boardingGroupFor(seat, plan.aircraftId), AIRCRAFT[plan.aircraftId].boardingMinutes))
  }, [pass, plan, passenger, seat, setPass])

  return (
    <Panel className="p-5 sm:p-7">
      <StepHeader eyebrow="Schritt 5 von 5" title="Deine Bordkarte">
        Der Check-in ist abgeschlossen. Halte deine Bordkarte am Gate bereit.
      </StepHeader>
      {pass && (
        <motion.div initial={{ opacity: 0, y: 24, rotateX: 12 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} style={{ perspective: 1000 }}>
          <BoardingPassCard plan={plan} passenger={passenger} seat={seat} pass={pass} />
        </motion.div>
      )}
      <div className="mt-6 flex justify-end">
        <Button size="lg" iconRight="arrowRight" disabled={!pass} onClick={() => go('boarding')}>
          Zum Gate {plan.gate}
        </Button>
      </div>
    </Panel>
  )
}
