// Grammar overview, dialogues, question-answer training and free writing.

import { useEffect, useMemo, useRef, useState } from 'react'
import { getPack, SITUATION_LABEL } from '../content'
import { useCourse, useStore } from '../db/store'
import { allItems, isLearned, isMastered } from '../domain/course'
import { evaluate, matchPattern, normalize, stripAccents, type Evaluation } from '../domain/evaluate'
import { shuffle } from '../domain/exercises'
import type { Dialogue, QuestionPrompt, WritingPrompt } from '../domain/types'
import { speak, useSpeechAvailable } from '../audio/speech'
import { IconArrowLeft, IconArrowRight, IconChat, IconCheck, IconClose, IconEye, IconGrammar, IconPen } from '../ui/icons'
import { Badge, Button, Card, EmptyState, Input, PageHeader, ProgressBar, SectionTitle, Textarea, cx, toast } from '../ui/kit'
import { navigate } from '../ui/router'
import { SpeakButton } from './exercises/ItemCard'

function BackLink({ to = 'learn', label = 'Lernen' }: { to?: string; label?: string }) {
  return (
    <button onClick={() => navigate(to)} className="mb-4 inline-flex items-center gap-1.5 text-[14px] text-muted transition hover:text-ink">
      <IconArrowLeft size={16} /> {label}
    </button>
  )
}

// ───────────────────────── Grammar ─────────────────────────

export function GrammarList() {
  const course = useCourse()
  const pack = getPack(course.lang)
  return (
    <div>
      <BackLink />
      <PageHeader title="Grammatik" sub="Kurze Regeln, klare Beispiele – und dann gezielt anwenden. Jede Übung wird wie eine Vokabel wiederholt." />
      {pack.grammar.length === 0 ? (
        <Card>
          <EmptyState icon={<IconGrammar size={24} />} title="Noch keine Grammatik für diese Sprache" />
        </Card>
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2">
          {pack.grammar.map((g) => {
            const done = g.exercises.filter((e) => isLearned(course.progress[e.id])).length
            const solid = g.exercises.filter((e) => isMastered(course.progress[e.id]) || (course.progress[e.id]?.stability ?? 0) >= 4).length
            return (
              <Card key={g.id} as="button" onClick={() => navigate(`learn/grammar/${encodeURIComponent(g.id)}`)} className="p-5">
                <div className="flex items-center justify-between">
                  <Badge>{g.level}</Badge>
                  <span className="tabular text-[12.5px] text-muted">
                    {done} / {g.exercises.length} geübt
                  </span>
                </div>
                <div className="mt-3 font-medium text-ink">{g.title}</div>
                <div className="mt-1 text-[13.5px] leading-snug text-muted">{g.summary}</div>
                <ProgressBar value={solid / g.exercises.length} className="mt-4" label="gefestigt" />
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function GrammarTopicPage({ id }: { id: string }) {
  const course = useCourse()
  const topic = getPack(course.lang).grammar.find((g) => g.id === id)
  if (!topic) return <EmptyState title="Thema nicht gefunden" action={<Button onClick={() => navigate('learn/grammar')}>Zur Übersicht</Button>} />
  return (
    <div>
      <BackLink to="learn/grammar" label="Grammatik" />
      <PageHeader overline={`Grammatik · ${topic.level}`} title={topic.title} sub={topic.summary} />
      <div className="space-y-3">
        {topic.rules.map((r) => (
          <Card key={r.title} className="p-5">
            <div className="text-[13px] font-medium text-muted">{r.title}</div>
            <div className="mt-1 font-display text-[18px] leading-relaxed text-ink">{r.body}</div>
          </Card>
        ))}
      </div>
      <div className="mt-8 flex justify-end">
        <Button size="lg" onClick={() => navigate(`session/grammar?topic=${encodeURIComponent(topic.id)}`)}>
          {topic.exercises.length} Übungen starten <IconArrowRight size={18} />
        </Button>
      </div>
    </div>
  )
}

// ───────────────────────── Dialogues & questions ─────────────────────────

export function DialogueList() {
  const course = useCourse()
  const pack = getPack(course.lang)
  return (
    <div>
      <BackLink />
      <PageHeader title="Dialogtraining" sub="Echte Gesprächssituationen: Du übernimmst deinen Part und ergänzt die fehlenden Stellen." />
      <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pack.dialogues.map((d) => (
          <Card key={d.id} as="button" onClick={() => navigate(`learn/dialogue/${encodeURIComponent(d.id)}`)} className="p-5">
            <div className="flex items-center gap-2">
              <Badge tone="green">{SITUATION_LABEL[d.situation]}</Badge>
              <Badge>{d.level}</Badge>
            </div>
            <div className="mt-3 font-display text-[19px] text-ink">{d.title}</div>
            <div className="mt-1 text-[13.5px] text-muted">{d.intro}</div>
          </Card>
        ))}
      </div>
      {pack.questions.length > 0 && (
        <section className="mt-10">
          <SectionTitle title="Auf Fragen antworten" sub="Freie Antworten über dich selbst – geprüft wird die sprachliche Struktur." />
          <Card as="button" onClick={() => navigate('learn/questions')} className="flex items-center gap-4 p-5">
            <span className="grid h-11 w-11 place-items-center rounded-[12px] bg-sage-soft text-primary">
              <IconChat size={21} />
            </span>
            <span>
              <span className="block font-medium text-ink">{pack.questions.length} Fragen aus dem Alltag</span>
              <span className="block text-[13.5px] text-muted">„Come ti chiami?“, „Di dove sei?“, „Che cosa fai nel tempo libero?“ …</span>
            </span>
          </Card>
        </section>
      )}
    </div>
  )
}

export function DialoguePage({ id }: { id: string }) {
  const course = useCourse()
  const dlg = getPack(course.lang).dialogues.find((d) => d.id === id)
  if (!dlg) return <EmptyState title="Dialog nicht gefunden" action={<Button onClick={() => navigate('learn/dialogues')}>Zur Übersicht</Button>} />
  return <DialogueRunner key={dlg.id} dlg={dlg} />
}

function DialogueRunner({ dlg }: { dlg: Dialogue }) {
  const course = useCourse()
  const lenient = useStore((s) => s.prefs.lenientAccents)
  const rate = useStore((s) => s.prefs.speechRate)
  const logPractice = useStore((s) => s.logPractice)
  const tts = useSpeechAvailable(course.lang)
  const [pos, setPos] = useState(0)
  const [value, setValue] = useState('')
  const [results, setResults] = useState<Record<number, Evaluation & { given: string }>>({})
  const [showTr, setShowTr] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const line = dlg.lines[pos]
  const done = pos >= dlg.lines.length

  useEffect(() => {
    if (done) {
      const vals = Object.values(results)
      logPractice(vals.filter((r) => r.ok).length, vals.filter((r) => !r.ok).length)
      return
    }
    if (!line.gap) {
      if (tts) speak(line.text, course.lang, rate)
      const t = setTimeout(() => setPos((p) => p + 1), Math.min(3200, 900 + line.text.length * 38))
      return () => clearTimeout(t)
    }
    input.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos])
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), [pos, results])

  const check = () => {
    if (!line?.gap || !value.trim()) return
    const r = evaluate(value, [line.gap.answer, ...(line.gap.alternatives ?? [])], { lang: course.lang, lenientAccents: lenient })
    setResults((x) => ({ ...x, [pos]: { ...r, given: value } }))
    if (tts) speak(line.text, course.lang, rate)
  }
  const next = () => {
    setValue('')
    setPos(pos + 1)
  }

  const gapped = (text: string, ans: string) => {
    const i = text.toLowerCase().indexOf(ans.toLowerCase())
    return i < 0 ? { before: text, after: '' } : { before: text.slice(0, i), after: text.slice(i + ans.length) }
  }
  const correct = Object.values(results).filter((r) => r.ok).length
  const gaps = dlg.lines.filter((l) => l.gap).length

  return (
    <div className="mx-auto max-w-[720px]">
      <BackLink to="learn/dialogues" label="Dialoge" />
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <div className="eyebrow mb-2">{SITUATION_LABEL[dlg.situation]} · {dlg.level}</div>
          <h1 className="font-display text-[30px] font-medium leading-tight">{dlg.title}</h1>
          <p className="mt-1.5 text-[15px] text-muted">{dlg.intro}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setShowTr(!showTr)}>
          <IconEye size={16} /> {showTr ? 'Übersetzung aus' : 'Übersetzung'}
        </Button>
      </div>
      <div className="space-y-3">
        {dlg.lines.slice(0, Math.min(pos + 1, dlg.lines.length)).map((l, i) => {
          const me = !!l.gap
          const r = results[i]
          const { before, after } = l.gap ? gapped(l.text, l.gap.answer) : { before: l.text, after: '' }
          return (
            <div key={i} className={cx('anim-rise flex', me ? 'justify-end' : 'justify-start')}>
              <div className={cx('max-w-[88%] rounded-[18px] px-4 py-3', me ? 'rounded-br-[6px] bg-primary/[0.08] dark:bg-primary/[0.12]' : 'rounded-bl-[6px] border border-line bg-surface')}>
                <div className="mb-1 flex items-center justify-between gap-3 text-[11.5px] font-medium uppercase tracking-wider text-muted">
                  {l.speaker}
                  {tts && (!me || r) && <SpeakButton text={l.text} lang={course.lang} size="sm" />}
                </div>
                <div className="font-display text-[18px] leading-snug text-ink">
                  {me && !r ? (
                    <>
                      {before}
                      <span className="mx-1 inline-block min-w-16 border-b-2 border-sage text-center text-faint">…</span>
                      {after}
                    </>
                  ) : (
                    l.text
                  )}
                </div>
                {(showTr || (me && !r)) && <div className="mt-1 text-[13.5px] text-muted">{l.translation}</div>}
                {r && (
                  <div className={cx('mt-2 flex items-center gap-1.5 text-[13px]', r.ok ? 'text-leaf' : 'text-clay')}>
                    {r.ok ? <IconCheck size={14} /> : <IconClose size={14} />}
                    {r.ok ? (r.verdict === 'correct' ? 'Richtig' : r.message) : `Deine Antwort: „${r.given}“ · richtig: ${l.gap!.answer}`}
                  </div>
                )}
              </div>
            </div>
          )
        })}
        <div ref={end} />
      </div>

      {!done && line.gap && (
        <div className="sticky bottom-24 mt-6 rounded-[18px] border border-line bg-surface p-3 shadow-lg nav:bottom-6">
          {!results[pos] ? (
            <div className="flex gap-2">
              <Input
                ref={input}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && check()}
                placeholder="Ergänze die Lücke …"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-label="Antwort"
              />
              <Button onClick={check} disabled={!value.trim()}>
                Prüfen
              </Button>
            </div>
          ) : (
            <div className="flex justify-end">
              <Button onClick={next} autoFocus>
                Weiter <IconArrowRight size={17} />
              </Button>
            </div>
          )}
        </div>
      )}

      {done && (
        <Card className="anim-rise mt-8 p-6">
          <div className="font-display text-[22px] text-ink">Dialog abgeschlossen</div>
          <p className="mt-1 text-[14.5px] text-muted">
            {correct} von {gaps} Lücken richtig ergänzt.
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => { setResults({}); setValue(''); setPos(0) }}>
              Noch einmal
            </Button>
            <Button onClick={() => navigate('learn/dialogues')}>Weitere Dialoge</Button>
          </div>
        </Card>
      )}
    </div>
  )
}

export function QuestionsPage() {
  const course = useCourse()
  const pack = getPack(course.lang)
  const [order] = useState<QuestionPrompt[]>(() => shuffle(pack.questions))
  const [i, setI] = useState(0)
  const [value, setValue] = useState('')
  const [res, setRes] = useState<{ ok: boolean; accent: boolean; self?: boolean } | null>(null)
  const [score, setScore] = useState({ ok: 0, wrong: 0 })
  const [tr, setTr] = useState(false)
  const tts = useSpeechAvailable(course.lang)
  const rate = useStore((s) => s.prefs.speechRate)
  const logPractice = useStore((s) => s.logPractice)
  const q = order[i]

  useEffect(() => {
    if (q && tts) speak(q.question, course.lang, rate)
  }, [q, tts, course.lang, rate])

  if (!pack.questions.length) return <EmptyState title="Keine Fragen für diese Sprache" />
  if (!q)
    return (
      <div className="mx-auto max-w-[640px]">
        <BackLink to="learn/dialogues" label="Dialogtraining" />
        <Card className="p-6">
          <div className="font-display text-[24px]">Alle Fragen beantwortet</div>
          <p className="mt-1 text-muted">
            {score.ok} von {score.ok + score.wrong} Antworten waren sprachlich passend.
          </p>
          <div className="mt-5 flex justify-end">
            <Button onClick={() => navigate('learn/dialogues')}>Zurück</Button>
          </div>
        </Card>
      </div>
    )

  const check = () => {
    if (!value.trim()) return
    const r = matchPattern(value, q.accept)
    setRes(r)
  }
  const next = (ok: boolean) => {
    setScore((s) => ({ ok: s.ok + (ok ? 1 : 0), wrong: s.wrong + (ok ? 0 : 1) }))
    logPractice(ok ? 1 : 0, ok ? 0 : 1)
    setRes(null)
    setValue('')
    setTr(false)
    setI(i + 1)
  }

  return (
    <div className="mx-auto max-w-[640px]">
      <BackLink to="learn/dialogues" label="Dialogtraining" />
      <div className="mb-6 flex items-center gap-4">
        <ProgressBar value={i / order.length} className="flex-1" label="Fortschritt" />
        <span className="tabular text-[13px] text-muted">
          {i + 1} / {order.length}
        </span>
      </div>
      <div key={q.id} className="anim-rise">
        <div className="eyebrow mb-4">Frage & Antwort · Antworte über dich</div>
        <div className="flex items-center gap-4">
          <h1 className="font-display text-[34px] font-medium leading-tight text-ink">{q.question}</h1>
          {tts && <SpeakButton text={q.question} lang={course.lang} />}
        </div>
        <button onClick={() => setTr(!tr)} className="mt-2 text-[14px] text-muted hover:text-ink">
          {tr ? q.translation : 'Übersetzung zeigen'}
        </button>
        <div className="mt-8">
          <Textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                if (!res) check()
              }
            }}
            disabled={!!res}
            rows={2}
            placeholder="Deine Antwort auf Italienisch …"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="text-[18px]"
            aria-label="Antwort"
          />
        </div>
        {!res ? (
          <div className="mt-6 flex justify-end">
            <Button size="lg" onClick={check} disabled={!value.trim()}>
              Prüfen
            </Button>
          </div>
        ) : (
          <div className={cx('anim-rise mt-6 rounded-[18px] border p-5', res.ok ? 'border-leaf/40 bg-leaf-soft/50' : 'border-sand/40 bg-sand-soft/60')}>
            <div className="font-medium text-ink">{res.ok ? (res.accent ? 'Passt – achte auf die Akzente.' : 'Passt!') : 'Diese Antwortstruktur kenne ich nicht.'}</div>
            <p className="mt-1 text-[14px] text-ink-2">
              {res.ok
                ? 'Deine Antwort folgt einer typischen Struktur für diese Frage. Inhaltliche Details (Namen, Orte, Zahlen) prüft LINGUA nicht.'
                : 'Vielleicht ist sie trotzdem richtig – freie Sätze können nur begrenzt automatisch geprüft werden. Vergleiche mit dem Beispiel:'}
            </p>
            <div className="mt-3 rounded-md bg-surface/70 px-4 py-3">
              <div className="font-display text-[17px] text-ink">{q.model}</div>
              <div className="text-[13.5px] text-muted">{q.modelTranslation}</div>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {!res.ok && (
                <Button variant="ghost" onClick={() => next(true)}>
                  Meine Antwort war richtig
                </Button>
              )}
              <Button onClick={() => next(res.ok)}>
                Weiter <IconArrowRight size={17} />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ───────────────────────── Writing ─────────────────────────

export function WritingList() {
  const course = useCourse()
  const pack = getPack(course.lang)
  return (
    <div>
      <BackLink />
      <PageHeader title="Schreibtraining" sub="Trainiere die aktive Produktion: erst gezielte Übersetzungen, dann eigene Texte." />
      <Card as="button" onClick={() => navigate('session/writing')} className="mb-8 flex items-center gap-4 p-5">
        <span className="grid h-11 w-11 place-items-center rounded-[12px] bg-sage-soft text-primary">
          <IconPen size={21} />
        </span>
        <span className="flex-1">
          <span className="block font-medium text-ink">Übersetzen & ergänzen</span>
          <span className="block text-[13.5px] text-muted">Getippte Übersetzungen, Lückentexte und freie Abfragen mit deinem bekannten Wortschatz.</span>
        </span>
        <IconArrowRight size={18} className="text-faint" />
      </Card>
      <SectionTitle title="Freie Texte" sub="Mit Wortschatz-Feedback und Mustertext zum Vergleichen." />
      <div className="grid gap-3 sm:grid-cols-2">
        {pack.writing.map((w) => {
          const n = course.writings.filter((x) => x.promptId === w.id).length
          return (
            <Card key={w.id} as="button" onClick={() => navigate(`learn/writing/${encodeURIComponent(w.id)}`)} className="p-5">
              <div className="flex items-center justify-between">
                <Badge>{w.level}</Badge>
                {n > 0 && <span className="text-[12.5px] text-muted">{n}× geschrieben</span>}
              </div>
              <div className="mt-3 font-medium text-ink">{w.title}</div>
              <div className="mt-1 text-[13.5px] leading-snug text-muted">{w.task}</div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

export function WritingPage({ id }: { id: string }) {
  const course = useCourse()
  const prompt = getPack(course.lang).writing.find((w) => w.id === id)
  if (!prompt) return <EmptyState title="Aufgabe nicht gefunden" />
  return <WritingEditor key={prompt.id} prompt={prompt} />
}

function WritingEditor({ prompt }: { prompt: WritingPrompt }) {
  const course = useCourse()
  const save = useStore((s) => s.saveWriting)
  const last = [...course.writings].reverse().find((w) => w.promptId === prompt.id)
  const [text, setText] = useState(last?.text ?? '')
  const [analysis, setAnalysis] = useState<ReturnType<typeof analyse> | null>(null)
  const items = useMemo(() => allItems(course), [course])
  const words = text.trim() ? text.trim().split(/\s+/).length : 0

  return (
    <div className="mx-auto max-w-[760px]">
      <BackLink to="learn/writing" label="Schreibtraining" />
      <PageHeader overline={`Freies Schreiben · ${prompt.level}`} title={prompt.title} sub={prompt.task} />
      <div className="mb-3 flex flex-wrap gap-1.5">
        <span className="mr-1 text-[13px] text-muted">Hilfreiche Wörter:</span>
        {prompt.suggested.map((s) => (
          <Badge key={s}>{s}</Badge>
        ))}
      </div>
      <Textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setAnalysis(null)
        }}
        rows={9}
        placeholder="Scrivi qui …"
        className="text-[17px] leading-relaxed"
        spellCheck={false}
        aria-label="Dein Text"
      />
      <div className="mt-2 flex justify-between text-[13px] text-muted">
        <span className="tabular">
          {words} Wörter · Ziel: mindestens {prompt.minWords}
        </span>
      </div>
      <div className="mt-5 flex justify-end">
        <Button size="lg" disabled={words < 3} onClick={() => setAnalysis(analyse(text, prompt, items, course.progress))}>
          Auswerten
        </Button>
      </div>

      {analysis && (
        <div className="anim-rise mt-8 space-y-4">
          <Card className="p-5">
            <div className="font-medium text-ink">Rückmeldung zu deinem Text</div>
            <ul className="mt-3 space-y-2 text-[14.5px] text-ink-2">
              <li>
                {words >= prompt.minWords ? '✓' : '·'} Länge: {words} von mindestens {prompt.minWords} Wörtern
              </li>
              <li>
                ✓ Bekannter Wortschatz verwendet: <span className="font-medium text-ink">{analysis.known.length}</span>
                {analysis.known.length > 0 && <span className="text-muted"> ({analysis.known.slice(0, 12).join(', ')}{analysis.known.length > 12 ? ' …' : ''})</span>}
              </li>
              <li>
                Vorgeschlagene Wörter genutzt: {analysis.suggestedUsed.length} / {prompt.suggested.length}
                {analysis.suggestedMissing.length > 0 && <span className="text-muted"> · noch nicht: {analysis.suggestedMissing.join(', ')}</span>}
              </li>
              {analysis.unknown.length > 0 && (
                <li>
                  Nicht im Kurswortschatz – prüfe Schreibweise und Form: <span className="text-sand">{analysis.unknown.slice(0, 15).join(', ')}</span>
                </li>
              )}
            </ul>
            <p className="mt-4 text-[12.5px] leading-relaxed text-faint">
              Hinweis: Eine automatische Grammatik- und Stilkorrektur (KI) ist noch nicht integriert. Vergleiche deinen Text mit dem Mustertext und bewerte
              ihn selbst.
            </p>
          </Card>
          <Card className="p-5">
            <div className="text-[13px] font-medium text-muted">Mustertext</div>
            <p className="mt-2 font-display text-[18px] leading-relaxed text-ink">{prompt.model}</p>
            <p className="mt-3 text-[14px] leading-relaxed text-muted">{prompt.modelTranslation}</p>
          </Card>
          <div className="flex justify-end gap-3">
            <Button
              onClick={() => {
                save(prompt.id, text)
                toast('Text gespeichert')
                navigate('learn/writing')
              }}
            >
              Speichern & abschließen
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function analyse(text: string, prompt: WritingPrompt, items: ReturnType<typeof allItems>, progress: Record<string, { lastReview?: string }>) {
  const tokens = [...new Set(normalize(text).split(' ').flatMap((t) => t.split("'")).filter((t) => t.length > 1))]
  const forms = new Map<string, string>()
  const all = new Set<string>()
  for (const i of items) {
    const variants = [i.term, i.plural?.split(' ').pop(), ...(i.forms?.map((f) => f.value.split(' ').pop()) ?? [])].filter(Boolean) as string[]
    for (const v of variants) {
      for (const part of normalize(v).split(' ')) {
        const k = stripAccents(part)
        all.add(k)
        if (isLearned(progress[i.id] as never)) forms.set(k, i.term)
      }
    }
  }
  const common = new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'una', 'uno', 'di', 'a', 'da', 'in', 'su', 'del', 'della', 'al', 'alla', 'nel', 'nella', 'mi', 'ti', 'si', 'ci', 'vi', 'non', 'che', 'mio', 'mia', 'tuo', 'tua', 'suo', 'sua', 'poi', 'ho', 'ha', 'sono', 'è'])
  const known = new Set<string>()
  const unknown: string[] = []
  for (const t of tokens) {
    const k = stripAccents(t)
    if (forms.has(k)) known.add(forms.get(k)!)
    else if (!all.has(k) && !common.has(t) && !/^\d+$/.test(t)) unknown.push(t)
  }
  const used = prompt.suggested.filter((s) => {
    const item = items.find((i) => i.term === s)
    const vs = [s, ...(item?.forms?.map((f) => f.value.split(' ').pop()!) ?? []), item?.plural?.split(' ').pop() ?? ''].filter(Boolean).map((v) => stripAccents(normalize(v)))
    return tokens.some((t) => vs.includes(stripAccents(t)))
  })
  return { known: [...known], unknown, suggestedUsed: used, suggestedMissing: prompt.suggested.filter((s) => !used.includes(s)) }
}
