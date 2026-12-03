// SeatSelection: interactive seat map of the selected aircraft type.
import { motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../../store/appStore'
import { AIRCRAFT, CABIN_NAMES, CABIN_SHORT } from '../../data/aircraft'
import { buildSeatMap, type Seat, type SeatRow } from '../../data/seatMap'
import { Badge, Button, Panel, Segmented, cx } from '../../components/ui'
import { Icon } from '../../components/Icon'
import { useProfile } from '../../store/profileStore'
import { StepHeader } from './StepHeader'

function ageOn(birth: string) {
  const [by, bm, bd] = birth.split('-').map(Number)
  const n = new Date()
  let age = n.getFullYear() - by
  if (n.getMonth() + 1 < bm || (n.getMonth() + 1 === bm && n.getDate() < bd)) age--
  return age
}

const POS_LABEL = { window: 'Fenster', middle: 'Mitte', aisle: 'Gang' }

export function SeatSelection({ onDone }: { onDone: () => void }) {
  const plan = useApp((s) => s.plan)!
  const cabin = useApp((s) => s.cabin)
  const setCabin = useApp((s) => s.setCabin)
  const profile = useProfile((s) => s.profile)
  const current = useApp((s) => s.seat)
  const setSeat = useApp((s) => s.setSeat)
  const spec = AIRCRAFT[plan.aircraftId]
  const rows = useMemo(() => buildSeatMap(plan.aircraftId, plan.id), [plan.aircraftId, plan.id])
  const hasUpper = rows.some((r) => r.deck === 'upper')
  const myCabinDeck = rows.find((r) => r.cabin === cabin)?.deck ?? 'main'
  const [deck, setDeck] = useState<'main' | 'upper'>(current?.deck ?? myCabinDeck)
  const [selected, setSelected] = useState<string | null>(current?.id ?? null)
  const [pref, setPref] = useState<'any' | 'window' | 'aisle'>('any')
  const [msg, setMsg] = useState<string | null>(null)
  const isChild = !!profile && ageOn(profile.birthDate) < 12

  const allSeats = useMemo(() => rows.flatMap((r) => r.seats), [rows])
  const sel = allSeats.find((s) => s.id === selected) ?? null
  const blockedReason = (s: Seat) => {
    if (s.occupied) return 'Dieser Platz ist bereits belegt.'
    if (isChild && rows.find((r) => r.row === s.row)?.exit) return 'Notausgangsreihen dürfen nur von Erwachsenen belegt werden.'
    return null
  }
  const free = allSeats.filter((s) => !blockedReason(s))

  const autoPick = (p: 'window' | 'aisle') => {
    setPref(p)
    const candidates = free.filter((s) => s.position === p && s.cabin === cabin)
    const pick = candidates.sort((a, b) => Number(b.extraLegroom) - Number(a.extraLegroom) || a.row - b.row)[0]
    if (pick) {
      setSelected(pick.id)
      setDeck(pick.deck ?? 'main')
      setMsg(null)
    } else setMsg(`Kein freier ${POS_LABEL[p]}platz in deiner Klasse verfügbar.`)
  }

  useEffect(() => {
    if (!selected) return
    const el = document.querySelector(`[data-seat="${selected}"]`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [selected, deck])

  const counts = {
    free: free.length,
    window: free.filter((s) => s.position === 'window').length,
    aisle: free.filter((s) => s.position === 'aisle').length,
  }

  const confirm = () => {
    if (!sel) return
    const { occupied: _o, col: _c, category: _cat, ...assignment } = sel
    void _o
    void _c
    void _cat
    setCabin(sel.cabin)
    setSeat(assignment)
    onDone()
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Panel className="p-4 sm:p-6">
        <StepHeader eyebrow="Schritt 2" title="Wähle deinen Sitzplatz">
          {spec.name} · Tippe auf einen freien Platz – die Klasse ergibt sich aus der Reihe ({sel ? CABIN_NAMES[sel.cabin] : CABIN_NAMES[cabin]}).
        </StepHeader>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button size="sm" variant={pref === 'window' ? 'primary' : 'secondary'} onClick={() => autoPick('window')}>
            Fensterplatz wählen
          </Button>
          <Button size="sm" variant={pref === 'aisle' ? 'primary' : 'secondary'} onClick={() => autoPick('aisle')}>
            Gangplatz wählen
          </Button>
          {hasUpper && (
            <Segmented
              value={deck}
              onChange={setDeck}
              options={[
                { value: 'upper', label: 'Oberdeck' },
                { value: 'main', label: 'Hauptdeck' },
              ]}
              className="ml-auto"
            />
          )}
        </div>
        {msg && <div className="mb-3 rounded-lg border border-warn/30 bg-warn/[0.07] px-3 py-2 text-[12.5px] text-warn">{msg}</div>}
        <SeatMapView rows={rows.filter((r) => r.deck === deck)} selected={selected} isBlocked={blockedReason} onPick={(s) => {
          const reason = blockedReason(s)
          if (reason) setMsg(reason)
          else {
            setSelected(s.id)
            if (s.cabin !== cabin) setCabin(s.cabin)
            setMsg(null)
          }
        }} myCabin={sel?.cabin ?? cabin} />
        <Legend />
      </Panel>

      <div className="space-y-4">
        <Panel className="p-5 xl:sticky xl:top-0">
          <div className="eyebrow">Dein Sitzplatz</div>
          {sel ? (
            <motion.div key={sel.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
              <div className="mt-2 flex items-end gap-3">
                <span className="font-mono text-5xl font-semibold tracking-tight text-white">{sel.id}</span>
                <Badge tone="accent" className="mb-2">
                  {CABIN_SHORT[sel.cabin]}
                </Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-[12.5px]">
                <Info label="Position" value={POS_LABEL[sel.position]} />
                <Info label="Reihe" value={String(sel.row)} />
                <Info label="Deck" value={sel.deck === 'upper' ? 'Oberdeck' : 'Hauptdeck'} />
                <Info label="Kategorie" value={sel.extraLegroom ? 'Extra Beinfreiheit' : sel.category === 'suite' ? 'Suite' : sel.category === 'front' ? 'Vordere Reihen' : 'Standard'} />
              </div>
              {rows.find((r) => r.row === sel.row)?.exit && (
                <p className="mt-3 rounded-lg border border-warn/25 bg-warn/[0.06] px-3 py-2 text-[12px] text-warn">
                  Notausgangsreihe: Du musst im Notfall bei der Evakuierung helfen können.
                </p>
              )}
            </motion.div>
          ) : (
            <p className="mt-2 text-[13px] text-fg-muted">Noch kein Platz gewählt. Tippe auf einen freien Sitz im Plan.</p>
          )}
          <div className="hairline my-4" />
          <div className="grid grid-cols-3 gap-2 text-center">
            <Info label="Frei" value={String(counts.free)} />
            <Info label="Fenster" value={String(counts.window)} />
            <Info label="Gang" value={String(counts.aisle)} />
          </div>
          <Button size="lg" className="mt-5 w-full" iconRight="check" disabled={!sel} onClick={confirm}>
            Sitzplatz bestätigen & Ticket ausstellen
          </Button>
        </Panel>
      </div>
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel-flat px-2.5 py-2">
      <div className="eyebrow !text-[9.5px]">{label}</div>
      <div className="mt-0.5 font-medium text-fg">{value}</div>
    </div>
  )
}

function SeatMapView({
  rows,
  selected,
  isBlocked,
  onPick,
  myCabin,
}: {
  rows: SeatRow[]
  selected: string | null
  isBlocked: (s: Seat) => string | null
  onPick: (s: Seat) => void
  myCabin: string
}) {
  return (
    <div className="scroll-fade relative max-h-[62vh] overflow-auto rounded-2xl border border-line bg-black/25 px-2 py-6 sm:px-6">
      {/* fuselage outline */}
      <div className="mx-auto w-max min-w-full">
        <div className="mx-auto mb-4 h-10 w-40 rounded-t-[100px] border border-b-0 border-line-strong bg-gradient-to-b from-white/[0.04] to-transparent" />
        {rows.map((r) => {
          const groups = r.layout.split('-')
          const big = r.cabin === 'F' || r.cabin === 'J'
          const size = r.cabin === 'F' ? 'h-11 w-11' : r.cabin === 'J' ? 'h-10 w-10' : r.cabin === 'W' ? 'h-8 w-8' : 'h-7 w-7'
          let idx = 0
          return (
            <div key={r.row}>
              {r.firstOfCabin && (
                <div className="my-3 flex items-center gap-3">
                  <div className="hairline flex-1" />
                  <span className={cx('text-[10px] font-semibold uppercase tracking-[0.2em]', r.cabin === myCabin ? 'text-accent' : 'text-fg-dim')}>
                    {CABIN_NAMES[r.cabin as keyof typeof CABIN_NAMES]}
                  </span>
                  <div className="hairline flex-1" />
                </div>
              )}
              {r.exit && (
                <div className="my-1 flex items-center justify-between text-[9px] font-semibold uppercase tracking-widest text-warn/80">
                  <span>◀ Exit</span>
                  <span>Exit ▶</span>
                </div>
              )}
              <div className={cx('flex items-center justify-center', big ? 'my-2 gap-4' : 'my-1 gap-3')}>
                {groups.map((g, gi) => (
                  <div key={gi} className="flex items-center gap-1">
                    {gi > 0 && <span className="w-5 text-center font-mono text-[10px] text-fg-dim sm:w-7">{gi === 1 ? r.row : ''}</span>}
                    {[...g].map(() => {
                      const s = r.seats[idx++]
                      const blocked = isBlocked(s)
                      const isSel = s.id === selected
                      return (
                        <button
                          key={s.id}
                          data-seat={s.id}
                          type="button"
                          title={`${s.id} · ${POS_LABEL[s.position]}${s.extraLegroom ? ' · Extra Beinfreiheit' : ''}${blocked ? ' – ' + blocked : ''}`}
                          aria-label={`Sitz ${s.id}${s.occupied ? ' belegt' : ''}`}
                          aria-pressed={isSel}
                          onClick={() => onPick(s)}
                          className={cx(
                            'relative grid place-items-center rounded-t-lg rounded-b-md border font-mono text-[9.5px] transition-all',
                            size,
                            isSel
                              ? 'scale-110 border-white bg-accent text-ink-950 shadow-[0_0_18px_rgba(94,168,255,0.9)]'
                              : s.occupied
                                ? 'cursor-not-allowed border-transparent bg-white/[0.06] text-transparent'
                                : blocked
                                    ? 'cursor-not-allowed border-warn/30 bg-warn/[0.06] text-warn/50'
                                    : s.extraLegroom
                                      ? 'border-ok/50 bg-ok/10 text-ok hover:bg-ok/25'
                                      : 'border-accent/40 bg-accent/10 text-accent hover:bg-accent/30 hover:text-white',
                          )}
                        >
                          {s.occupied && !isSel ? <Icon name="x" size={10} className="text-fg-dim/50" /> : s.letter}
                        </button>
                      )
                    })}
                    {gi === 0 && groups.length === 1 && <span className="w-6 text-center font-mono text-[10px] text-fg-dim">{r.row}</span>}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
        <div className="mx-auto mt-4 h-8 w-24 rounded-b-[60px] border border-t-0 border-line-strong" />
      </div>
    </div>
  )
}

function Legend() {
  const items = [
    ['border-accent/40 bg-accent/10', 'Verfügbar'],
    ['border-ok/50 bg-ok/10', 'Extra Beinfreiheit'],
    ['border-white bg-accent', 'Ausgewählt'],
    ['border-transparent bg-white/[0.06]', 'Belegt'],
  ]
  return (
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[11.5px] text-fg-muted">
      {items.map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5">
          <span className={cx('h-3.5 w-3.5 rounded-t-[5px] rounded-b-sm border', c)} />
          {l}
        </span>
      ))}
    </div>
  )
}
