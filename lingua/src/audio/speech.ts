// Text-to-speech via the browser's Web Speech API (offline on iOS/macOS/Android with
// installed system voices). Behind this small interface a cloud TTS can be added later.

import { useEffect, useState } from 'react'
import { LANGUAGES } from '../content'
import type { LangCode } from '../domain/types'

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null

function voicesFor(lang: LangCode): SpeechSynthesisVoice[] {
  if (!synth) return []
  const tag = LANGUAGES[lang].speech.toLowerCase()
  const base = tag.slice(0, 2)
  const all = synth.getVoices()
  const exact = all.filter((v) => v.lang.toLowerCase().replace('_', '-') === tag)
  const loose = all.filter((v) => v.lang.toLowerCase().startsWith(base))
  // prefer local, higher-quality voices ("Enhanced", "Premium", "Natural")
  const rank = (v: SpeechSynthesisVoice) => (/(premium|enhanced|natural|neural)/i.test(v.name) ? 0 : 1) + (v.localService ? 0 : 0.5)
  return [...new Set([...exact, ...loose])].sort((a, b) => rank(a) - rank(b))
}

export function speak(text: string, lang: LangCode, rate = 0.9): boolean {
  if (!synth) return false
  const voice = voicesFor(lang)[0]
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text.replace(/[–—]/g, ','))
  u.lang = LANGUAGES[lang].speech
  if (voice) u.voice = voice
  u.rate = rate
  synth.speak(u)
  return true
}

export function stopSpeaking() {
  synth?.cancel()
}

/** availability of a voice for the language; `ready` once the voice list was loaded (or timed out) */
export function useSpeech(lang: LangCode): { available: boolean; ready: boolean } {
  const [state, setState] = useState(() => {
    const n = voicesFor(lang).length
    return { available: n > 0, ready: !synth || n > 0 }
  })
  useEffect(() => {
    if (!synth) return
    const update = (final = false) => {
      const n = voicesFor(lang).length
      setState((s) => ({ available: n > 0, ready: s.ready || final || n > 0 }))
    }
    const onChange = () => update(true)
    update()
    synth.addEventListener?.('voiceschanged', onChange)
    const t = setTimeout(() => update(true), 900)
    return () => {
      synth.removeEventListener?.('voiceschanged', onChange)
      clearTimeout(t)
    }
  }, [lang])
  return state
}

export function useSpeechAvailable(lang: LangCode): boolean {
  return useSpeech(lang).available
}

export const speechSupported = !!synth
