// AirportSearch: autocomplete over the local AirportDatabase (IATA, ICAO, name, city, country).
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Airport } from '../../types'
import { AirportDatabase } from '../../data/airportDatabase'
import { formatLatLon } from '../../lib/geo'
import { formatOffset, tzOffsetMinutes } from '../../lib/time'
import { Icon } from '../../components/Icon'
import { cx } from '../../components/ui'

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <span className="text-white">{text.slice(i, i + q.length)}</span>
      {text.slice(i + q.length)}
    </>
  )
}

export function AirportSearch({
  label,
  role,
  value,
  onChange,
  exclude,
}: {
  label: string
  role: 'dep' | 'arr'
  value: Airport | null
  onChange: (a: Airport | null) => void
  exclude?: Airport | null
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(!value)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => setEditing(!value), [value])

  const results = useMemo(() => {
    const r = query.trim() ? AirportDatabase.search(query, 9) : AirportDatabase.featured()
    return r.filter((a) => a.iata !== exclude?.iata)
  }, [query, exclude])

  useEffect(() => setActive(0), [query])

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false)
        if (value) setEditing(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [value])

  const pick = (a: Airport) => {
    onChange(a)
    setQuery('')
    setOpen(false)
    setEditing(false)
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(results.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (results[active]) pick(results[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
      if (value) setEditing(false)
    }
  }

  return (
    <div ref={boxRef} className="relative">
      <div className="eyebrow mb-1.5 flex items-center gap-1.5">
        <Icon name={role === 'dep' ? 'takeoff' : 'landing'} size={13} />
        {label}
      </div>
      {!editing && value ? (
        <button
          type="button"
          onClick={() => {
            setEditing(true)
            setOpen(true)
            setTimeout(() => inputRef.current?.focus(), 0)
          }}
          className="group flex w-full items-center gap-3.5 rounded-xl border border-line bg-black/30 px-3.5 py-3 text-left transition-colors hover:border-line-strong"
        >
          <span className="font-mono text-[26px] font-semibold leading-none tracking-tight text-white">{value.iata}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-medium text-fg">{value.name}</span>
            <span className="block truncate text-[12px] text-fg-muted">
              {value.city ? `${value.city}, ` : ''}
              {value.country} · {value.icao || '—'} · {formatOffset(tzOffsetMinutes(value.timezone, Date.now()))}
            </span>
            <span className="mt-0.5 block truncate font-mono text-[10.5px] text-fg-dim">{formatLatLon(value)}</span>
          </span>
          <Icon name="search" size={16} className="text-fg-dim transition-colors group-hover:text-fg" />
        </button>
      ) : (
        <div className="relative">
          <Icon name="search" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-dim" />
          <input
            ref={inputRef}
            className="field pl-10"
            placeholder="Stadt, Flughafen, IATA oder ICAO"
            value={query}
            autoFocus={!!value}
            onChange={(e) => {
              setQuery(e.target.value)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKey}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      )}

      <AnimatePresence>
        {open && editing && (
          <motion.ul
            id={listId}
            role="listbox"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="panel absolute left-0 right-0 top-full z-40 mt-2 max-h-[340px] overflow-auto p-1.5"
          >
            {!query.trim() && <li className="eyebrow px-2.5 pb-1 pt-1.5">Beliebte Drehkreuze</li>}
            {results.length === 0 && <li className="px-3 py-4 text-sm text-fg-muted">Kein Verkehrsflughafen gefunden.</li>}
            {results.map((a, i) => (
              <li
                key={a.iata}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(a)
                }}
                className={cx('flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2', i === active ? 'bg-accent-soft' : 'hover:bg-white/[0.04]')}
              >
                <span className="w-11 font-mono text-[15px] font-semibold text-white">{a.iata}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] text-fg-muted">
                    <Highlight text={a.name} q={query.trim()} />
                  </span>
                  <span className="block truncate text-[11.5px] text-fg-dim">
                    {a.city ? `${a.city}, ` : ''}
                    {a.country}
                  </span>
                </span>
                <span className="hidden text-right font-mono text-[10.5px] leading-tight text-fg-dim sm:block">
                  {a.icao}
                  <br />
                  {a.lat.toFixed(2)}, {a.lon.toFixed(2)}
                </span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
