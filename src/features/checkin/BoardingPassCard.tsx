// Digital boarding pass with a QR code that encodes an IATA BCBP (Resolution 792) style string.
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import type { BoardingPass, FlightPlan, Passenger, SeatAssignment } from '../../types'
import { CABIN_SHORT } from '../../data/aircraft'
import { formatLocalTime } from '../../lib/time'
import { Icon } from '../../components/Icon'
import { AIRLINE } from '../../sim/FlightPlanner'
import { seededUnit } from '../../sim/FlightSimulationEngine'

const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function makeBoardingPass(plan: FlightPlan, passenger: Passenger, seat: SeatAssignment, group: number, boardingMinutes: number): BoardingPass {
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

export function BoardingPassCard({ plan, passenger, seat, pass, compact = false }: { plan: FlightPlan; passenger: Passenger; seat: SeatAssignment; pass: BoardingPass; compact?: boolean }) {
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
    <div className="relative mx-auto w-full max-w-[720px] overflow-hidden rounded-[22px] bg-[#f6f8fb] text-ink-950 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]">
      <div className="flex items-center justify-between bg-gradient-to-r from-[#0b1a38] to-[#123067] px-5 py-3 text-white">
        <div className="flex items-center gap-2">
          <Icon name="logo" size={18} className="text-accent" />
          <span className="text-[12px] font-semibold tracking-[0.25em]">WORLD FLIGHT</span>
        </div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.25em] text-white/70">Boarding Pass</span>
      </div>
      <div className="flex flex-col sm:flex-row">
        <div className="flex-1 p-5">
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
            {field('Boarding', formatLocalTime(pass.boardingTimeUtc, o.timezone), true)}
            {field('Sitz', seat.id, true)}
            {field('Gruppe', String(pass.boardingGroup), true)}
          </div>
          {!compact && (
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-ink-500">
              <span>Abflug {formatLocalTime(plan.departureUtc, o.timezone)} Ortszeit</span>
              <span>Buchungscode {pass.bookingRef}</span>
              <span>Seq. {String(pass.sequence).padStart(3, '0')}</span>
              <span>Gate schließt 15 min vor Abflug</span>
            </div>
          )}
        </div>
        <div className="relative flex items-center justify-center border-t-2 border-dashed border-ink-500/25 p-5 sm:w-[200px] sm:border-l-2 sm:border-t-0">
          <span className="absolute -left-3 -top-3 hidden h-6 w-6 rounded-full bg-ink-950 sm:block" />
          <span className="absolute -bottom-3 -left-3 hidden h-6 w-6 rounded-full bg-ink-950 sm:block" />
          <div className="text-center">
            <div className="mx-auto h-[132px] w-[132px] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} aria-label="QR-Code der Bordkarte" role="img" />
            <div className="mt-2 font-mono text-[10px] tracking-widest text-ink-500">{pass.bookingRef}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
