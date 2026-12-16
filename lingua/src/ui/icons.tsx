// A small, consistent line-icon set (24px grid, 1.6 stroke, round joins).
import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }

function base({ size = 22, ...p }: P, children: React.ReactNode) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
      {children}
    </svg>
  )
}

export const IconHome = (p: P) => base(p, <><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" /></>)
export const IconLearn = (p: P) => base(p, <><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z" /><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z" /></>)
export const IconRepeat = (p: P) => base(p, <><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5" /><path d="M20 4v4.5h-4.5" /><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.5" /><path d="M4 20v-4.5h4.5" /></>)
export const IconWords = (p: P) => base(p, <><rect x="4" y="3.5" width="13" height="17" rx="2" /><path d="M8 8h5M8 11.5h5M8 15h3" /><path d="M20 7v12.5a1.5 1.5 0 0 1-1.5 1.5H8" /></>)
export const IconChart = (p: P) => base(p, <><path d="M4 20h16" /><path d="M7 16v-5M12 16V7M17 16v-8" /></>)
export const IconSettings = (p: P) => base(p, <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>)
export const IconClose = (p: P) => base(p, <><path d="M6 6l12 12M18 6 6 18" /></>)
export const IconCheck = (p: P) => base(p, <><path d="m5 12.5 4.5 4.5L19 7.5" /></>)
export const IconArrowRight = (p: P) => base(p, <><path d="M5 12h14M13 6l6 6-6 6" /></>)
export const IconArrowLeft = (p: P) => base(p, <><path d="M19 12H5M11 6l-6 6 6 6" /></>)
export const IconChevronRight = (p: P) => base(p, <><path d="m9 6 6 6-6 6" /></>)
export const IconChevronDown = (p: P) => base(p, <><path d="m6 9 6 6 6-6" /></>)
export const IconSpeaker = (p: P) => base(p, <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></>)
export const IconStar = ({ filled, ...p }: P & { filled?: boolean }) => base({ ...p, fill: filled ? 'currentColor' : 'none' }, <><path d="m12 4 2.4 5 5.4.7-4 3.7 1 5.4L12 16.3 7.2 18.8l1-5.4-4-3.7 5.4-.7z" /></>)
export const IconFlag = ({ filled, ...p }: P & { filled?: boolean }) => base(p, <><path d="M5 21V4.5" /><path d="M5 4.5h11l-2 4 2 4H5" fill={filled ? 'currentColor' : 'none'} /></>)
export const IconPlus = (p: P) => base(p, <><path d="M12 5v14M5 12h14" /></>)
export const IconSearch = (p: P) => base(p, <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>)
export const IconEdit = (p: P) => base(p, <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>)
export const IconTrash = (p: P) => base(p, <><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" /></>)
export const IconList = (p: P) => base(p, <><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r=".8" fill="currentColor" /><circle cx="4.5" cy="12" r=".8" fill="currentColor" /><circle cx="4.5" cy="18" r=".8" fill="currentColor" /></>)
export const IconLock = (p: P) => base(p, <><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>)
export const IconSpark = (p: P) => base(p, <><path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /></>)
export const IconChat = (p: P) => base(p, <><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" /></>)
export const IconPen = (p: P) => base(p, <><path d="M14.5 5.5 18.5 9.5M4 20l1-5L15.5 4.5a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L9 19z" /></>)
export const IconEar = (p: P) => base(p, <><path d="M7 9.5a5 5 0 0 1 10 0c0 3-3 4-3 6.5a3 3 0 0 1-5.5 1.6" /><path d="M10 10a2 2 0 0 1 4 0" /></>)
export const IconBlocks = (p: P) => base(p, <><rect x="3.5" y="6" width="7" height="5" rx="1.2" /><rect x="13.5" y="6" width="7" height="5" rx="1.2" /><rect x="8.5" y="13" width="7" height="5" rx="1.2" /></>)
export const IconQuote = (p: P) => base(p, <><path d="M9.5 7H6a1.5 1.5 0 0 0-1.5 1.5V12h5zM9.5 12c0 3-1.5 4.5-4 5M19.5 7H16a1.5 1.5 0 0 0-1.5 1.5V12h5zM19.5 12c0 3-1.5 4.5-4 5" /></>)
export const IconGrammar = (p: P) => base(p, <><path d="M5 19 9.5 5h1L15 19M6.5 14.5h7" /><path d="M16.5 10.5h4M18.5 8.5v4" /></>)
export const IconBell = (p: P) => base(p, <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>)
export const IconDownload = (p: P) => base(p, <><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></>)
export const IconUpload = (p: P) => base(p, <><path d="M12 15.5V4.5M7 9l5-5 5 5M5 20h14" /></>)
export const IconSun = (p: P) => base(p, <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>)
export const IconMoon = (p: P) => base(p, <><path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" /></>)
export const IconAlert = (p: P) => base(p, <><path d="M12 4 2.8 19.5h18.4z" /><path d="M12 10v4M12 16.8v.2" /></>)
export const IconInfo = (p: P) => base(p, <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.2" /></>)
export const IconUndo = (p: P) => base(p, <><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>)
export const IconEye = (p: P) => base(p, <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>)
export const IconTarget = (p: P) => base(p, <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" /></>)
export const IconCalendar = (p: P) => base(p, <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 9.5h16M8.5 3v4M15.5 3v4" /></>)
