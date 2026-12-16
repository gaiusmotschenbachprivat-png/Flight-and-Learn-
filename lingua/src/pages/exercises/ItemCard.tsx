// Shared presentation of a learn item: term with article, pronunciation, audio, details.

import { useState } from 'react'
import { KIND_LABEL, POS_LABEL, SITUATION_LABEL } from '../../content'
import { speak } from '../../audio/speech'
import { displayTerm } from '../../domain/course'
import type { LangCode, LearnItem } from '../../domain/types'
import { useStore } from '../../db/store'
import { IconChevronDown, IconSpeaker } from '../../ui/icons'
import { Badge, cx } from '../../ui/kit'

export function SpeakButton({ text, lang, size = 'md', label = 'Anhören', slow }: { text: string; lang: LangCode; size?: 'sm' | 'md' | 'lg'; label?: string; slow?: boolean }) {
  const rate = useStore((s) => s.prefs.speechRate)
  const dims = { sm: 'h-8 w-8', md: 'h-10 w-10', lg: 'h-16 w-16' }[size]
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation()
        speak(text, lang, slow ? rate * 0.7 : rate)
      }}
      className={cx('inline-grid shrink-0 place-items-center rounded-full bg-sage-soft text-primary transition hover:brightness-[0.97] active:scale-95', dims)}
    >
      <IconSpeaker size={size === 'lg' ? 28 : size === 'sm' ? 16 : 20} />
    </button>
  )
}

export function genderLabel(i: LearnItem): string | null {
  if (i.pos !== 'noun' || !i.gender) return null
  return i.gender === 'f' ? 'feminin' : i.gender === 'm' ? 'maskulin' : 'm/f'
}

export function ItemHeader({ item, tts, big }: { item: LearnItem; tts: boolean; big?: boolean }) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Badge tone="green">{item.kind === 'word' ? (item.pos ? POS_LABEL[item.pos] : 'Vokabel') : KIND_LABEL[item.kind]}</Badge>
        {genderLabel(item) && <Badge>{genderLabel(item)}</Badge>}
        {item.irregular && <Badge tone="sand">unregelmäßig</Badge>}
        <Badge>{item.level}</Badge>
        {item.situation && <Badge>{SITUATION_LABEL[item.situation]}</Badge>}
      </div>
      <div className="flex items-center gap-4">
        <h2 className={cx('min-w-0 font-display font-medium leading-[1.12] tracking-[-0.015em] text-ink', big ? (item.kind === 'word' ? 'text-[40px] sm:text-[46px]' : 'text-[28px] sm:text-[32px]') : 'text-[26px]')}>
          {displayTerm(item)}
        </h2>
        {tts && <SpeakButton text={displayTerm(item)} lang={item.lang} />}
      </div>
      {item.pronunciation && <div className="mt-1.5 text-[14.5px] tracking-wide text-muted">[{item.pronunciation}]</div>}
    </div>
  )
}

export function ItemDetails({ item, tts, showTranslation = true }: { item: LearnItem; tts: boolean; showTranslation?: boolean }) {
  const [forms, setForms] = useState(false)
  return (
    <div className="space-y-4">
      {showTranslation && <div className="font-display text-[22px] leading-snug text-ink-2">{item.translation.replace(/;/g, ' ·')}</div>}
      {item.plural && (
        <div className="text-[14px] text-muted">
          Plural: <span className="text-ink">{item.plural}</span>
        </div>
      )}
      {item.forms && item.forms.length > 0 && (
        <div>
          <button onClick={() => setForms(!forms)} className="inline-flex items-center gap-1 text-[14px] font-medium text-ink-2 hover:text-ink" aria-expanded={forms}>
            {item.pos === 'verb' ? 'Präsens' : 'Formen'}
            <IconChevronDown size={16} className={cx('transition', forms && 'rotate-180')} />
          </button>
          {forms && (
            <div className="anim-fade mt-2 grid grid-cols-2 gap-x-6 gap-y-1 rounded-md bg-surface-2/70 px-4 py-3 text-[14px] sm:grid-cols-3">
              {item.forms.map((f) => (
                <div key={f.label} className="flex gap-2">
                  <span className="w-14 shrink-0 text-muted">{f.label}</span>
                  <span className="text-ink">{f.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {item.example && (
        <div className="rounded-md border-l-2 border-sage bg-surface-2/50 py-2.5 pl-4 pr-3">
          <div className="flex items-start gap-2">
            <p className="flex-1 font-display text-[17px] italic leading-snug text-ink">{item.example}</p>
            {tts && <SpeakButton text={item.example} lang={item.lang} size="sm" label="Beispiel anhören" />}
          </div>
          {item.exampleTranslation && <p className="mt-1 text-[14px] text-muted">{item.exampleTranslation}</p>}
        </div>
      )}
      {item.explanation && <p className="text-[14px] leading-relaxed text-ink-2">{item.explanation}</p>}
      {item.context && (
        <p className="text-[13.5px] text-muted">
          <span className="font-medium text-ink-2">Situation:</span> {item.context}
        </p>
      )}
      {item.grammarNote && (
        <p className="rounded-md bg-sand-soft/70 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ink-2">
          <span className="font-medium">Hinweis: </span>
          {item.grammarNote}
        </p>
      )}
    </div>
  )
}
