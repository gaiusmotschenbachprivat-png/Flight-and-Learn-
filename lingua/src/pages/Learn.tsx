import { useState, type ComponentType } from 'react'
import { getPack, hasCourse, LANGUAGES } from '../content'
import { isLearned, type StageStatus } from '../domain/course'
import { nextNewItems } from '../domain/session'
import { useStore } from '../db/store'
import { useLearning } from '../ui/hooks'
import {
  IconBlocks,
  IconChat,
  IconCheck,
  IconEar,
  IconFlag,
  IconGrammar,
  IconLearn,
  IconLock,
  IconPen,
  IconQuote,
  IconRepeat,
  IconSpark,
  IconUndo,
} from '../ui/icons'
import { Badge, Button, Card, Confirm, Notice, PageHeader, ProgressBar, SectionTitle, cx } from '../ui/kit'
import { navigate } from '../ui/router'

interface Cat {
  id: string
  title: string
  text: string
  icon: ComponentType<{ size?: number; className?: string }>
  to: string
  stage: number
  count?: string
  disabled?: string
}

export function Learn() {
  const { course, snap, stages, tts } = useLearning()
  const unlock = useStore((s) => s.unlockStage)
  const [ask, setAsk] = useState<Cat | null>(null)
  const pack = getPack(course.lang)
  const openMistakes = new Set(course.mistakes.filter((m) => !m.resolved).map((m) => m.itemId)).size
  const newWords = nextNewItems(course, 'word', 9999).length
  const grammarDone = pack.grammar.reduce((a, g) => a + g.exercises.filter((e) => isLearned(course.progress[e.id])).length, 0)
  const grammarTotal = pack.grammar.reduce((a, g) => a + g.exercises.length, 0)
  const k = snap.byKind

  const cats: Cat[] = [
    { id: 'new', title: 'Neue Vokabeln', text: 'Wörter mit Aussprache, Beispiel und Grammatik kennenlernen.', icon: IconSpark, to: 'session/new', stage: 1, count: `${newWords} offen` },
    { id: 'review', title: 'Wiederholungen', text: 'Fällige Einträge festigen, bevor sie verblassen.', icon: IconRepeat, to: 'session/review', stage: 1, count: `${snap.dueToday} fällig` },
    { id: 'phrase', title: 'Wortgruppen', text: 'Feste Verbindungen aus Wörtern, die du schon kennst.', icon: IconBlocks, to: 'session/phrase', stage: 2, count: `${k.phrase.learned} / ${k.phrase.total}` },
    { id: 'idiom', title: 'Redewendungen', text: 'Typische Formulierungen und ihre Bedeutung im Alltag.', icon: IconQuote, to: 'session/idiom', stage: 3, count: `${k.idiom.learned} / ${k.idiom.total}` },
    { id: 'sentence', title: 'Sätze', text: 'Ganze Sätze für Restaurant, Reisen, Beruf, Telefon …', icon: IconLearn, to: 'session/sentence', stage: 3, count: `${k.sentence.learned} / ${k.sentence.total}` },
    { id: 'grammar', title: 'Grammatik', text: 'Regeln kurz erklärt, dann gezielt angewendet.', icon: IconGrammar, to: 'learn/grammar', stage: 1, count: `${grammarDone} / ${grammarTotal}` },
    {
      id: 'listening',
      title: 'Hörverständnis',
      text: 'Hören, verstehen und richtig schreiben.',
      icon: IconEar,
      to: 'session/listening',
      stage: 1,
      disabled: tts ? undefined : 'Keine Sprachausgabe für diese Sprache auf diesem Gerät',
    },
    { id: 'writing', title: 'Schreibtraining', text: 'Übersetzen, Lücken füllen und freie Texte verfassen.', icon: IconPen, to: 'learn/writing', stage: 1 },
    { id: 'order', title: 'Satzbau', text: 'Wörter in die richtige Reihenfolge bringen.', icon: IconBlocks, to: 'session/order', stage: 2 },
    { id: 'dialogue', title: 'Dialogtraining', text: 'Gespräche vervollständigen und auf Fragen antworten.', icon: IconChat, to: 'learn/dialogues', stage: 4, count: `${pack.dialogues.length} Dialoge` },
  ]

  const open = (c: Cat) => {
    if (c.disabled) return
    if (!stages[c.stage - 1].unlocked) return setAsk(c)
    navigate(c.to)
  }

  return (
    <div>
      <PageHeader
        overline={LANGUAGES[course.lang].name}
        title="Lernen"
        sub="Die Tageseinheit kombiniert alles automatisch. Hier entscheidest du selbst, was du gezielt trainieren möchtest."
      />

      {!hasCourse(course.lang) && (
        <div className="mb-6">
          <Notice>
            Für {LANGUAGES[course.lang].name} gibt es noch keine Kursinhalte. Lege im Wortschatz eigene Vokabeln an – sie werden mit demselben
            Wiederholungssystem gelernt.
          </Notice>
        </div>
      )}

      <section className="mb-10">
        <SectionTitle title="Dein Weg" sub="Jede Stufe öffnet sich durch deinen tatsächlichen Lernstand – nicht nur durch die Anzahl der Wörter." />
        <div className="grid gap-3 md:grid-cols-4">
          {stages.map((s) => (
            <StageCard key={s.stage} s={s} />
          ))}
        </div>
      </section>

      {(openMistakes > 0 || snap.problematic > 0) && (
        <section className="mb-10 grid gap-3 sm:grid-cols-2">
          {openMistakes > 0 && (
            <Card as="button" onClick={() => navigate('session/mistakes')} className="flex items-center gap-4 p-5">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-clay-soft text-clay">
                <IconUndo size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">Fehler wiederholen</span>
                <span className="block text-[13.5px] text-muted">{openMistakes} Einträge mit offenen Fehlern</span>
              </span>
            </Card>
          )}
          {snap.problematic > 0 && (
            <Card as="button" onClick={() => navigate('session/problem')} className="flex items-center gap-4 p-5">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-sand-soft text-sand">
                <IconFlag size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">Problemwörter</span>
                <span className="block text-[13.5px] text-muted">{snap.problematic} markiert oder oft vergessen</span>
              </span>
            </Card>
          )}
        </section>
      )}

      <section>
        <SectionTitle title="Trainingsbereiche" />
        <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cats.map((c) => {
            const locked = !stages[c.stage - 1].unlocked
            const Icon = c.icon
            return (
              <Card key={c.id} as="button" onClick={() => open(c)} className={cx('flex min-h-[148px] flex-col p-5', c.disabled && 'cursor-not-allowed opacity-55')}>
                <div className="flex items-start justify-between">
                  <span className={cx('grid h-11 w-11 place-items-center rounded-[12px]', locked ? 'bg-surface-2 text-faint' : 'bg-sage-soft text-primary')}>
                    <Icon size={21} />
                  </span>
                  {locked ? (
                    <Badge>
                      <IconLock size={12} /> ab Stufe {c.stage}
                    </Badge>
                  ) : (
                    c.count && <span className="tabular text-[12.5px] text-muted">{c.count}</span>
                  )}
                </div>
                <div className="mt-4 font-medium text-ink">{c.title}</div>
                <div className="mt-1 text-[13.5px] leading-snug text-muted">{c.disabled ?? c.text}</div>
              </Card>
            )
          })}
        </div>
      </section>

      <Confirm
        open={!!ask}
        onClose={() => setAsk(null)}
        title={ask ? `${ask.title} – Stufe ${ask.stage}` : ''}
        text={
          ask && (
            <>
              <p>
                Dieser Bereich wird empfohlen, sobald die Voraussetzungen für Stufe {ask.stage} erfüllt sind. So arbeitest du vor allem mit Wörtern, die
                du schon kennst.
              </p>
              <ul className="mt-4 space-y-1.5">
                {stages[ask.stage - 1].requirements.map((r) => (
                  <li key={r.label} className="flex justify-between gap-4 text-[14px]">
                    <span className="text-muted">{r.label}</span>
                    <span className="tabular text-ink">
                      {r.current}
                      {r.percent ? ' %' : ''} / {r.target}
                      {r.percent ? ' %' : ''}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-4">Du kannst die Stufe trotzdem öffnen – sie fließt dann auch in deine Tageseinheiten ein.</p>
            </>
          )
        }
        confirm="Trotzdem öffnen"
        onConfirm={() => {
          if (!ask) return
          for (let s = 2; s <= ask.stage; s++) unlock(s)
          navigate(ask.to)
        }}
      />
    </div>
  )
}

function StageCard({ s }: { s: StageStatus }) {
  return (
    <div className={cx('rounded-lg border p-5 transition', s.unlocked ? 'border-line bg-surface shadow-sm' : 'border-dashed border-line-strong bg-transparent')}>
      <div className="flex items-center justify-between">
        <span className={cx('grid h-8 w-8 place-items-center rounded-full font-display text-[14px]', s.unlocked ? 'bg-primary text-on-primary' : 'bg-surface-2 text-muted')}>
          {s.unlocked ? <IconCheck size={15} strokeWidth={2.2} /> : s.stage}
        </span>
        {s.manual && <Badge tone="sand">manuell geöffnet</Badge>}
      </div>
      <div className="mt-3 font-medium text-ink">{s.title}</div>
      <div className="mt-1 text-[13px] leading-snug text-muted">{s.subtitle}</div>
      {!s.unlocked && (
        <>
          <ProgressBar value={s.progress} tone="sand" className="mt-4" label={`Fortschritt Stufe ${s.stage}`} />
          <ul className="mt-3 space-y-1">
            {s.requirements.map((r) => (
              <li key={r.label} className="flex justify-between gap-2 text-[12px]">
                <span className={r.current >= r.target ? 'text-leaf' : 'text-muted'}>{r.label.replace(/ \(.*\)/, '')}</span>
                <span className="tabular shrink-0 text-ink-2">
                  {Math.min(r.current, 999)}
                  {r.percent ? '%' : ''}/{r.target}
                  {r.percent ? '%' : ''}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

export function StartButton({ to, label }: { to: string; label: string }) {
  return (
    <Button onClick={() => navigate(to)} size="lg">
      {label}
    </Button>
  )
}
