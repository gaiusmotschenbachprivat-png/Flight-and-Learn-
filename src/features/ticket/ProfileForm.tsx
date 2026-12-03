// Passenger profile – entered once and stored permanently.
import { useMemo, useState } from 'react'
import { useProfile, type Profile } from '../../store/profileStore'
import { Button, FormField, Panel } from '../../components/ui'
import { StepHeader } from './StepHeader'

const NAME_RE = /^[\p{L}][\p{L}' -]{0,38}[\p{L}]$/u
const today = () => new Date().toISOString().slice(0, 10)

export function ProfileForm({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const existing = useProfile((s) => s.profile)
  const setProfile = useProfile((s) => s.setProfile)
  const [form, setForm] = useState<Profile>(existing ?? { firstName: '', lastName: '', birthDate: '' })
  const [touched, setTouched] = useState(false)

  const errors = useMemo(() => {
    const e: Partial<Record<keyof Profile, string>> = {}
    if (!NAME_RE.test(form.firstName.trim())) e.firstName = 'Bitte einen gültigen Vornamen eingeben.'
    if (!NAME_RE.test(form.lastName.trim())) e.lastName = 'Bitte einen gültigen Nachnamen eingeben.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate)) e.birthDate = 'Bitte das Geburtsdatum angeben.'
    else if (form.birthDate > today()) e.birthDate = 'Das Geburtsdatum liegt in der Zukunft.'
    else if (form.birthDate < '1900-01-01') e.birthDate = 'Bitte ein plausibles Geburtsdatum angeben.'
    return e
  }, [form])
  const valid = Object.keys(errors).length === 0
  const show = (k: keyof Profile) => (touched ? errors[k] : null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!valid) return
    setProfile({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), birthDate: form.birthDate })
    onDone()
  }

  return (
    <Panel className="p-5 sm:p-7">
      <StepHeader eyebrow="Einmalig" title={existing ? 'Passagierdaten ändern' : 'Wer fliegt mit?'}>
        Deine Daten werden nur lokal in diesem Browser gespeichert und stehen ab jetzt auf jedem Ticket – du musst sie nie wieder eingeben.
      </StepHeader>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-3">
        <FormField label="Vorname" error={show('firstName')}>
          <input className="field" value={form.firstName} autoComplete="given-name" aria-invalid={!!show('firstName')} onChange={(e) => setForm({ ...form, firstName: e.target.value })} placeholder="z. B. Alex" />
        </FormField>
        <FormField label="Nachname" error={show('lastName')}>
          <input className="field" value={form.lastName} autoComplete="family-name" aria-invalid={!!show('lastName')} onChange={(e) => setForm({ ...form, lastName: e.target.value })} placeholder="z. B. Müller" />
        </FormField>
        <FormField label="Geburtsdatum" error={show('birthDate')}>
          <input type="date" className="field" value={form.birthDate} max={today()} aria-invalid={!!show('birthDate')} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} />
        </FormField>
        <div className="flex justify-end gap-2 sm:col-span-3">
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel}>
              Abbrechen
            </Button>
          )}
          <Button type="submit" size="lg" iconRight="arrowRight" disabled={touched && !valid}>
            Speichern
          </Button>
        </div>
      </form>
    </Panel>
  )
}
