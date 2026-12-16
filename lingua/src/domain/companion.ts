// "Lume" – the companion. It speaks rarely, never scolds and only states facts it can see.

import { diffDays } from '../lib/dates'
import type { Snapshot } from './course'
import type { CourseState } from './types'

export type Mood = 'calm' | 'happy' | 'proud' | 'sleepy' | 'encouraging'

export interface CompanionNote {
  mood: Mood
  text: string
}

const pick = (arr: string[], seed: number) => arr[seed % arr.length]

export function companionNote(course: CourseState, snap: Snapshot, name: string, now = new Date()): CompanionNote {
  const seed = Number(snap.today.replace(/-/g, '')) // stable per day: no flickering messages
  const hour = now.getHours()
  const lastActive = Object.keys(course.days)
    .filter((k) => (course.days[k].reviews ?? 0) + (course.days[k].newLearned ?? 0) + (course.days[k].practice ?? 0) > 0)
    .sort()
    .pop()
  const gap = lastActive ? diffDays(snap.today, lastActive) : null
  const work = snap.dueToday + Math.min(snap.remainingNew, snap.newAvailable)
  const n = name ? `, ${name}` : ''

  if (!lastActive) {
    return { mood: 'encouraging', text: `Schön, dass du da bist${n}. Deine ersten Wörter warten – fangen wir ruhig an.` }
  }
  if (gap !== null && gap >= 3) {
    return {
      mood: 'sleepy',
      text: pick(
        [
          `Willkommen zurück${n}. Kein Grund zur Eile – eine kurze Wiederholung bringt dich wieder in den Fluss.`,
          `Schön, dich wiederzusehen. Was du gelernt hast, ist nicht verloren – wir frischen es gemeinsam auf.`,
        ],
        seed,
      ),
    }
  }
  if (snap.activeToday && work === 0) {
    if (snap.streak >= 7 && snap.streak % 7 === 0)
      return { mood: 'proud', text: `Großartig! Du hast an ${snap.streak} Tagen in Folge gelernt.` }
    return {
      mood: 'proud',
      text: pick(
        [
          'Tagesziel erreicht. Alles Weitere ist Bonus – oder einfach ein freier Abend.',
          'Für heute ist alles erledigt. Morgen bauen wir darauf auf.',
          `Das war eine runde Sache${n}. Dein Gedächtnis arbeitet jetzt im Hintergrund weiter.`,
        ],
        seed,
      ),
    }
  }
  if (snap.activeToday && snap.remainingNew > 0 && snap.remainingNew <= 3 && snap.newAvailable > 0) {
    return {
      mood: 'happy',
      text: `Nur noch ${snap.remainingNew === 1 ? 'ein Wort' : `${snap.remainingNew} Wörter`} bis zu deinem Tagesziel.`,
    }
  }
  if (snap.activeToday) {
    return { mood: 'happy', text: pick(['Du bist heute schon richtig weit gekommen!', 'Guter Fortschritt heute. Weiter so, ganz in deinem Tempo.'], seed) }
  }
  if (snap.overdue > 0) {
    return {
      mood: 'encouraging',
      text: `${snap.overdue} ${snap.overdue === 1 ? 'Eintrag wartet' : 'Einträge warten'} schon etwas länger auf dich. Die zuerst – dann sitzt es wieder.`,
    }
  }
  if (snap.streak >= 2) {
    return { mood: 'calm', text: `Tag ${snap.streak + 1} deiner Serie wartet. Ein kleiner Schritt genügt.` }
  }
  if (hour < 11) return { mood: 'calm', text: 'Ein guter Morgen für ein paar neue Wörter.' }
  if (hour >= 21) return { mood: 'calm', text: 'Ein paar Minuten vor dem Schlafen festigen das Gelernte besonders gut.' }
  return { mood: 'calm', text: pick(['Ein kleiner Schritt heute bringt dich deinem Ziel näher.', 'Bereit für deine heutige Einheit?'], seed) }
}

export function sessionEndNote(correctRate: number, newCount: number, streak: number, goalReached: boolean): CompanionNote {
  if (goalReached && streak > 1 && streak % 7 === 0)
    return { mood: 'proud', text: `Großartig! Du hast deine Lerneinheit ${streak} Tage in Folge abgeschlossen.` }
  if (goalReached) return { mood: 'proud', text: 'Tagesziel erreicht. Genau so entsteht Sprachbeherrschung – Tag für Tag.' }
  if (correctRate >= 0.9) return { mood: 'happy', text: 'Das saß richtig gut. Dein Wortschatz wird stabil.' }
  if (correctRate < 0.6) return { mood: 'encouraging', text: 'Schwierige Runde – genau diese Wörter kommen bald wieder. So lernt das Gedächtnis.' }
  if (newCount > 0) return { mood: 'happy', text: `${newCount} neue ${newCount === 1 ? 'Eintrag' : 'Einträge'} heute. Schritt für Schritt.` }
  return { mood: 'calm', text: 'Wiederholt und gefestigt. Gut gemacht.' }
}
