import { useState } from 'react'
import { useCourse, useStore } from '../../db/store'
import { isLearned, isMastered } from '../../domain/course'
import { IconEdit, IconList, IconTrash } from '../../ui/icons'
import { Button, Card, Confirm, EmptyState, IconButton, Input, ProgressBar, Sheet, toast } from '../../ui/kit'
import { navigate } from '../../ui/router'

export function ListsPanel({ onShow }: { onShow: (id: string) => void }) {
  const course = useCourse()
  const create = useStore((s) => s.createList)
  const rename = useStore((s) => s.renameList)
  const remove = useStore((s) => s.deleteList)
  const [name, setName] = useState('')
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null)
  const [del, setDel] = useState<string | null>(null)

  const add = () => {
    const n = name.trim()
    if (!n) return
    if (course.lists.some((l) => l.name.toLowerCase() === n.toLowerCase())) return toast('Eine Liste mit diesem Namen gibt es schon')
    create(n)
    setName('')
    toast('Liste angelegt – füge Einträge über die Detailansicht hinzu')
  }

  return (
    <div>
      <Card className="mb-5 flex flex-col gap-3 p-4 sm:flex-row">
        <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Neue Liste, z. B. „Reise nach Rom“" aria-label="Name der neuen Liste" />
        <Button onClick={add} disabled={!name.trim()} className="shrink-0">
          Liste anlegen
        </Button>
      </Card>
      {course.lists.length === 0 ? (
        <Card>
          <EmptyState
            icon={<IconList size={24} />}
            title="Noch keine Wortlisten"
            text="Mit Listen bündelst du Einträge für ein Thema, eine Reise oder eine Prüfung – und lernst sie gezielt."
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {course.lists.map((l) => {
            const learned = l.itemIds.filter((id) => isLearned(course.progress[id])).length
            const mastered = l.itemIds.filter((id) => isMastered(course.progress[id])).length
            return (
              <Card key={l.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-ink">{l.name}</div>
                    <div className="tabular mt-0.5 text-[13px] text-muted">
                      {l.itemIds.length} Einträge · {learned} gelernt · {mastered} sicher
                    </div>
                  </div>
                  <div className="-mr-2 -mt-1 flex">
                    <IconButton label="Umbenennen" onClick={() => setEdit({ id: l.id, name: l.name })}>
                      <IconEdit size={18} />
                    </IconButton>
                    <IconButton label="Löschen" onClick={() => setDel(l.id)}>
                      <IconTrash size={18} />
                    </IconButton>
                  </div>
                </div>
                <ProgressBar value={l.itemIds.length ? learned / l.itemIds.length : 0} className="mt-4" label="Gelernt" />
                <div className="mt-4 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => onShow(l.id)}>
                    Anzeigen
                  </Button>
                  <Button size="sm" onClick={() => navigate(`session/list?list=${l.id}`)} disabled={!l.itemIds.length}>
                    Lernen
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title="Liste umbenennen">
        <Input value={edit?.name ?? ''} onChange={(e) => setEdit(edit && { ...edit, name: e.target.value })} aria-label="Name" />
        <div className="mt-5 flex justify-end">
          <Button
            onClick={() => {
              if (edit?.name.trim()) rename(edit.id, edit.name.trim())
              setEdit(null)
            }}
          >
            Speichern
          </Button>
        </div>
      </Sheet>
      <Confirm
        open={!!del}
        onClose={() => setDel(null)}
        title="Liste löschen?"
        text="Die Liste wird entfernt. Die Einträge und dein Lernstand bleiben erhalten."
        confirm="Löschen"
        danger
        onConfirm={() => del && remove(del)}
      />
    </div>
  )
}
