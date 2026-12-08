import type { ReactNode } from 'react'

const shapes = {
  logo: <><path d="M12 4v15m-4-9h8M4 14v3c3 0 4 3 8 3s5-3 8-3v-3"/><circle cx="12" cy="4" r="2"/></>,
  search: <><circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/></>,
  pipeline: <><rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M9 4v16m6-16v16"/></>,
  accounts: <><path d="M4 21V6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v15m0-11h3v11M2 21h20M8 8h4m-4 4h4m-4 4h4"/></>,
  contacts: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/></>,
  activity: <path d="M3 12h4l3-7 4 14 3-7h4"/>,
  settings: <><path d="M10 3h4l1 3 3 1 3 3v4l-3 1-1 3-3 3h-4l-1-3-3-1-3-3v-4l3-1 1-3z"/><circle cx="12" cy="12" r="3"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>,
  moon: <path d="M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11Z"/>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  right: <path d="m9 6 6 6-6 6"/>,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  board: <><rect x="4" y="4" width="4" height="12" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><rect x="16" y="4" width="4" height="9" rx="1"/></>,
  table: <><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16m-16 4h16m-10-9v14"/></>,
  filter: <><path d="M4 7h16M7 12h10m-7 5h4"/><circle cx="8" cy="7" r="1"/><circle cx="15" cy="12" r="1"/></>,
  money: <><path d="M12 3v18m5-14H9a2.5 2.5 0 0 0 0 5h6a2.5 2.5 0 0 1 0 5H6"/></>,
  briefcase: <><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3m-12 6h18m-11 0v2h4v-2"/></>,
  trend: <path d="m3 17 6-6 4 4 7-8m-6 0h6v6"/>,
  clock: <><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4m8-4v4"/></>,
  more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  external: <path d="M13 4h7v7m0-7-9 9m7 0v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  note: <><path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8m-8 4h8"/></>,
  phone: <path d="M5 4h4l2 5-2 2c1 2 2 3 4 4l2-2 5 2v4c-7 4-19-8-15-15Z"/>,
  inbox: <><path d="m3 13 3-8h12l3 8v6H3z"/><path d="M3 13h5l2 3h4l2-3h5"/></>,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof shapes

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>
}

export function Avatar({ initials, color, size = 27 }: { initials: string; color: string; size?: number }) {
  return <svg aria-hidden="true" className={`avatar tone-${color}`} width={size} height={size} viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="16" fill="var(--tint)" />
    <text x="16" y="16.5" dominantBaseline="central" textAnchor="middle" fill="var(--tone)" fontSize="11" fontWeight="700">{initials}</text>
  </svg>
}
