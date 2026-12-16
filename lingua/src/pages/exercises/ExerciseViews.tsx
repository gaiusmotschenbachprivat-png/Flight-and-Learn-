// Renders every exercise type, evaluates the answer and reports a rating to the session.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { speak } from '../../audio/speech'
import { acceptedTerms, acceptedTranslations, displayTerm } from '../../domain/course'
import { evaluate, normalize, sentenceTokens, stripAccents, suggestedRating, type Evaluation } from '../../domain/evaluate'
import { EXERCISE_LABEL, shortMeaning, type Exercise } from '../../domain/exercises'
import { previewIntervals, newProgress } from '../../domain/srs'
import type { ItemProgress, LangCode, LearnItem, Rating } from '../../domain/types'
import { useStore } from '../../db/store'
import { IconArrowRight, IconCheck, IconClose, IconEye } from '../../ui/icons'
import { Button, Kbd, cx } from '../../ui/kit'
import { ItemDetails, ItemHeader, SpeakButton } from './ItemCard'
import type { Step } from '../../domain/session'

export interface StepResult {
  rating: Rating
  correct: boolean
  given?: string
  expected?: string
}

const ACCENTS: Record<LangCode, string[]> = {
  it: ['à', 'è', 'é', 'ì', 'ò', 'ù'],
  fr: ['à', 'â', 'ç', 'é', 'è', 'ê', 'ë', 'î', 'ï', 'ô', 'ù', 'û', 'œ'],
  es: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'],
  pt: ['á', 'â', 'ã', 'à', 'ç', 'é', 'ê', 'í', 'ó', 'ô', 'õ', 'ú'],
  de: ['ä', 'ö', 'ü', 'ß'],
  en: [],
}

interface Props {
  step: Step
  tts: boolean
  progress?: ItemProgress
  extraAlternatives: string[]
  onDone: (r: StepResult) => void
  onIntro: (known: boolean) => void
}

export function ExerciseView(p: Props) {
  return (
    <div data-ex={p.step.exercise.type}>
      <ExerciseBody {...p} />
    </div>
  )
}

function ExerciseBody(p: Props) {
  const ex = p.step.exercise
  switch (ex.type) {
    case 'intro':
      return <IntroView item={ex.item} tts={p.tts} onIntro={p.onIntro} />
    case 'flashcard':
      return <FlashcardView item={ex.item} tts={p.tts} progress={p.progress} onDone={p.onDone} />
    case 'choice':
    case 'listening':
      return <ChoiceView ex={ex} tts={p.tts} onDone={p.onDone} />
    case 'order':
      return <OrderView ex={ex} tts={p.tts} onDone={p.onDone} />
    default:
      return <TypedView ex={ex} tts={p.tts} extraAlternatives={p.extraAlternatives} onDone={p.onDone} />
  }
}

function Label({ children, retry }: { children: ReactNode; retry?: boolean }) {
  return (
    <div className="eyebrow mb-5 flex items-center gap-2">
      {children}
      {retry && <span className="rounded-full bg-sand-soft px-2 py-px text-[10.5px] text-sand normal-case tracking-normal">noch einmal</span>}
    </div>
  )
}

// ───────────────────────── Intro ─────────────────────────

function IntroView({ item, tts, onIntro }: { item: LearnItem; tts: boolean; onIntro: (known: boolean) => void }) {
  const autoplay = useStore((s) => s.prefs.autoplayAudio)
  const rate = useStore((s) => s.prefs.speechRate)
  useEffect(() => {
    if (tts && autoplay) speak(displayTerm(item), item.lang, rate)
  }, [item, tts, autoplay, rate])
  useEnter(() => onIntro(false))
  return (
    <div className="anim-rise">
      <Label>Neu · {item.kind === 'word' ? 'Vokabel' : item.kind === 'phrase' ? 'Wortgruppe' : item.kind === 'idiom' ? 'Redewendung' : 'Satz'}</Label>
      <ItemHeader item={item} tts={tts} big />
      <div className="mt-7">
        <ItemDetails item={item} tts={tts} />
      </div>
      <Actions>
        <Button variant="ghost" onClick={() => onIntro(true)}>
          Kenne ich schon
        </Button>
        <Button size="lg" onClick={() => onIntro(false)} className="min-w-44">
          Verstanden <IconArrowRight size={18} />
        </Button>
      </Actions>
    </div>
  )
}

// ───────────────────────── Flashcard ─────────────────────────

const RATING_LABEL: Record<Rating, string> = { 1: 'Nicht gewusst', 2: 'Schwierig', 3: 'Gewusst', 4: 'Sehr sicher' }

function FlashcardView({ item, tts, progress, onDone }: { item: LearnItem; tts: boolean; progress?: ItemProgress; onDone: (r: StepResult) => void }) {
  const [shown, setShown] = useState(false)
  const intervals = useMemo(() => previewIntervals(progress ?? newProgress(item.id, new Date()), new Date()), [progress, item.id])
  useEnter(() => (shown ? onDone({ rating: 3, correct: true }) : setShown(true)))
  useEffect(() => {
    if (!shown) return
    const k = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (n >= 1 && n <= 4) onDone({ rating: n as Rating, correct: n >= 2 })
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [shown, onDone])
  return (
    <div className="anim-rise">
      <Label>{EXERCISE_LABEL.flashcard} · Was bedeutet das?</Label>
      <ItemHeader item={item} tts={tts} big />
      {!shown ? (
        <Actions>
          <Button size="lg" variant="secondary" onClick={() => setShown(true)} className="min-w-52">
            <IconEye size={18} /> Lösung aufdecken
          </Button>
        </Actions>
      ) : (
        <>
          <div className="anim-rise mt-7">
            <ItemDetails item={item} tts={tts} />
          </div>
          <div className="mt-8">
            <div className="mb-2 text-center text-[13px] text-muted">Wie gut wusstest du es?</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([1, 2, 3, 4] as Rating[]).map((r) => (
                <button
                  key={r}
                  onClick={() => onDone({ rating: r, correct: r >= 2 })}
                  className={cx(
                    'flex flex-col items-center rounded-[14px] border px-3 py-3 transition active:scale-[0.98]',
                    r === 1 && 'border-clay/30 bg-clay-soft/60 hover:bg-clay-soft',
                    r === 2 && 'border-sand/30 bg-sand-soft/60 hover:bg-sand-soft',
                    r === 3 && 'border-sage/40 bg-sage-soft/70 hover:bg-sage-soft',
                    r === 4 && 'border-primary/30 bg-leaf-soft/70 hover:bg-leaf-soft',
                  )}
                >
                  <span className="text-[14.5px] font-medium text-ink">{RATING_LABEL[r]}</span>
                  <span className="tabular mt-0.5 text-[12px] text-muted">
                    {intervals[r]} <span className="hidden sm:inline">· <Kbd>{r}</Kbd></span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ───────────────────────── Choice & listening ─────────────────────────

function ChoiceView({ ex, tts, onDone }: { ex: Extract<Exercise, { type: 'choice' | 'listening' }>; tts: boolean; onDone: (r: StepResult) => void }) {
  const [picked, setPicked] = useState<string | null>(null)
  const item = ex.item
  const rate = useStore((s) => s.prefs.speechRate)
  const listening = ex.type === 'listening'
  useEffect(() => {
    if (listening && tts) speak(displayTerm(item), item.lang, rate)
  }, [listening, tts, item, rate])
  const ok = picked !== null && normalize(picked) === normalize(ex.answer)
  const choose = (o: string) => {
    if (picked !== null) return
    setPicked(o)
  }
  useEffect(() => {
    if (picked !== null) return
    const k = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (n >= 1 && n <= ex.options.length) choose(ex.options[n - 1])
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })
  const prompt =
    listening ? (
      <div className="flex flex-col items-center py-4">
        <SpeakButton text={displayTerm(item)} lang={item.lang} size="lg" label="Noch einmal anhören" />
        <button onClick={() => speak(displayTerm(item), item.lang, rate * 0.7)} className="mt-3 text-[13px] text-muted underline-offset-4 hover:underline">
          langsamer abspielen
        </button>
      </div>
    ) : ex.direction === 'f2n' ? (
      <ItemHeader item={item} tts={tts} big />
    ) : (
      <h2 className="font-display text-[32px] font-medium leading-tight text-ink sm:text-[36px]">{shortMeaning(item)}</h2>
    )
  return (
    <div className="anim-rise">
      <Label>
        {listening ? 'Hörverständnis · Was hörst du?' : ex.direction === 'f2n' ? 'Auswahl · Was bedeutet das?' : 'Auswahl · Wie heißt das auf ' + langName(item.lang) + '?'}
      </Label>
      {prompt}
      <div className="mt-8 grid gap-2.5 sm:grid-cols-2">
        {ex.options.map((o, i) => {
          const isAns = normalize(o) === normalize(ex.answer)
          const state = picked === null ? 'idle' : isAns ? 'right' : picked === o ? 'wrong' : 'dim'
          return (
            <button
              key={o}
              data-option
              onClick={() => choose(o)}
              disabled={picked !== null}
              className={cx(
                'flex min-h-14 items-center gap-3 rounded-[14px] border px-4 py-3 text-left text-[16px] transition duration-200',
                state === 'idle' && 'border-line bg-surface hover:border-line-strong hover:shadow-sm active:scale-[0.99]',
                state === 'right' && 'border-leaf bg-leaf-soft text-ink',
                state === 'wrong' && 'anim-shake border-clay bg-clay-soft text-ink',
                state === 'dim' && 'border-line bg-surface opacity-50',
              )}
            >
              <span className="tabular grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-[12px] text-muted">
                {state === 'right' ? <IconCheck size={14} className="text-leaf" /> : state === 'wrong' ? <IconClose size={14} className="text-clay" /> : i + 1}
              </span>
              <span className={ex.type === 'choice' && ex.direction === 'n2f' ? 'font-display text-[18px]' : ''}>{o}</span>
            </button>
          )
        })}
      </div>
      {picked !== null && (
        <Feedback
          evaluation={{ verdict: ok ? 'correct' : 'wrong', ok, expected: ex.answer, message: ok ? 'Richtig.' : `Richtig ist: ${ex.answer}` }}
          item={item}
          tts={tts}
          given={picked}
          onContinue={onDone}
          showItem
        />
      )}
    </div>
  )
}

// ───────────────────────── Typed answers ─────────────────────────

type TypedEx = Extract<Exercise, { type: 'translate' | 'reverse' | 'spelling' | 'cloze' | 'active' | 'free' | 'grammar' }>

function TypedView({ ex, tts, extraAlternatives, onDone }: { ex: TypedEx; tts: boolean; extraAlternatives: string[]; onDone: (r: StepResult) => void }) {
  const lenient = useStore((s) => s.prefs.lenientAccents)
  const rate = useStore((s) => s.prefs.speechRate)
  const courseLang = useStore((s) => s.profile.targetLang)
  const [value, setValue] = useState('')
  const [result, setResult] = useState<Evaluation | null>(null)
  const input = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const item = ex.type === 'grammar' ? null : ex.item
  const lang: LangCode = item?.lang ?? courseLang

  const spec = useMemo(() => {
    switch (ex.type) {
      case 'translate':
        return { accepted: acceptedTerms(ex.item), lang: ex.item.lang, label: `Übersetzung · Wie heißt das auf ${langName(ex.item.lang)}?`, placeholder: `Auf ${langName(ex.item.lang)} …` }
      case 'active':
        return { accepted: acceptedTerms(ex.item), lang: ex.item.lang, label: `Aktive Übersetzung · Übersetze den Satz`, placeholder: `Auf ${langName(ex.item.lang)} …` }
      case 'reverse':
        return { accepted: acceptedTranslations(ex.item, extraAlternatives), lang: 'de' as LangCode, label: 'Rückübersetzung · Was bedeutet das auf Deutsch?', placeholder: 'Auf Deutsch …', split: ex.item.kind === 'word' }
      case 'spelling':
        return { accepted: acceptedTerms(ex.item), lang: ex.item.lang, label: 'Rechtschreibung · Schreibe, was du hörst', placeholder: 'Was hörst du?' }
      case 'cloze':
        return { accepted: [ex.answer], lang: ex.item.lang, label: 'Lückentext · Ergänze das fehlende Wort', placeholder: '…' }
      case 'free':
        return { accepted: ex.answers, lang: ex.item.lang, label: 'Freie Abfrage', placeholder: 'Deine Antwort …' }
      case 'grammar':
        return { accepted: [ex.exercise.answer, ...(ex.exercise.alternatives ?? [])], lang, label: `Grammatik · ${ex.topicTitle}`, placeholder: 'Ergänze …' }
    }
  }, [ex, extraAlternatives, lang])

  useEffect(() => {
    if (ex.type === 'spelling' && tts) speak(displayTerm(ex.item), ex.item.lang, rate)
    input.current?.focus()
  }, [ex, tts, rate])

  const check = () => {
    if (result) return
    const r = evaluate(value, spec.accepted, {
      lang: spec.lang,
      splitCommas: 'split' in spec ? spec.split : false,
      lenientAccents: lenient,
    })
    if (r.verdict === 'empty') return
    setResult(r)
  }

  const insert = (ch: string) => {
    const el = input.current
    if (!el) return setValue((v) => v + ch)
    const s = el.selectionStart ?? value.length
    const e = el.selectionEnd ?? value.length
    const next = value.slice(0, s) + ch + value.slice(e)
    setValue(next)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(s + ch.length, s + ch.length)
    })
  }

  const multiline = ex.type === 'active' || (ex.type === 'translate' && ex.item.kind !== 'word')

  let prompt: ReactNode
  switch (ex.type) {
    case 'translate':
    case 'active':
      prompt = (
        <>
          <h2 className="font-display text-[30px] font-medium leading-tight text-ink sm:text-[34px]">{ex.type === 'translate' && ex.item.kind === 'word' ? shortMeaning(ex.item) : ex.item.translation}</h2>
          {ex.item.pos === 'noun' && ex.type === 'translate' && <p className="mt-2 text-[13.5px] text-muted">Mit Artikel</p>}
        </>
      )
      break
    case 'reverse':
      prompt = <ItemHeader item={ex.item} tts={tts} big />
      break
    case 'spelling':
      prompt = (
        <div className="flex flex-col items-center py-2">
          <SpeakButton text={displayTerm(ex.item)} lang={ex.item.lang} size="lg" label="Noch einmal anhören" />
          <button onClick={() => speak(displayTerm(ex.item), ex.item.lang, rate * 0.7)} className="mt-3 text-[13px] text-muted underline-offset-4 hover:underline">
            langsamer abspielen
          </button>
        </div>
      )
      break
    case 'free':
      prompt = <h2 className="font-display text-[26px] font-medium leading-snug text-ink">{ex.question}</h2>
      break
    case 'cloze':
      prompt = (
        <div>
          <p className="font-display text-[26px] leading-snug text-ink sm:text-[30px]">
            {ex.before}
            <span className={cx('mx-1 inline-block min-w-24 border-b-2 text-center', result ? (result.ok ? 'border-leaf text-leaf' : 'border-clay text-clay') : 'border-sage text-transparent')}>
              {result ? ex.answer : '·'}
            </span>
            {ex.after}
          </p>
          {ex.translation && <p className="mt-3 text-[15px] text-muted">{ex.translation}</p>}
        </div>
      )
      break
    case 'grammar': {
      const [b, a] = ex.exercise.prompt.split('___')
      prompt = (
        <div>
          <p className="font-display text-[28px] leading-snug text-ink">
            {b}
            <span className={cx('mx-1 inline-block min-w-20 border-b-2 text-center', result ? (result.ok ? 'border-leaf text-leaf' : 'border-clay text-clay') : 'border-sage text-transparent')}>
              {result ? ex.exercise.answer : '·'}
            </span>
            {a}
          </p>
          {ex.exercise.hint && <p className="mt-2 text-[14.5px] text-muted">({ex.exercise.hint})</p>}
        </div>
      )
      break
    }
  }

  const common = {
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue(e.target.value),
    disabled: !!result,
    placeholder: spec.placeholder,
    autoCapitalize: 'none',
    autoCorrect: 'off',
    spellCheck: false,
    autoComplete: 'off',
    'aria-label': 'Antwort',
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        if (!result) check()
      }
    },
  }

  return (
    <div className="anim-rise">
      <Label>{spec.label}</Label>
      {prompt}
      <div className="mt-8">
        {multiline ? (
          <textarea
            ref={input as React.RefObject<HTMLTextAreaElement>}
            rows={3}
            {...common}
            className={inputCls(result)}
          />
        ) : (
          <input ref={input as React.RefObject<HTMLInputElement>} {...common} className={cx(inputCls(result), 'h-14')} />
        )}
        {!result && ACCENTS[spec.lang].length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Sonderzeichen">
            {ACCENTS[spec.lang].map((c) => (
              <button
                key={c}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insert(c)}
                className="h-9 min-w-9 rounded-[9px] border border-line bg-surface px-2 text-[15px] text-ink-2 transition hover:border-line-strong active:scale-95"
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>
      {!result ? (
        <Actions>
          <Button variant="ghost" onClick={() => setResult({ verdict: 'wrong', ok: false, expected: spec.accepted[0], message: `Die Lösung lautet: ${spec.accepted[0]}` })}>
            Weiß ich nicht
          </Button>
          <Button size="lg" onClick={check} disabled={!value.trim()} className="min-w-40">
            Prüfen
          </Button>
        </Actions>
      ) : (
        <Feedback
          evaluation={result}
          item={item}
          tts={tts}
          given={value}
          explanation={ex.type === 'grammar' ? ex.exercise.explanation : ex.type === 'free' ? ex.explanation : undefined}
          showItem={ex.type !== 'grammar'}
          onContinue={onDone}
        />
      )}
    </div>
  )
}

const inputCls = (r: Evaluation | null) =>
  cx(
    'w-full rounded-[14px] border bg-surface px-4 py-3 text-[18px] text-ink placeholder:text-faint transition focus:outline-none focus:ring-4',
    !r && 'border-line-strong focus:border-sage focus:ring-sage-soft',
    r && r.ok && 'border-leaf bg-leaf-soft/40 focus:ring-transparent',
    r && !r.ok && 'border-clay bg-clay-soft/40 focus:ring-transparent',
  )

// ───────────────────────── Sentence building ─────────────────────────

function OrderView({ ex, tts, onDone }: { ex: Extract<Exercise, { type: 'order' }>; tts: boolean; onDone: (r: StepResult) => void }) {
  const [placed, setPlaced] = useState<number[]>([])
  const [result, setResult] = useState<Evaluation | null>(null)
  const answer = placed.map((i) => ex.tokens[i]).join(' ')
  const check = () => {
    const accepted = [ex.source, ...(ex.source === ex.item.term ? (ex.item.termAlternatives ?? []) : [])]
    const key = (s: string) => stripAccents(normalize(sentenceTokens(s).join(' ')))
    const ok = accepted.some((a) => key(a) === key(answer))
    setResult({ verdict: ok ? 'correct' : 'wrong', ok, expected: ex.source, message: ok ? 'Richtig.' : `Richtig ist: ${ex.source}` })
  }
  useEnter(() => !result && placed.length === ex.tokens.length && check())
  return (
    <div className="anim-rise">
      <Label>Satzbau · Bringe die Wörter in die richtige Reihenfolge</Label>
      <h2 className="font-display text-[26px] font-medium leading-snug text-ink">{ex.translation}</h2>
      <div className={cx('mt-7 flex min-h-[72px] flex-wrap content-start gap-2 rounded-[14px] border-2 border-dashed p-3 transition', result ? (result.ok ? 'border-leaf bg-leaf-soft/40' : 'border-clay bg-clay-soft/40') : 'border-line-strong')}>
        {placed.length === 0 && <span className="self-center px-1 text-[14px] text-faint">Tippe die Wörter in der richtigen Reihenfolge an</span>}
        {placed.map((ti, pos) => (
          <button
            key={`${ti}-${pos}`}
            disabled={!!result}
            onClick={() => setPlaced(placed.filter((_, i) => i !== pos))}
            className="anim-pop h-10 rounded-[10px] border border-line bg-surface px-3.5 text-[16px] text-ink shadow-sm"
          >
            {ex.tokens[ti]}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {ex.tokens.map((t, i) => {
          const used = placed.includes(i)
          return (
            <button
              key={i}
              data-token={used ? undefined : ''}
              disabled={used || !!result}
              onClick={() => setPlaced([...placed, i])}
              className={cx('h-10 rounded-[10px] border px-3.5 text-[16px] transition', used ? 'border-transparent bg-surface-2 text-transparent' : 'border-line bg-surface text-ink shadow-sm hover:border-line-strong active:scale-95')}
            >
              {t}
            </button>
          )
        })}
      </div>
      {!result ? (
        <Actions>
          <Button variant="ghost" onClick={() => setPlaced([])} disabled={!placed.length}>
            Zurücksetzen
          </Button>
          <Button size="lg" onClick={check} disabled={placed.length !== ex.tokens.length} className="min-w-40">
            Prüfen
          </Button>
        </Actions>
      ) : (
        <Feedback evaluation={result} item={ex.item} tts={tts} given={answer} onContinue={onDone} speakText={ex.source} />
      )}
    </div>
  )
}

// ───────────────────────── Feedback ─────────────────────────

function Feedback({
  evaluation,
  item,
  tts,
  given,
  explanation,
  showItem,
  onContinue,
  speakText,
}: {
  evaluation: Evaluation
  item: LearnItem | null
  tts: boolean
  given: string
  explanation?: string
  showItem?: boolean
  onContinue: (r: StepResult) => void
  speakText?: string
}) {
  const [override, setOverride] = useState(false)
  const ok = evaluation.ok || override
  const base = override ? 2 : suggestedRating(evaluation)
  const done = (rating: Rating) => onContinue({ rating, correct: ok, given, expected: evaluation.expected })
  useEnter(() => done(base as Rating))
  const tone = ok ? (evaluation.verdict === 'correct' || override ? 'ok' : 'almost') : 'wrong'
  return (
    <div className={cx('anim-rise mt-8 rounded-[18px] border p-5', tone === 'ok' && 'border-leaf/40 bg-leaf-soft/50', tone === 'almost' && 'border-sand/40 bg-sand-soft/60', tone === 'wrong' && 'border-clay/30 bg-clay-soft/50')}>
      <div className="flex items-start gap-3">
        <span className={cx('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full', tone === 'wrong' ? 'bg-clay text-surface' : tone === 'almost' ? 'bg-sand text-surface' : 'bg-leaf text-surface')}>
          {tone === 'wrong' ? <IconClose size={15} strokeWidth={2.2} /> : <IconCheck size={15} strokeWidth={2.2} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-medium text-ink">
            {override ? 'Als richtig gewertet.' : tone === 'ok' ? 'Richtig!' : tone === 'almost' ? 'Fast richtig' : 'Noch nicht ganz'}
          </div>
          {!(tone === 'ok' && evaluation.message === 'Richtig.') && <p className="mt-0.5 text-[14.5px] leading-relaxed text-ink-2">{evaluation.message}</p>}
          {evaluation.diff && !evaluation.ok && evaluation.diff.length > 1 && (
            <p className="mt-2 text-[15px] leading-relaxed">
              {evaluation.diff.map((t, i) => (
                <span
                  key={i}
                  className={cx(
                    'mr-1 inline-block rounded px-0.5',
                    t.status === 'missing' && 'bg-sage-soft font-medium text-primary',
                    t.status === 'extra' && 'text-clay line-through',
                    t.status === 'accent' && 'bg-sand-soft text-ink',
                  )}
                >
                  {t.text}
                </span>
              ))}
            </p>
          )}
          {explanation && <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{explanation}</p>}
        </div>
        {tts && item && <SpeakButton text={speakText ?? displayTerm(item)} lang={item.lang} size="sm" />}
      </div>
      {showItem && item && (
        <div className="mt-4 border-t border-line/70 pt-4 text-[14px]">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-[18px] text-ink">{displayTerm(item)}</span>
            <span className="text-muted">— {item.translation.replace(/;/g, ',')}</span>
          </div>
          {item.grammarNote && <p className="mt-1.5 text-[13px] text-muted">{item.grammarNote}</p>}
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        {!ok && (
          <Button variant="ghost" size="sm" onClick={() => setOverride(true)}>
            Ich lag richtig
          </Button>
        )}
        {ok && (
          <>
            <Button variant="ghost" size="sm" onClick={() => done(2)}>
              War schwierig
            </Button>
            <Button variant="ghost" size="sm" onClick={() => done(4)}>
              Sehr sicher
            </Button>
          </>
        )}
        <Button onClick={() => done(base as Rating)} className="min-w-32">
          Weiter <IconArrowRight size={17} />
        </Button>
      </div>
    </div>
  )
}

// ───────────────────────── helpers ─────────────────────────

function Actions({ children }: { children: ReactNode }) {
  return <div className="mt-10 flex flex-wrap items-center justify-end gap-3">{children}</div>
}

/** Enter key handler (ignored inside inputs, which handle Enter themselves) */
function useEnter(fn: () => void) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat) return
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON')) return
      e.preventDefault()
      ref.current()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
}

const NAMES: Record<LangCode, string> = { it: 'Italienisch', fr: 'Französisch', en: 'Englisch', es: 'Spanisch', de: 'Deutsch', pt: 'Portugiesisch' }
const langName = (l: LangCode) => NAMES[l]
