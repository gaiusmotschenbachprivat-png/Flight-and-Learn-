// Ticket: (once) passenger profile → seat → boarding pass → redeem animation → straight into the flight.
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../store/appStore'
import { useProfile } from '../../store/profileStore'
import { engineFor, useActiveEngine } from '../../store/simulation'
import { retimeForTakeoffNow } from '../../sim/FlightPlanner'
import { AIRCRAFT } from '../../data/aircraft'
import { boardingGroupFor, buildSeatMap } from '../../data/seatMap'
import type { FlightPlan, SeatAssignment } from '../../types'
import { requestNotifications } from '../../lib/background'
import { formatDuration } from '../../lib/time'
import { Badge, Button, Panel } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { ProfileForm } from './ProfileForm'
import { SeatSelection } from './SeatSelection'
import { BoardingPassCard, makeBoardingPass, type RedeemStage } from './BoardingPassCard'
import { StepHeader } from './StepHeader'

export function TicketScreen() {
  const plan = useApp((s) => s.plan)!
  const profile = useProfile((s) => s.profile)
  const seat = useApp((s) => s.seat)
  const pass = useApp((s) => s.boardingPass)
  const setPass = useApp((s) => s.setBoardingPass)
  const setSeat = useApp((s) => s.setSeat)
  const engine = useActiveEngine()
  const [editProfile, setEditProfile] = useState(false)
  const [pickSeat, setPickSeat] = useState(false)
  const study = engine?.sessionDuration ?? 0

  // Just sit down: a free window seat is assigned automatically (can be changed).
  useEffect(() => {
    if (!seat) {
      const auto = autoSeat(plan)
      if (auto) setSeat(auto)
    }
  }, [seat, plan, setSeat])

  useEffect(() => {
    if (profile && seat && !pass) setPass(makeBoardingPass(plan, profile, seat, boardingGroupFor(seat, plan.aircraftId), AIRCRAFT[plan.aircraftId].boardingMinutes))
  }, [profile, seat, pass, plan, setPass])

  const step = !profile || editProfile ? 'profile' : pickSeat || !seat ? 'seat' : 'pass'

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl p-3 sm:p-5">
        {/* flight strip */}
        <div className="panel mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xl font-semibold">{plan.origin.iata}</span>
            <Icon name="plane" size={16} className="rotate-90 text-accent" />
            <span className="font-mono text-xl font-semibold">{plan.destination.iata}</span>
          </div>
          <div className="text-[13px] text-fg-muted">
            {plan.origin.city} → {plan.destination.city}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2 text-[12px] text-fg-muted">
            <Badge tone="accent">{plan.flightNumber}</Badge>
            <span>{AIRCRAFT[plan.aircraftId].name}</span>
            <span className="text-fg-dim">·</span>
            <span className="flex items-center gap-1 text-white">
              <Icon name="clock" size={13} /> Lernzeit {formatDuration(study)}
            </span>
          </div>
        </div>

        {profile && !editProfile && (
          <div className="mb-4 flex items-center gap-3 px-1 text-[13px] text-fg-muted">
            <Icon name="user" size={15} />
            <span>
              Passagier <span className="text-white">{profile.firstName} {profile.lastName}</span>
            </span>
            <button className="text-accent hover:underline" onClick={() => setEditProfile(true)}>
              ändern
            </button>
            {seat && (
              <>
                <span className="text-fg-dim">·</span>
                <span>
                  Sitz <span className="text-white">{seat.id}</span>
                </span>
                {!pickSeat && (
                  <button className="text-accent hover:underline" onClick={() => setPickSeat(true)}>
                    anderen Platz wählen
                  </button>
                )}
              </>
            )}
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            {step === 'profile' && <ProfileForm onDone={() => setEditProfile(false)} onCancel={profile ? () => setEditProfile(false) : undefined} />}
            {step === 'seat' && <SeatSelection onDone={() => setPickSeat(false)} />}
            {step === 'pass' && pass && profile && seat && <RedeemTicket study={study} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

function RedeemTicket({ study }: { study: number }) {
  const plan = useApp((s) => s.plan)!
  const profile = useProfile((s) => s.profile)!
  const seat = useApp((s) => s.seat)!
  const pass = useApp((s) => s.boardingPass)!
  const redeem = useApp((s) => s.redeemTicket)
  const [stage, setStage] = useState<RedeemStage>('idle')
  const [leaving, setLeaving] = useState(false)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  const start = () => {
    if (stage !== 'idle') return
    requestNotifications()
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms))
    setStage('scan')
    at(1700, () => setStage('ok'))
    at(2700, () => setStage('tear'))
    at(3900, () => setLeaving(true))
    at(4700, () => {
      const startT = engineFor(plan).startT
      redeem(retimeForTakeoffNow(plan, startT))
    })
  }

  const caption = {
    idle: 'Bereit? Sobald du das Ticket einlöst, hebt das Flugzeug ab und deine Lernzeit beginnt.',
    scan: 'Ticket wird gescannt …',
    ok: 'Ticket gültig – willkommen an Bord!',
    tear: 'Gute Reise und viel Erfolg beim Lernen.',
  }[stage]

  return (
    <Panel className="overflow-hidden p-5 sm:p-7">
      <StepHeader eyebrow="Letzter Schritt" title="Dein Ticket">
        {caption}
      </StepHeader>
      <motion.div
        initial={{ opacity: 0, y: 24, rotateX: 12 }}
        animate={leaving ? { opacity: 0, y: -80, scale: 0.92 } : { opacity: 1, y: 0, rotateX: 0, scale: 1 }}
        transition={{ duration: leaving ? 0.7 : 0.7, ease: [0.22, 1, 0.36, 1] }}
        style={{ perspective: 1000 }}
      >
        <BoardingPassCard plan={plan} passenger={profile} seat={seat} pass={pass} studyTimeS={study} stage={stage} />
      </motion.div>
      <div className="mt-8 flex flex-col items-center gap-2">
        <Button size="lg" icon={stage === 'idle' ? 'scan' : 'check'} disabled={stage !== 'idle'} onClick={start} className="min-w-[240px]">
          {stage === 'idle' ? 'Ticket einlösen' : stage === 'scan' ? 'Wird geprüft …' : 'Eingelöst'}
        </Button>
        <span className="text-[11.5px] text-fg-dim">Lernzeit {formatDuration(study)} · Pausen sind jederzeit möglich</span>
      </div>
    </Panel>
  )
}

function autoSeat(plan: FlightPlan): SeatAssignment | null {
  const rows = buildSeatMap(plan.aircraftId, plan.id)
  const pick = rows
    .filter((r) => r.cabin === 'Y' && !r.exit)
    .flatMap((r) => r.seats)
    .filter((s) => !s.occupied && s.position === 'window')
    .sort((a, b) => a.row - b.row)[0]
  if (!pick) return null
  const { occupied: _o, col: _c, category: _cat, ...seat } = pick
  void _o
  void _c
  void _cat
  return seat
}
