import { safeLocal } from './idb'
// Daily reminders.
// 1) In-app notifications via the Notifications API – fire while LINGUA is open or running in
//    the background. Real push while closed would require a push server (not part of this app).
// 2) A recurring calendar event (.ics) with alarm – works on every device, always.

import { useEffect } from 'react'
import { useStore } from '../db/store'
import { dayKey } from './dates'
import { snapshot } from '../domain/course'
import { emptyCourse } from '../db/schema'

export const notificationsSupported = typeof window !== 'undefined' && 'Notification' in window

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported) return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  try {
    return await Notification.requestPermission()
  } catch {
    return 'denied'
  }
}

async function show(title: string, body: string) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) return reg.showNotification(title, { body, icon: './icons/icon-192.png', badge: './icons/icon-192.png', tag: 'lingua-daily' })
    new Notification(title, { body, icon: './icons/icon-192.png', tag: 'lingua-daily' })
  } catch {
    /* ignore – the in-app banner still shows the open work */
  }
}

const SENT_KEY = 'lingua-reminder-sent'

export function reminderText(due: number, fresh: number): string {
  if (fresh > 0 && due > 0) return `Deine ${fresh} neuen Wörter und ${due} Wiederholungen warten auf dich.`
  if (fresh > 0) return `Deine heutigen ${fresh} Wörter warten auf dich.`
  if (due > 0) return 'Es ist Zeit für deine Wiederholungen.'
  return 'Ein kleiner Schritt heute bringt dich deinem Ziel näher.'
}

/** checks every 30 s whether the reminder time has passed today and nothing was learned yet */
export function useReminders() {
  useEffect(() => {
    const tick = () => {
      const s = useStore.getState()
      const p = s.profile
      if (!s.onboarded || !p.reminderEnabled || !notificationsSupported || Notification.permission !== 'granted') return
      const today = dayKey()
      if (safeLocal.get(SENT_KEY) === today) return
      const [h, m] = p.reminderTime.split(':').map(Number)
      const now = new Date()
      if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return
      const course = s.courses[p.targetLang] ?? emptyCourse(p.targetLang)
      const snap = snapshot(course, p, now)
      safeLocal.set(SENT_KEY, today)
      if (snap.activeToday && snap.dueToday === 0) return
      void show('LINGUA', reminderText(snap.dueToday, Math.min(snap.remainingNew, snap.newAvailable)))
    }
    tick()
    const t = setInterval(tick, 30_000)
    return () => clearInterval(t)
  }, [])
}

/** recurring daily calendar event with a notification at the reminder time */
export function reminderICS(time: string, weeklyDays: number, now = new Date()): string {
  const [h, m] = time.split(':').map(Number)
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m)
  const pad = (n: number) => String(n).padStart(2, '0')
  const local = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
  const end = new Date(start.getTime() + 15 * 60_000)
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const days = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].slice(0, weeklyDays >= 7 ? 7 : weeklyDays)
  const rule = weeklyDays >= 7 ? 'RRULE:FREQ=DAILY' : `RRULE:FREQ=WEEKLY;BYDAY=${days.join(',')}`
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LINGUA//Lernerinnerung//DE',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:lingua-daily-${stamp}@lingua.local`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${local(start)}`,
    `DTEND:${local(end)}`,
    rule,
    'SUMMARY:LINGUA – Lernzeit',
    'DESCRIPTION:Deine tägliche Lerneinheit wartet. Jeden Tag ein bisschen mehr beherrschen.',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:LINGUA – Lernzeit',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
