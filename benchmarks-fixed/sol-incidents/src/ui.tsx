import type { ReactNode } from 'react'
import { people, type Severity, type Status } from './data'

const paths: Record<string, ReactNode> = {
  activity: <path d="M2 12h4l3-8 5 16 3-8h5"/>,
  alert: <><path d="M12 3 2.7 19a1 1 0 0 0 .9 1.5h16.8a1 1 0 0 0 .9-1.5L12 3Z"/><path d="M12 9v4m0 3h.01"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/></>,
  file: <><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Zm0 0v7h7M8 14h8m-8 3h6"/></>,
  sliders: <><path d="M4 7h4m4 0h8M4 17h8m4 0h4"/><circle cx="10" cy="7" r="2"/><circle cx="14" cy="17" r="2"/></>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  moon: <path d="M20.9 13.3A8.9 8.9 0 0 1 10.7 3.1a9 9 0 1 0 10.2 10.2Z"/>,
  chevron: <path d="m9 18 6-6-6-6"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  gauge: <><path d="M4 18a9 9 0 1 1 16 0H4Z"/><path d="m12 14 4-4m-8 1h.01m4-3h.01"/></>,
  search: <><circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4 4"/></>,
  filter: <><path d="M3 6h18l-7 8v5l-4 2v-7L3 6Z"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  up: <path d="M12 19V5m-6 6 6-6 6 6"/>,
  trend: <path d="m3 7 6 6 4-4 7 7m-5 0h5v-5"/>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
  person: <><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/></>,
  link: <><path d="M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-6-5l-2 2m2 4a4 4 0 0 0-6-.5l-4 4a4 4 0 1 0 6 5l2-2"/></>,
  note: <><path d="M20 11.5a8 8 0 0 1-8 8 9 9 0 0 1-3.4-.7L4 20l1.2-4.6a8 8 0 1 1 14.8-3.9Z"/><path d="M8 11h8m-8 4h5"/></>,
  send: <><path d="m3 4 18 8-18 8 3-8-3-8Zm3 8h15"/></>,
  credit: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/></>,
  branch: <><circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="6" r="2"/><path d="M6 7v10m0-3c0-5 12 0 12-6"/></>,
  shield: <><path d="m12 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6l8-3Z"/><path d="m8 12 3 3 5-5"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9m-8 12a2 2 0 0 0 4 0"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  inbox: <><path d="M4 5h16l2 9v5H2v-5l2-9Z"/><path d="M2 14h6l2 3h4l2-3h6"/></>,
  external: <><path d="M13 5h6v6m0-6-9 9m7-1v6H5V7h6"/></>,
  grid: <><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></>,
}

export function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

export function Avatar({ index, size = 24 }: { index: number; size?: number }) {
  const person = people[index]
  const hair = [
    'M6 16C2 5 8 2 13 3c7 0 10 5 7 15l-4-5-1-6-6 5Z',
    'M5 12C3 4 9 2 15 3l5 3-1 9-3-6-4 1-4-2Z',
    'M5 18 4 10c0-9 14-10 16-2l1 10-5-6-3-5-4 3Z',
    'M6 13C3 8 6 2 13 3c6-1 8 3 7 8l-4-1-3-3-5 4Z',
    'M5 11C3 3 9 2 13 3c6-1 8 4 7 8l-3-3H8Z',
    'M5 16C2 8 6 2 12 3c7-1 10 5 8 13l-4-5-5-3-3 4Z',
  ]
  return <svg className="avatar" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
    <rect width="24" height="24" rx="12" fill={person.bg}/>
    <path d="M2 24c1-5 4-7 10-7s9 2 10 7" fill={person.shirt}/>
    <path d="M10 15h4v4l-2 1-2-1Z" fill={person.skin}/>
    <ellipse cx="12" cy="11.5" rx="5.5" ry="6.3" fill={person.skin}/>
    <path d={hair[index]} fill={person.hair}/>
    <path d="M10 12h.1m3.8 0h.1m-3 2.5q1 .7 2 0" stroke={person.hair} strokeWidth=".65" strokeLinecap="round" fill="none"/>
  </svg>
}

export function SeverityPill({ severity }: { severity: Severity }) {
  return <span className={'severity severity-' + severity.at(-1)}><span/>{severity}</span>
}

export function StatusPill({ status }: { status: Status }) {
  return <span className={'status status-' + status.toLowerCase()}><span/>{status}</span>
}

export function Toggle({ checked, label, onChange }: { checked: boolean; label: string; onChange: () => void }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className={'switch ' + (checked ? 'is-on' : '')} onClick={onChange}><span/></button>
}

export function Sparkline({ values, tone }: { values: number[]; tone: string }) {
  const points = values.map((value, index) => (index * 100 / (values.length - 1)) + ',' + (30 - value))
  return <svg className={'spark spark-' + tone} viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
    <path d={'M0,32 L' + points.join(' L') + ' L100,32 Z'} fill="currentColor" opacity=".09"/>
    <polyline points={points.join(' ')} stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke"/>
  </svg>
}

export function elapsed(start: number, end: number) {
  const seconds = Math.max(0, Math.floor((end - start) / 1000))
  const minutes = Math.floor(seconds / 60)
  if (minutes >= 60) return Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
  return minutes + 'm ' + String(seconds % 60).padStart(2, '0') + 's'
}

export const clock = (at: number) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(at) + ' UTC'
export const customers = (count: number) => count.toLocaleString('en-US') + (count === 1 ? ' customer' : ' customers')
