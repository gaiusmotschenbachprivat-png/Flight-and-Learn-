// Background helpers: landing notification + chime. The flight clock itself is wall-clock based
// (see FlightSimulationEngine), so time keeps passing while the app is in the background.
import type { FlightSimulationEngine } from '../sim/FlightSimulationEngine'
import { formatDuration } from './time'

/** Ask for notification permission – call from a user gesture (e.g. redeeming the ticket). */
export function requestNotifications() {
  try {
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
  } catch {
    /* not supported */
  }
}

function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const notes = [659.25, 830.61, 987.77] // E5, G#5, B5 – a friendly "ding-dong-ding"
    notes.forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = f
      const t = ctx.currentTime + i * 0.28
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.22, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.1)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 1.2)
    })
    window.setTimeout(() => void ctx.close(), 2500)
  } catch {
    /* audio blocked */
  }
}

export async function notifyLanding(engine: FlightSimulationEngine) {
  chime()
  const d = engine.plan.destination
  const title = `Gelandet in ${d.city || d.iata} ✈`
  const body = `Du hast ${formatDuration(engine.sessionDuration)} konzentriert gelernt. Zeit für eine Pause!`
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
    if (reg) await reg.showNotification(title, { body, icon: 'icons/icon-192.png', tag: 'landing' })
    else new Notification(title, { body, icon: 'icons/icon-192.png', tag: 'landing' })
  } catch {
    /* notifications unavailable */
  }
}
