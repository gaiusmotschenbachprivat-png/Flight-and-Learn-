// Digital boarding pass with a QR code that encodes an IATA BCBP (Resolution 792) style string.
import QRCode from 'qrcode'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import type { BoardingPass, FlightPlan, Passenger, SeatAssignment } from '../../types'
import { CABIN_SHORT } from '../../data/aircraft'
import { formatDuration, formatLocalTime } from '../../lib/time'
import { Icon } from '../../components/Icon'
import { AIRLINE } from '../../sim/FlightPlanner'
import { seededUnit } from '../../sim/FlightSimulationEngine'

type PassengerName = Pick<Passenger, 'firstName' | 'lastName'>

/** Stages of the redemption animation. */
export type RedeemStage = 'idle' | 'scan' | 'ok' | 'tear'

const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function makeBoardingPass(plan: FlightPlan, passenger: PassengerName, seat: SeatAssignment, group: number, boardingMinutes: number): BoardingPass {
  const seed = plan.id + passenger.lastName + seat.id
  let pnr = ''
  for (let i = 0; i < 6; i++) pnr += ALNUM[Math.floor(seededUnit(seed + i) * ALNUM.length)]
  const sequence = 1 + Math.floor(seededUnit(seed + 'seq') * 280)
  const name = `${passenger.lastName}/${passenger.firstName}`
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z/ ]/g, '')
    .slice(0, 20)
    .padEnd(20, ' ')
  const flightNo = plan.flightNumber.replace(/\D/g, '').padStart(4, '0').padEnd(5, ' ')
  const d = new Date(plan.departureUtc)
  const julian = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86_400_000)
  const seatStr = `${String(seat.row).padStart(3, '0')}${seat.letter}`
  const barcode = `M1${name}E${pnr.padEnd(7, ' ')}${plan.origin.iata}${plan.destination.iata}${AIRLINE.code.padEnd(3, ' ')}${flightNo}${String(julian).padStart(3, '0')}${seat.cabin}${seatStr}${String(sequence).padStart(4, '0')} 100`
  return {
    boardingGroup: group,
    boardingTimeUtc: plan.departureUtc - boardingMinutes * 60_000,
    sequence,
    bookingRef: pnr,
    barcode,
  }
}

export function BoardingPassCard({
  plan,
  passenger,
  seat,
  pass,
  studyTimeS,
  stage = 'idle',
}: {
  plan: FlightPlan
  passenger: PassengerName
  seat: SeatAssignment
  pass: BoardingPass
  studyTimeS: number
  stage?: RedeemStage
}) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    QRCode.toString(pass.barcode, { type: 'svg', errorCorrectionLevel: 'M', margin: 0, color: { dark: '#0a1120', light: '#00000000' } })
      .then(setSvg)
      .catch(() => setSvg(''))
  }, [pass.barcode])

  const o = plan.origin
  const d = plan.destination
  const field = (label: string, value: string, big = false) => (
    <div className="min-w-0">
      <div className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-500">{label}</div>
      <div className={big ? 'font-mono text-[22px] font-semibold leading-tight text-ink-950' : 'truncate font-mono text-[14px] font-semibold text-ink-950'}>{value}</div>
    </div>
  )

  return (
    <div className="relative mx-auto flex w-full max-w-[720px] flex-col text-ink-950 sm:flex-row">
      <div className="flex-1 overflow-hidden rounded-t-[22px] bg-[#f6f8fb] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] sm:rounded-l-[22px] sm:rounded-tr-none">
        <div className="flex items-center justify-between bg-gradient-to-r from-[#0b1a38] to-[#123067] px-5 py-3 text-white">
          <div className="flex items-center gap-2">
            <Icon name="logo" size={18} className="text-accent" />
            <span className="text-[12px] font-semibold tracking-[0.25em]">WORLD FLIGHT</span>
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-white/70">Boarding Pass</span>
        </div>
        <div className="p-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="font-mono text-[40px] font-bold leading-none tracking-tight">{o.iata}</div>
              <div className="mt-1 max-w-[160px] truncate text-[12px] text-ink-500">{o.city || o.name}</div>
            </div>
            <div className="mb-3 flex flex-1 items-center gap-2 text-ink-500">
              <span className="h-px flex-1 border-t border-dashed border-ink-500/40" />
              <Icon name="plane" size={18} className="rotate-90 text-[#2f86ff]" />
              <span className="h-px flex-1 border-t border-dashed border-ink-500/40" />
            </div>
            <div className="text-right">
              <div className="font-mono text-[40px] font-bold leading-none tracking-tight">{d.iata}</div>
              <div className="ml-auto mt-1 max-w-[160px] truncate text-[12px] text-ink-500">{d.city || d.name}</div>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            {field('Passagier', `${passenger.lastName.toUpperCase()}/${passenger.firstName.toUpperCase()}`)}
            {field('Flug', plan.flightNumber)}
            {field('Datum', new Intl.DateTimeFormat('de-DE', { timeZone: o.timezone, day: '2-digit', month: '2-digit', year: '2-digit' }).format(new Date(plan.departureUtc)))}
            {field('Klasse', CABIN_SHORT[seat.cabin])}
            {field('Gate', plan.gate, true)}
            {field('Abflug', formatLocalTime(plan.departureUtc, o.timezone), true)}
            {field('Sitz', seat.id, true)}
            {field('Lernzeit', formatDuration(studyTimeS), true)}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-ink-500">
            <span>Buchungscode {pass.bookingRef}</span>
            <span>Seq. {String(pass.sequence).padStart(3, '0')}</span>
            <span>Gruppe {pass.boardingGroup}</span>
            <span>Lernzeit = Flugzeit vom Startlauf bis zur Landung</span>
          </div>
        </div>
      </div>
        <motion.div
          className="relative flex flex-col overflow-hidden rounded-b-[22px] border-t-2 border-dashed border-ink-500/25 bg-[#f6f8fb] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] sm:w-[200px] sm:rounded-r-[22px] sm:rounded-bl-none sm:border-l-2 sm:border-t-0"
          style={{ transformOrigin: '0% 0%' }}
          animate={stage === 'tear' ? { x: 70, y: 260, rotate: 24, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
          transition={stage === 'tear' ? { duration: 1.1, ease: [0.55, 0, 0.75, 0.2] } : { duration: 0.3 }}
        >
          <div className="bg-gradient-to-r from-[#123067] to-[#163a7a] px-4 py-3 text-center text-[11px] font-semibold uppercase tracking-[0.25em] text-white/80">Abschnitt</div>
          <div className="flex flex-1 items-center justify-center p-5">
          <div className="relative text-center">
            <div className="relative mx-auto h-[132px] w-[132px] overflow-hidden [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} aria-label="QR-Code der Bordkarte" role="img" />
            {/* scanner beam */}
            {stage === 'scan' && (
              <motion.div
                className="pointer-events-none absolute inset-x-[-10px] h-[3px] rounded-full bg-[#ff3b5c] shadow-[0_0_14px_4px_rgba(255,59,92,0.55)]"
                initial={{ top: 0 }}
                animate={{ top: [0, 130, 0, 130] }}
                transition={{ duration: 1.6, ease: 'easeInOut' }}
              />
            )}
            <AnimatePresence>
              {(stage === 'ok' || stage === 'tear') && (
                <motion.div
                  initial={{ scale: 1.6, opacity: 0, rotate: -18 }}
                  animate={{ scale: 1, opacity: 1, rotate: -12 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 18 }}
                  style={{ x: '-50%' }}
                  className="absolute left-1/2 top-[52px] rounded-lg border-[3px] border-[#13a06a] bg-white/85 px-3 py-1 font-mono text-[18px] font-bold tracking-[0.2em] text-[#13a06a]"
                >
                  GÜLTIG
                </motion.div>
              )}
            </AnimatePresence>
            <div className="mt-2 font-mono text-[10px] tracking-widest text-ink-500">{pass.bookingRef}</div>
          </div>
          </div>
        </motion.div>
    </div>
  )
}
