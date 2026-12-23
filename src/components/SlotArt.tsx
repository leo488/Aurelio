import type { TrackSlot } from '../data/types'

/** A small drawing for each part of the day: sunrise, midday sun, moon and stars. */
export function SlotArt({ slot }: { slot: TrackSlot }) {
  const id = `sa-${slot}`
  return (
    <svg className="slot-art" viewBox="0 0 28 28" aria-hidden="true">
      <defs>
        {slot === 'morning' && <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffcf7a" /><stop offset="1" stopColor="#ff7f6b" /></linearGradient>}
        {slot === 'day' && <radialGradient id={id} cx=".4" cy=".35" r=".7"><stop offset="0" stopColor="#fff3b0" /><stop offset="1" stopColor="#ffb547" /></radialGradient>}
        {slot === 'evening' && <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c9bfff" /><stop offset="1" stopColor="#7a67ff" /></linearGradient>}
      </defs>
      <rect width="28" height="28" rx="9" fill={slot === 'evening' ? '#1e1a3d' : slot === 'day' ? '#2a2216' : '#2b1c22'} />
      {slot === 'morning' && <><path d="M6 18a8 8 0 0 1 16 0z" fill={`url(#${id})`} /><path d="M4 18.5h20" stroke="#ff9f7a" strokeWidth="1.6" strokeLinecap="round" /><path d="M14 6v2.5M8 9l1.6 1.6M20 9l-1.6 1.6" stroke="#ffcf7a" strokeWidth="1.6" strokeLinecap="round" /></>}
      {slot === 'day' && <><circle cx="14" cy="14" r="5.5" fill={`url(#${id})`} /><g stroke="#ffcf7a" strokeWidth="1.6" strokeLinecap="round"><path d="M14 4.5v2M14 21.5v2M4.5 14h2M21.5 14h2M7.3 7.3l1.4 1.4M19.3 19.3l1.4 1.4M7.3 20.7l1.4-1.4M19.3 8.7l1.4-1.4" /></g></>}
      {slot === 'evening' && <><path d="M17.5 6.5a8 8 0 1 0 4 13.5a6.5 6.5 0 0 1-4-13.5z" fill={`url(#${id})`} /><circle cx="21" cy="8" r="1" fill="#e6e0ff" /><circle cx="8" cy="7" r=".8" fill="#e6e0ff" /></>}
    </svg>
  )
}
