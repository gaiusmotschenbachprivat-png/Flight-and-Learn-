import { useEffect, useState } from 'react'
import { LANGUAGES, POS_LABEL, TOPIC_LABEL } from '../../content'
import { useStore } from '../../db/store'
import { displayTerm } from '../../domain/course'
import { CEFR_LEVELS, type CEFR, type Gender, type ItemKind, type LearnItem, type PartOfSpeech, type TopicId } from '../../domain/types'
import { Button, Field, Input, Notice, Select, Sheet, Textarea, toast } from '../../ui/kit'
import { IconAlert } from '../../ui/icons'

interface Form {
  kind: ItemKind
  term: string
  article: string
  translation: string
  alternatives: string
  pos: PartOfSpeech | ''
  gender: Gender | ''
  plural: string
  pronunciation: string
  example: string
  exampleTranslation: string
  grammarNote: string
  topic: TopicId
  level: CEFR
}

const empty: Form = {
  kind: 'word',
  term: '',
  article: '',
  translation: '',
  alternatives: '',
  pos: '',
  gender: '',
  plural: '',
  pronunciation: '',
  example: '',
  exampleTranslation: '',
  grammarNote: '',
  topic: 'basics',
  level: 'A1',
}

function fromItem(i: LearnItem): Form {
  return {
    kind: i.kind,
    term: i.term,
    article: i.article ?? '',
    translation: i.translation,
    alternatives: (i.alternatives ?? []).join(', '),
    pos: i.pos ?? '',
    gender: i.gender ?? '',
    plural: i.plural ?? '',
    pronunciation: i.pronunciation ?? '',
    example: i.example ?? '',
    exampleTranslation: i.exampleTranslation ?? '',
    grammarNote: i.grammarNote ?? '',
    topic: i.topic,
    level: i.level,
  }
}

export function ItemEditor({ open, item, onClose }: { open: boolean; item: LearnItem | null; onClose: () => void }) {
  const lang = useStore((s) => s.profile.targetLang)
  const save = useStore((s) => s.saveCustomItem)
  const checkDuplicate = useStore((s) => s.checkDuplicate)
  const [f, setF] = useState<Form>(empty)
  const [error, setError] = useState<string | null>(null)
  const [confirmSame, setConfirmSame] = useState(false)
  useEffect(() => {
    if (open) {
      setF(item ? fromItem(item) : empty)
      setError(null)
      setConfirmSame(false)
    }
  }, [open, item])
  const set = (p: Partial<Form>) => {
    setF((x) => ({ ...x, ...p }))
    setError(null)
    setConfirmSame(false)
  }

  const fullTerm = f.article ? (f.article.endsWith("'") ? `${f.article}${f.term}` : `${f.article} ${f.term}`) : f.term
  const dup = f.term.trim() && f.translation.trim() ? checkDuplicate(fullTerm.trim(), f.translation.trim(), item?.id) : null

  const submit = () => {
    if (!f.term.trim()) return setError('Bitte das Wort in der Zielsprache eingeben.')
    if (!f.translation.trim()) return setError('Bitte eine deutsche Übersetzung eingeben.')
    if (dup?.exact) return setError(`Dieser Eintrag existiert bereits: „${displayTerm(dup.exact)}“ – ${dup.exact.translation}.`)
    if (dup && dup.sameTerm.length && !confirmSame) {
      setConfirmSame(true)
      return
    }
    save({
      id: item?.id,
      kind: f.kind,
      term: f.term.trim(),
      article: f.article.trim() || undefined,
      translation: f.translation.trim(),
      alternatives: f.alternatives
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      pos: f.pos || undefined,
      gender: f.gender || undefined,
      plural: f.plural.trim() || undefined,
      pronunciation: f.pronunciation.trim() || undefined,
      example: f.example.trim() || undefined,
      exampleTranslation: f.exampleTranslation.trim() || undefined,
      grammarNote: f.grammarNote.trim() || undefined,
      topic: f.topic,
      level: f.level,
    })
    toast(item ? 'Änderungen gespeichert' : 'Vokabel hinzugefügt – sie kommt als Nächstes dran')
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={item ? 'Vokabel bearbeiten' : 'Eigene Vokabel'} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Art">
          <Select value={f.kind} onChange={(e) => set({ kind: e.target.value as ItemKind })}>
            <option value="word">Vokabel</option>
            <option value="phrase">Wortgruppe</option>
            <option value="idiom">Redewendung</option>
            <option value="sentence">Satz</option>
          </Select>
        </Field>
        <Field label="Wortart">
          <Select value={f.pos} onChange={(e) => set({ pos: e.target.value as PartOfSpeech })}>
            <option value="">–</option>
            {Object.entries(POS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-[96px_1fr] gap-3 sm:col-span-2">
          <Field label="Artikel">
            <Input value={f.article} onChange={(e) => set({ article: e.target.value })} placeholder={lang === 'it' ? 'la' : ''} disabled={f.pos !== 'noun' && f.pos !== ''} />
          </Field>
          <Field label={`${LANGUAGES[lang].name} *`}>
            <Input value={f.term} onChange={(e) => set({ term: e.target.value })} placeholder={lang === 'it' ? 'z. B. finestra' : ''} autoCapitalize="none" />
          </Field>
        </div>
        <Field label="Deutsch *" hint="Mehrere Bedeutungen mit Semikolon trennen.">
          <Input value={f.translation} onChange={(e) => set({ translation: e.target.value })} placeholder="z. B. das Fenster" />
        </Field>
        <Field label="Weitere akzeptierte Bedeutungen" hint="Kommagetrennt.">
          <Input value={f.alternatives} onChange={(e) => set({ alternatives: e.target.value })} />
        </Field>
        {f.pos === 'noun' && (
          <>
            <Field label="Genus">
              <Select value={f.gender} onChange={(e) => set({ gender: e.target.value as Gender })}>
                <option value="">–</option>
                <option value="m">maskulin</option>
                <option value="f">feminin</option>
                <option value="mf">maskulin & feminin</option>
              </Select>
            </Field>
            <Field label="Plural (mit Artikel)">
              <Input value={f.plural} onChange={(e) => set({ plural: e.target.value })} placeholder="z. B. le finestre" />
            </Field>
          </>
        )}
        <Field label="Aussprache">
          <Input value={f.pronunciation} onChange={(e) => set({ pronunciation: e.target.value })} placeholder="z. B. fi-NÄS-tra" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Thema">
            <Select value={f.topic} onChange={(e) => set({ topic: e.target.value as TopicId })}>
              {Object.entries(TOPIC_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Niveau">
            <Select value={f.level} onChange={(e) => set({ level: e.target.value as CEFR })}>
              {CEFR_LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Beispielsatz">
          <Input value={f.example} onChange={(e) => set({ example: e.target.value })} />
        </Field>
        <Field label="Übersetzung des Beispiels">
          <Input value={f.exampleTranslation} onChange={(e) => set({ exampleTranslation: e.target.value })} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Grammatikhinweis">
            <Textarea value={f.grammarNote} onChange={(e) => set({ grammarNote: e.target.value })} className="min-h-20" />
          </Field>
        </div>
      </div>

      {error && (
        <div className="mt-5">
          <Notice tone="warn" icon={<IconAlert size={18} />}>
            {error}
          </Notice>
        </div>
      )}
      {confirmSame && dup && (
        <div className="mt-5">
          <Notice tone="warn" icon={<IconAlert size={18} />}>
            „{fullTerm}“ gibt es schon mit anderer Bedeutung: {dup.sameTerm.map((d) => d.translation).join(' · ')}. Wenn das ein anderes Wort ist, tippe
            noch einmal auf „Speichern“.
          </Notice>
        </div>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Abbrechen
        </Button>
        <Button onClick={submit}>{confirmSame ? 'Trotzdem speichern' : 'Speichern'}</Button>
      </div>
    </Sheet>
  )
}
