import { useEffect, useMemo, useState } from 'react'
import { snapshot, stageStatus } from '../domain/course'
import { useCourse, useStore } from '../db/store'
import { useSpeechAvailable } from '../audio/speech'

/** re-render once a minute so "today", due counts and greetings stay current */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    const vis = () => document.visibilityState === 'visible' && setNow(new Date())
    document.addEventListener('visibilitychange', vis)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [intervalMs])
  return now
}

export function useLearning() {
  const course = useCourse()
  const profile = useStore((s) => s.profile)
  const now = useNow()
  const snap = useMemo(() => snapshot(course, profile, now), [course, profile, now])
  const stages = useMemo(() => stageStatus(course, snap), [course, snap])
  const tts = useSpeechAvailable(course.lang)
  return { course, profile, snap, stages, tts, now }
}
