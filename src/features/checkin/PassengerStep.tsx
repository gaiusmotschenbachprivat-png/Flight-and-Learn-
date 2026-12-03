import { useMemo, useState } from 'react'
import { useApp } from '../../store/appStore'
import { CABIN_NAMES, availableCabins } from '../../data/aircraft'
import type { CabinClass, Passenger } from '../../types'
import { Button, FormField, Panel, Segmented } from '../../components/ui'
import { StepHeader } from './CheckInSystem'
import { utcToZonedParts } from '../../lib/time'

const TYPES: { value: Passenger['type']; label: string; min: number; max: number }[] = [
  { value: 'ADT', label: 'Erwachsener (18+)', min: 18, max: 125 },
  { value: 'YTH', label: 'Jugendlicher (12–17)', min: 12, max: 17 },
  { value: 'CHD', label: 'Kind (2–11)', min: 2, max: 11 },
]

function ageAt(birth: string, at: string) {
  const [by, bm, bd] = birth.split('-').map(Number)
  const [y, m, d] = at.split('-').map(Number)
  let age = y - by
  if (m < bm || (m === bm && d < bd)) age--
  return age
}

const NAME_RE = /^[\p{L}][\p{L}' -]{0,38}[\p{L}]$/u

export function PassengerStep({ onDone }: { onDone: () => void }) {
  const plan = useApp((s) => s.plan)!
  const existing = useApp((s) => s.passenger)
  const setPassenger = useApp((s) => s.setPassenger)
  const cabins = availableCabins(plan.aircraftId)
  const [form, setForm] = useState<Passenger>(
    existing ?? { firstName: '', lastName: '', birthDate: '', type: 'ADT', cabin: cabins.includes('Y') ? 'Y' : cabins[0] },
  )
  const [touched, setTouched] = useState(false)
  const depDate = utcToZonedParts(plan.departureUtc, plan.origin.timezone).date

  const errors = useMemo(() => {
    const e: Partial<Record<keyof Passenger, string>> = {}
    if (!NAME_RE.test(form.firstName.trim())) e.firstName = 'Bitte einen gültigen Vornamen eingeben (wie im Reisepass).'
    if (!NAME_RE.test(form.lastName.trim())) e.lastName = 'Bitte einen gültigen Nachnamen eingeben (wie im Reisepass).'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate)) e.birthDate = 'Bitte das Geburtsdatum angeben.'
    else {
      const age = ageAt(form.birthDate, depDate)
      if (age < 0 || form.birthDate > depDate) e.birthDate = 'Das Geburtsdatum liegt in der Zukunft.'
      else if (age > 125) e.birthDate = 'Bitte ein plausibles Geburtsdatum angeben.'
      else if (age < 2) e.birthDate = 'Kleinkinder unter 2 Jahren reisen ohne eigenen Sitzplatz – bitte als Begleitung buchen.'
      else {
        const t = TYPES.find((x) => x.value === form.type)!
        if (age < t.min || age > t.max) e.type = `Mit ${age} Jahren am Reisetag passt die Passagierart nicht (${t.label}).`
      }
    }
    return e
  }, [form, depDate])

  const valid = Object.keys(errors).length === 0
  const suggested = (() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate)) return null
    const age = ageAt(form.birthDate, depDate)
    return TYPES.find((t) => age >= t.min && age <= t.max)?.value ?? null
  })()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!valid) return
    setPassenger({ ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim() })
    onDone()
  }
  const show = (k: keyof Passenger) => (touched ? errors[k] : null)

  return (
    <Panel className="p-5 sm:p-7">
      <StepHeader eyebrow="Schritt 1 von 5" title="Passagierinformationen">
        Bitte gib deine Daten exakt so ein, wie sie in deinem Reisedokument stehen.
      </StepHeader>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <FormField label="Vorname" error={show('firstName')}>
          <input className="field" value={form.firstName} autoComplete="given-name" aria-invalid={!!show('firstName')} onChange={(e) => setForm({ ...form, firstName: e.target.value })} placeholder="z. B. Alex" />
        </FormField>
        <FormField label="Nachname" error={show('lastName')}>
          <input className="field" value={form.lastName} autoComplete="family-name" aria-invalid={!!show('lastName')} onChange={(e) => setForm({ ...form, lastName: e.target.value })} placeholder="z. B. Müller" />
        </FormField>
        <FormField label="Geburtsdatum" error={show('birthDate')} hint={`Maßgeblich ist das Alter am Reisetag (${depDate.split('-').reverse().join('.')}).`}>
          <input
            type="date"
            className="field"
            value={form.birthDate}
            max={depDate}
            aria-invalid={!!show('birthDate')}
            onChange={(e) => {
              const v = e.target.value
              const next = { ...form, birthDate: v }
              if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
                const age = ageAt(v, depDate)
                const t = TYPES.find((x) => age >= x.min && age <= x.max)
                if (t) next.type = t.value
              }
              setForm(next)
            }}
          />
        </FormField>
        <FormField label="Passagierart" error={show('type')} hint={suggested ? 'Automatisch aus dem Geburtsdatum ermittelt.' : undefined}>
          <select className="field" value={form.type} aria-invalid={!!show('type')} onChange={(e) => setForm({ ...form, type: e.target.value as Passenger['type'] })}>
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
        <div className="sm:col-span-2">
          <span className="eyebrow mb-1.5 block">Reiseklasse</span>
          <Segmented<CabinClass>
            value={form.cabin}
            onChange={(cabin) => setForm({ ...form, cabin })}
            options={cabins.map((c) => ({ value: c, label: CABIN_NAMES[c] }))}
            className="flex w-full flex-wrap"
          />
          <p className="mt-1.5 text-xs text-fg-dim">Die verfügbaren Klassen hängen vom Flugzeugtyp ab. Die Sitzplatzwahl ist auf die gebuchte Kabine beschränkt.</p>
        </div>
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" size="lg" iconRight="arrowRight" disabled={touched && !valid}>
            Weiter zur Sitzplatzwahl
          </Button>
        </div>
      </form>
    </Panel>
  )
}
