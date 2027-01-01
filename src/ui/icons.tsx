import type { RouteId } from './router'

const P = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }

export function NavIcon({ id }: { id: RouteId | 'ziele' | 'fi' | 'more' | 'lock' | 'plus' }) {
  switch (id) {
    case 'dashboard':
      return (<svg {...P}><path d="M4 13h6V4H4zM14 20h6v-9h-6zM14 4h6v4h-6zM4 20h6v-3H4z" /></svg>)
    case 'konten':
      return (<svg {...P}><path d="M3 10l9-6 9 6M5 10v8M19 10v8M9.5 10v8M14.5 10v8M3 20h18" /></svg>)
    case 'cashflow':
      return (<svg {...P}><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" /></svg>)
    case 'investments':
      return (<svg {...P}><path d="M3 17l6-6 4 4 8-8M15 7h6v6" /></svg>)
    case 'prognose':
      return (<svg {...P}><path d="M3 20h18M5 16c4-1 6-4 8-7s4-4 6-4" /><path d="M5 16v4M9 13v7M13 9v11M17 6v14" opacity=".45" /></svg>)
    case 'ziele':
      return (<svg {...P}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r=".6" fill="currentColor" /></svg>)
    case 'fi':
      return (<svg {...P}><path d="M12 3v3M12 18v3M4.6 6.6l2.1 2.1M17.3 15.3l2.1 2.1M3 12h3M18 12h3M4.6 17.4l2.1-2.1M17.3 8.7l2.1-2.1" /><circle cx="12" cy="12" r="3.5" /></svg>)
    case 'review':
      return (<svg {...P}><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4M16 3v4M4 10h16M8.5 14.5l2 2 4-4" /></svg>)
    case 'einstellungen':
      return (<svg {...P}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>)
    case 'more':
      return (<svg {...P}><circle cx="5" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="19" cy="12" r="1.2" fill="currentColor" /></svg>)
    case 'lock':
      return (<svg {...P}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>)
    case 'plus':
      return (<svg {...P}><path d="M12 5v14M5 12h14" /></svg>)
  }
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="15" fill="#121826" />
      <rect x="0.5" y="0.5" width="63" height="63" rx="14.5" fill="none" stroke="#2a3345" />
      <path d="M15 21l7.5 23L32 26l9.5 18L49 21" fill="none" stroke="#c9ab6e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
