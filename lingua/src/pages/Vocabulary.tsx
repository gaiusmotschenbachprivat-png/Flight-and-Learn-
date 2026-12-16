import { useDeferredValue, useMemo, useState } from 'react'
import { KIND_LABEL, LANGUAGES, POS_LABEL, TOPIC_LABEL } from '../content'
import { useCourse, useStore } from '../db/store'
import { allItems, displayTerm, isLeech } from '../domain/course'
import { normalize, stripAccents } from '../domain/evaluate'
import { MASTERY_LABEL, mastery, type Mastery } from '../domain/srs'
import type { ItemKind, LearnItem, TopicId } from '../domain/types'
import { StackBar } from '../ui/charts'
import { useSpeechAvailable } from '../audio/speech'
import { IconChevronRight, IconFlag, IconList, IconPlus, IconSearch, IconStar, IconWords } from '../ui/icons'
import { Badge, Button, Card, Chip, EmptyState, Input, PageHeader, Segmented, Select, cx, toast } from '../ui/kit'
import { navigate, useRoute } from '../ui/router'
import { ItemSheet } from './vocab/ItemSheet'
import { ItemEditor } from './vocab/ItemEditor'
import { ListsPanel } from './vocab/Lists'

type StatusFilter = 'all' | Mastery | 'fav' | 'problem' | 'custom'
type Sort = 'curriculum' | 'alpha' | 'difficulty' | 'recent' | 'due'

export const MASTERY_COLOR: Record<Mastery, string> = {
  mastered: 'var(--primary)',
  solid: 'color-mix(in oklab, var(--primary) 62%, var(--surface))',
  unsure: 'color-mix(in oklab, var(--primary) 38%, var(--surface))',
  learning: 'color-mix(in oklab, var(--primary) 20%, var(--surface))',
  new: 'var(--surface-3)',
}

export function Vocabulary() {
  const route = useRoute()
  const course = useCourse()
  const tts = useSpeechAvailable(course.lang)
  const toggleMeta = useStore((s) => s.setMeta)
  const [tab, setTab] = useState<'all' | 'lists'>(route.query.get('tab') === 'lists' ? 'lists' : 'all')
  const [q, setQ] = useState('')
  const dq = useDeferredValue(q)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [kind, setKind] = useState<ItemKind | 'all'>('all')
  const [topic, setTopic] = useState<TopicId | 'all'>('all')
  const [sort, setSort] = useState<Sort>('curriculum')
  const [listFilter, setListFilter] = useState<string | null>(route.query.get('list'))
  const [open, setOpen] = useState<string | null>(null)
  const [editing, setEditing] = useState<LearnItem | 'new' | null>(null)

  const items = useMemo(() => allItems(course), [course])
  const counts = useMemo(() => {
    const c: Record<Mastery, number> = { mastered: 0, solid: 0, unsure: 0, learning: 0, new: 0 }
    for (const i of items) c[mastery(course.progress[i.id])]++
    return c
  }, [items, course.progress])

  const filtered = useMemo(() => {
    const needle = stripAccents(normalize(dq))
    const list = listFilter ? course.lists.find((l) => l.id === listFilter) : null
    let out = items.filter((i) => {
      const p = course.progress[i.id]
      const meta = course.meta[i.id]
      if (list && !list.itemIds.includes(i.id)) return false
      if (kind !== 'all' && i.kind !== kind) return false
      if (topic !== 'all' && i.topic !== topic) return false
      if (status === 'fav' && !meta?.favorite) return false
      if (status === 'problem' && !(meta?.flagged || isLeech(p))) return false
      if (status === 'custom' && !i.custom) return false
      if (['new', 'learning', 'unsure', 'solid', 'mastered'].includes(status) && mastery(p) !== status) return false
      if (needle) {
        const hay = stripAccents(normalize(`${displayTerm(i)} ${i.translation} ${(i.alternatives ?? []).join(' ')}`))
        if (!hay.includes(needle)) return false
      }
      return true
    })
    const pos = new Map(items.map((i, idx) => [i.id, idx]))
    const pr = (i: LearnItem) => course.progress[i.id]
    out = [...out].sort((a, b) => {
      switch (sort) {
        case 'alpha':
          return a.term.localeCompare(b.term, course.lang)
        case 'difficulty':
          return (pr(b)?.difficulty ?? -1) - (pr(a)?.difficulty ?? -1) || (pr(b)?.lapses ?? 0) - (pr(a)?.lapses ?? 0)
        case 'recent':
          return (pr(b)?.lastReview ?? '').localeCompare(pr(a)?.lastReview ?? '')
        case 'due':
          return (pr(a)?.lastReview ? pr(a)!.due : '9999').localeCompare(pr(b)?.lastReview ? pr(b)!.due : '9999')
        default:
          return pos.get(a.id)! - pos.get(b.id)!
      }
    })
    return out
  }, [items, course, dq, status, kind, topic, sort, listFilter])

  const activeList = listFilter ? course.lists.find((l) => l.id === listFilter) : null
  const [limit, setLimit] = useState(80)

  return (
    <div>
      <PageHeader
        overline={LANGUAGES[course.lang].name}
        title="Wortschatz"
        sub="Alles, was du lernst – mit Lernstand, Favoriten, Problemwörtern und eigenen Listen."
        action={
          <Button onClick={() => setEditing('new')}>
            <IconPlus size={18} /> Eigene Vokabel
          </Button>
        }
      />

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'all', label: 'Einträge' },
          { value: 'lists', label: `Wortlisten${course.lists.length ? ` (${course.lists.length})` : ''}` },
        ]}
        className="mb-6"
      />

      {tab === 'lists' ? (
        <ListsPanel
          onShow={(id) => {
            setListFilter(id)
            setTab('all')
          }}
        />
      ) : (
        <>
          <Card className="mb-6 p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <div className="text-[14px] font-medium text-ink">Wie sicher sitzt dein Wortschatz?</div>
              <div className="tabular text-[13px] text-muted">{items.length} Einträge</div>
            </div>
            <StackBar
              parts={(['mastered', 'solid', 'unsure', 'learning', 'new'] as Mastery[]).map((m) => ({ label: MASTERY_LABEL[m], value: counts[m], color: MASTERY_COLOR[m] }))}
            />
          </Card>

          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <IconSearch size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen – Italienisch oder Deutsch" className="pl-11" aria-label="Wortschatz durchsuchen" />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Select value={kind} onChange={(e) => setKind(e.target.value as ItemKind | 'all')} aria-label="Art">
                <option value="all">Alle Arten</option>
                {(Object.keys(KIND_LABEL) as ItemKind[]).map((k) => (
                  <option key={k} value={k}>
                    {k === 'word' ? 'Vokabeln' : k === 'phrase' ? 'Wortgruppen' : k === 'idiom' ? 'Redewendungen' : 'Sätze'}
                  </option>
                ))}
              </Select>
              <Select value={topic} onChange={(e) => setTopic(e.target.value as TopicId | 'all')} aria-label="Thema">
                <option value="all">Alle Themen</option>
                {(Object.keys(TOPIC_LABEL) as TopicId[]).map((t) => (
                  <option key={t} value={t}>
                    {TOPIC_LABEL[t]}
                  </option>
                ))}
              </Select>
              <div className="col-span-2 sm:col-span-1">
              <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sortierung">
                <option value="curriculum">Lehrplan</option>
                <option value="alpha">Alphabetisch</option>
                <option value="difficulty">Schwierigste zuerst</option>
                <option value="recent">Zuletzt geübt</option>
                <option value="due">Nächste Fälligkeit</option>
              </Select>
              </div>
            </div>
          </div>

          <div className="scroll-slim -mx-5 mb-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {(
              [
                ['all', 'Alle'],
                ['mastered', 'Sicher'],
                ['solid', 'Gefestigt'],
                ['unsure', 'Unsicher'],
                ['learning', 'Lernphase'],
                ['new', 'Neu'],
                ['fav', 'Favoriten'],
                ['problem', 'Problemwörter'],
                ['custom', 'Eigene'],
              ] as [StatusFilter, string][]
            ).map(([v, l]) => (
              <Chip key={v} active={status === v} onClick={() => setStatus(v)}>
                {l}
              </Chip>
            ))}
          </div>

          {activeList && (
            <div className="mb-4 flex items-center justify-between rounded-md bg-sage-soft/70 px-4 py-2.5 text-[14px]">
              <span className="flex items-center gap-2 text-ink-2">
                <IconList size={16} /> Liste: <span className="font-medium text-ink">{activeList.name}</span>
              </span>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => navigate(`session/list?list=${activeList.id}`)}>
                  Lernen
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setListFilter(null)}>
                  Filter aufheben
                </Button>
              </div>
            </div>
          )}

          {filtered.length === 0 ? (
            <Card>
              <EmptyState
                icon={<IconWords size={24} />}
                title={items.length ? 'Keine Treffer' : 'Noch keine Einträge'}
                text={items.length ? 'Passe Suche oder Filter an.' : 'Füge deine erste eigene Vokabel hinzu.'}
                action={!items.length && <Button onClick={() => setEditing('new')}>Vokabel hinzufügen</Button>}
              />
            </Card>
          ) : (
            <Card className="divide-y divide-line overflow-hidden">
              {filtered.slice(0, limit).map((i) => {
                const p = course.progress[i.id]
                const m = mastery(p)
                const meta = course.meta[i.id]
                return (
                  <div key={i.id} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2/50 sm:px-5">
                    <button
                      onClick={() => {
                        toggleMeta(i.id, { favorite: !meta?.favorite })
                        toast(meta?.favorite ? 'Aus Favoriten entfernt' : 'Als Favorit markiert')
                      }}
                      aria-label={meta?.favorite ? 'Favorit entfernen' : 'Als Favorit markieren'}
                      className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-full transition hover:bg-surface-2', meta?.favorite ? 'text-sand' : 'text-faint')}
                    >
                      <IconStar size={18} filled={meta?.favorite} />
                    </button>
                    <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpen(i.id)}>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="truncate font-display text-[17px] text-ink">{displayTerm(i)}</span>
                          {i.custom && <span className="shrink-0 text-[11px] text-faint">eigene</span>}
                        </span>
                        <span className="block truncate text-[13.5px] text-muted">
                          {i.translation.replace(/;/g, ',')}
                          {i.kind === 'word' && i.pos ? <span className="text-faint"> · {POS_LABEL[i.pos]}</span> : <span className="text-faint"> · {KIND_LABEL[i.kind]}</span>}
                        </span>
                      </span>
                      {(meta?.flagged || isLeech(p)) && <IconFlag size={15} className="shrink-0 text-sand" />}
                      <span className="hidden shrink-0 sm:block">
                        <MasteryBadge m={m} />
                      </span>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full sm:hidden" style={{ background: MASTERY_COLOR[m] }} aria-label={MASTERY_LABEL[m]} />
                      <IconChevronRight size={18} className="shrink-0 text-faint" />
                    </button>
                  </div>
                )
              })}
            </Card>
          )}
          {filtered.length > limit && (
            <div className="mt-4 flex justify-center">
              <Button variant="secondary" onClick={() => setLimit(limit + 120)}>
                Weitere {Math.min(120, filtered.length - limit)} anzeigen
              </Button>
            </div>
          )}
        </>
      )}

      <ItemSheet
        itemId={open}
        tts={tts}
        onClose={() => setOpen(null)}
        onEdit={(it) => {
          setOpen(null)
          setEditing(it)
        }}
      />
      <ItemEditor open={editing !== null} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
    </div>
  )
}

export function MasteryBadge({ m }: { m: Mastery }) {
  const tone = m === 'mastered' ? 'green' : m === 'solid' ? 'leaf' : m === 'unsure' ? 'sand' : 'neutral'
  return <Badge tone={tone}>{MASTERY_LABEL[m]}</Badge>
}
