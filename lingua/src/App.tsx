import { Component, useEffect, type ReactNode } from 'react'
import { useStore } from './db/store'
import { useReminders } from './lib/reminders'
import { safeLocal } from './lib/idb'
import { useLearning } from './ui/hooks'
import { Button, Spinner, Toaster } from './ui/kit'
import { navigate, useRoute } from './ui/router'
import { Shell } from './ui/Shell'
import { Onboarding } from './pages/Onboarding'
import { Home } from './pages/Home'
import { Learn } from './pages/Learn'
import { Review } from './pages/Review'
import { Vocabulary } from './pages/Vocabulary'
import { Progress } from './pages/Progress'
import { Settings } from './pages/Settings'
import { Session } from './pages/Session'
import { DesignSystem } from './pages/DesignSystem'
import { DialogueList, DialoguePage, GrammarList, GrammarTopicPage, QuestionsPage, WritingList, WritingPage } from './pages/Practice'
import type { SessionMode } from './domain/session'

const MODES: SessionMode[] = ['daily', 'new', 'review', 'ahead', 'phrase', 'idiom', 'sentence', 'listening', 'writing', 'order', 'mistakes', 'problem', 'list', 'grammar']

function useTheme() {
  const theme = useStore((s) => s.prefs.theme)
  useEffect(() => {
    safeLocal.set('lingua-theme', theme)
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#0E1512' : '#F5F2EA'))
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

export function App() {
  const hydrated = useStore((s) => s.hydrated)
  const onboarded = useStore((s) => s.onboarded)
  useTheme()
  useReminders()

  if (!hydrated)
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner />
      </div>
    )
  return (
    <ErrorBoundary>
      {onboarded ? <Routes /> : <Onboarding />}
      <Toaster />
    </ErrorBoundary>
  )
}

function Routes() {
  const route = useRoute()
  const [a, b, c] = route.path
  const { snap } = useLearning()

  if (a === 'session') {
    const mode = (MODES.includes(b as SessionMode) ? b : 'daily') as SessionMode
    return <Session key={`${b}-${route.query.toString()}`} mode={mode} listId={route.query.get('list') ?? undefined} topicId={route.query.get('topic') ?? undefined} />
  }
  if (a === 'setup') return <Onboarding editing />

  let page: ReactNode
  switch (a) {
    case undefined:
    case 'home':
      page = <Home />
      break
    case 'learn':
      if (b === 'grammar') page = c ? <GrammarTopicPage id={c} /> : <GrammarList />
      else if (b === 'dialogues') page = <DialogueList />
      else if (b === 'dialogue' && c) page = <DialoguePage id={c} />
      else if (b === 'questions') page = <QuestionsPage />
      else if (b === 'writing') page = c ? <WritingPage id={c} /> : <WritingList />
      else page = <Learn />
      break
    case 'review':
      page = <Review />
      break
    case 'words':
      page = <Vocabulary key={route.query.toString()} />
      break
    case 'progress':
      page = <Progress />
      break
    case 'settings':
      page = <Settings />
      break
    case 'design':
      page = <DesignSystem />
      break
    default:
      page = <NotFound />
  }
  return (
    <Shell badge={{ review: snap.dueToday }}>
      <div key={route.path.join('/')} className="anim-fade">
        {page}
      </div>
    </Shell>
  )
}

function NotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="font-display text-[28px]">Seite nicht gefunden</h1>
      <Button className="mt-6" onClick={() => navigate('home')}>
        Zur Übersicht
      </Button>
    </div>
  )
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error(error)
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="grid min-h-dvh place-items-center bg-bg px-6">
        <div className="max-w-md text-center">
          <h1 className="font-display text-[26px] text-ink">Da ist etwas schiefgelaufen.</h1>
          <p className="mt-2 text-[15px] text-muted">Deine Lerndaten sind gespeichert und nicht betroffen. Lade die Ansicht neu, um weiterzumachen.</p>
          <pre className="mt-4 max-h-32 overflow-auto rounded-md bg-surface-2 p-3 text-left text-[12px] text-muted">{this.state.error.message}</pre>
          <div className="mt-6 flex justify-center gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                this.setState({ error: null })
                navigate('home')
              }}
            >
              Zur Übersicht
            </Button>
            <Button onClick={() => location.reload()}>Neu laden</Button>
          </div>
        </div>
      </div>
    )
  }
}
