import { useEffect, useState } from 'react'
import { useCourse, useStore } from '../../db/store'
import { itemMap, isLeech } from '../../domain/course'
import { MASTERY_LABEL, currentRetrievability, mastery } from '../../domain/srs'
import type { LearnItem } from '../../domain/types'
import { relativeDue, formatDay, dayKey } from '../../lib/dates'
import { IconEdit, IconFlag, IconStar, IconTrash, IconUndo } from '../../ui/icons'
import { Button, Confirm, Divider, Field, Input, Sheet, Textarea, cx, toast } from '../../ui/kit'
import { ItemDetails, ItemHeader } from '../exercises/ItemCard'

export function ItemSheet({ itemId, tts, onClose, onEdit }: { itemId: string | null; tts: boolean; onClose: () => void; onEdit: (i: LearnItem) => void }) {
  const course = useCourse()
  const setMeta = useStore((s) => s.setMeta)
  const toggleInList = useStore((s) => s.toggleInList)
  const resetItem = useStore((s) => s.resetItem)
  const deleteCustom = useStore((s) => s.deleteCustomItem)
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null)
  const item = itemId ? itemMap(course).get(itemId) : undefined
  const meta = itemId ? course.meta[itemId] : undefined
  const [note, setNote] = useState('')
  const [alts, setAlts] = useState('')
  useEffect(() => {
    setNote(meta?.note ?? '')
    setAlts((meta?.alternatives ?? []).join(', '))
    // only when a different item opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId])

  if (!item) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const p = course.progress[item.id]
  const m = mastery(p)
  const total = (p?.correct ?? 0) + (p?.wrong ?? 0)
  const mistakes = course.mistakes.filter((x) => x.itemId === item.id).slice(-3).reverse()

  const saveNotes = () => {
    setMeta(item.id, {
      note: note.trim() || undefined,
      alternatives: alts
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    })
    toast('Gespeichert')
  }

  return (
    <Sheet open={!!item} onClose={onClose} wide title={<span className="text-[15px] font-sans text-muted">{MASTERY_LABEL[m]}</span>}>
      <ItemHeader item={item} tts={tts} />
      <div className="mt-5">
        <ItemDetails item={item} tts={tts} />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 rounded-lg bg-surface-2/60 p-4 text-[13.5px] sm:grid-cols-4">
        <Info label="Nächste Wiederholung" value={p?.lastReview ? relativeDue(p.due) : 'noch nicht gelernt'} />
        <Info label="Richtig / falsch" value={total ? `${p!.correct} / ${p!.wrong}` : '–'} />
        <Info label="Erinnerung jetzt" value={p?.lastReview ? `${Math.round(currentRetrievability(p, new Date()) * 100)} %` : '–'} />
        <Info label="Stabilität" value={p?.lastReview ? `${p.stability < 1 ? '< 1' : Math.round(p.stability)} Tage` : '–'} />
        {p?.lastReview && <Info label="Zuerst gelernt" value={formatDay(dayKey(new Date(p.introducedAt)))} />}
        {p?.lastReview && <Info label="Vergessen" value={`${p.lapses}×${isLeech(p) ? ' · Problemwort' : ''}`} />}
      </div>

      {mistakes.length > 0 && (
        <div className="mt-4">
          <div className="mb-1.5 text-[13px] font-medium text-ink-2">Letzte Fehler</div>
          <ul className="space-y-1 text-[13.5px]">
            {mistakes.map((x, i) => (
              <li key={i} className="text-muted">
                <span className="text-clay line-through">{x.given || '(keine Antwort)'}</span> → <span className="text-ink">{x.expected}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant={meta?.favorite ? 'soft' : 'secondary'} size="sm" onClick={() => setMeta(item.id, { favorite: !meta?.favorite })}>
          <IconStar size={16} filled={meta?.favorite} className={meta?.favorite ? 'text-sand' : ''} /> {meta?.favorite ? 'Favorit' : 'Als Favorit'}
        </Button>
        <Button variant={meta?.flagged ? 'soft' : 'secondary'} size="sm" onClick={() => setMeta(item.id, { flagged: !meta?.flagged })}>
          <IconFlag size={16} filled={meta?.flagged} className={meta?.flagged ? 'text-sand' : ''} /> {meta?.flagged ? 'Als problematisch markiert' : 'Problemwort'}
        </Button>
        {item.custom && (
          <Button variant="secondary" size="sm" onClick={() => onEdit(item)}>
            <IconEdit size={16} /> Bearbeiten
          </Button>
        )}
        {p && (
          <Button variant="ghost" size="sm" onClick={() => setConfirm('reset')}>
            <IconUndo size={16} /> Lernstand zurücksetzen
          </Button>
        )}
        {item.custom && (
          <Button variant="danger" size="sm" onClick={() => setConfirm('delete')}>
            <IconTrash size={16} /> Löschen
          </Button>
        )}
      </div>

      {course.lists.length > 0 && (
        <div className="mt-5">
          <div className="mb-2 text-[13px] font-medium text-ink-2">In Wortlisten</div>
          <div className="flex flex-wrap gap-2">
            {course.lists.map((l) => {
              const on = l.itemIds.includes(item.id)
              return (
                <button
                  key={l.id}
                  onClick={() => toggleInList(l.id, item.id)}
                  className={cx('h-8 rounded-full border px-3 text-[13px] transition', on ? 'border-primary bg-primary text-on-primary' : 'border-line text-ink-2 hover:border-line-strong')}
                >
                  {on ? '✓ ' : '+ '}
                  {l.name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <Divider />
      <div className="space-y-4">
        <Field label="Eigene Notiz" htmlFor="note">
          <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Eselsbrücke, Kontext, Beispiel …" className="min-h-20" />
        </Field>
        {!item.custom && (
          <Field label="Zusätzlich akzeptierte deutsche Bedeutungen" hint="Kommagetrennt. Werden bei der Rückübersetzung als richtig gewertet." htmlFor="alts">
            <Input id="alts" value={alts} onChange={(e) => setAlts(e.target.value)} placeholder="z. B. speisen" />
          </Field>
        )}
        <div className="flex justify-end">
          <Button variant="secondary" onClick={saveNotes}>
            Speichern
          </Button>
        </div>
      </div>

      <Confirm
        open={confirm === 'reset'}
        onClose={() => setConfirm(null)}
        title="Lernstand zurücksetzen?"
        text="Der Eintrag gilt danach wieder als neu und wird erneut eingeführt. Die bisherigen Statistiken bleiben erhalten."
        confirm="Zurücksetzen"
        onConfirm={() => {
          resetItem(item.id)
          toast('Lernstand zurückgesetzt')
        }}
      />
      <Confirm
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        title="Vokabel löschen?"
        text={`„${item.term}“ und ihr Lernstand werden dauerhaft entfernt.`}
        confirm="Löschen"
        danger
        onConfirm={() => {
          deleteCustom(item.id)
          onClose()
          toast('Vokabel gelöscht')
        }}
      />
    </Sheet>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[12px] text-muted">{label}</div>
      <div className="mt-0.5 text-ink">{value}</div>
    </div>
  )
}
