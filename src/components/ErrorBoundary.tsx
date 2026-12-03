import { Component, type ReactNode } from 'react'

interface State {
  error: Error | null
}

/** Top-level error boundary with a recovery path (clears a corrupted journey state). */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('World Flight Experience – unerwarteter Fehler', error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="grid h-full place-items-center bg-ink-950 p-6 text-fg">
        <div className="panel max-w-lg p-7">
          <div className="eyebrow">Systemmeldung</div>
          <h1 className="mt-2 text-xl font-semibold">Es ist ein unerwarteter Fehler aufgetreten</h1>
          <p className="mt-3 text-sm text-fg-muted">{this.state.error.message}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="h-10 rounded-xl bg-accent-strong px-4 text-sm font-medium" onClick={() => location.reload()}>
              Neu laden
            </button>
            <button
              className="h-10 rounded-xl border border-line px-4 text-sm text-fg-muted hover:text-fg"
              onClick={() => {
                localStorage.removeItem('wfe-journey-v1')
                location.reload()
              }}
            >
              Aktuelle Reise zurücksetzen (Logbuch bleibt erhalten)
            </button>
          </div>
        </div>
      </div>
    )
  }
}
