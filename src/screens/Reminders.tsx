import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Toggle } from '../components/controls'
import { Sheet } from '../components/Sheet'
import { flash } from '../components/Toast'
import { uid, useData } from '../data/store'
import type { Alarm } from '../data/types'
import { nextRing, spreadTimes } from '../lib/alarms'
import { daysLabel, logicalToday, WEEKDAY_LETTER } from '../lib/date'

// Reminders Leo sets himself: a name, how many times a day, the times, the days, and optional
// start and end dates (for a fast). They push to the phone even when the app is closed.

const PRESETS: { title: string; count: number; from: string; to: string }[] = [
  { title: 'Pray', count: 3, from: '06:00', to: '18:00' },
  { title: 'Read the Word', count: 1, from: '05:30', to: '05:30' },
  { title: 'Drink water', count: 6, from: '08:00', to: '20:00' },
  { title: 'Break the fast', count: 1, from: '18:00', to: '18:00' },
]

const blank = (): Alarm => ({ id: uid(), title: '', times: ['07:00'], days: [], on: true })

const dm = (d: string) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`
const range = (a: Alarm) => (a.from && a.until ? ` · ${dm(a.from)} – ${dm(a.until)}` : a.until ? ` · until ${dm(a.until)}` : a.from ? ` · from ${dm(a.from)}` : '')

const fmt = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

export function Reminders() {
  const data = useData()
  const navigate = useNavigate()
  const s = data.settings!
  const alarms = s.notif.alarms ?? []
  const [editing, setEditing] = useState<Alarm | null>(null)
  const save = (list: Alarm[]) => data.updateSettings({ notif: { ...s.notif, alarms: list } })
  const put = (a: Alarm) => save(alarms.some((x) => x.id === a.id) ? alarms.map((x) => (x.id === a.id ? a : x)) : [...alarms, a])
  const next = nextRing(alarms)
  const today = logicalToday()

  return (
    <main className="screen">
      <div className="pad top-12" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <button type="button" aria-label="Back" onClick={() => navigate('/profile')} className="glass-btn">‹</button>
        <div style={{ flex: 1 }} />
        <button type="button" className="btn-sm primary" onClick={() => setEditing(blank())}>New reminder</button>
      </div>
      <div className="pad" style={{ paddingTop: 18 }}>
        <h1 className="display" style={{ fontSize: 30, margin: 0 }}>Reminders</h1>
        <div style={{ fontSize: 14, color: 'var(--muted-1)', marginTop: 6 }}>
          {next ? `Next: ${next.alarm.title}, ${next.date === today ? 'today' : 'tomorrow'} at ${fmt(next.time)}` : 'Set times to be reminded, as many as you like each day.'}
        </div>
      </div>

      <div className="pad" style={{ paddingTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {alarms.map((a) => (
          <div key={a.id} className="card" style={{ padding: '14px 16px', display: 'flex', gap: 14, alignItems: 'center', opacity: a.on ? 1 : 0.55 }}>
            <button type="button" onClick={() => setEditing(a)} style={{ flex: 1, minWidth: 0, textAlign: 'left', color: 'inherit' }}>
              <div style={{ fontSize: 16, fontWeight: 600 }}>{a.title}</div>
              <div className="num" style={{ fontSize: 13, color: 'var(--muted-1)', marginTop: 4 }}>
                {a.times.length}× a day · {a.days.length ? daysLabel(a.days) : 'Every day'}{range(a)}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {a.times.map((t) => <span key={t} className="time-pill num">{fmt(t)}</span>)}
              </div>
            </button>
            <Toggle label={`${a.title} on`} on={a.on} onChange={(on) => put({ ...a, on })} />
          </div>
        ))}

        {alarms.length === 0 && (
          <>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted-2)', marginTop: 6 }}>Start from one of these</div>
            {PRESETS.map((p) => (
              <button key={p.title} type="button" className="card" onClick={() => setEditing({ ...blank(), title: p.title, times: spreadTimes(p.count, p.from, p.to) })}
                style={{ padding: '14px 16px', textAlign: 'left', color: 'inherit', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 15.5, fontWeight: 600 }}>{p.title}</span>
                <span className="num" style={{ fontSize: 13, color: 'var(--muted-1)' }}>{p.count}× a day</span>
              </button>
            ))}
          </>
        )}
        <div style={{ fontSize: 12.5, color: 'var(--muted-3)', lineHeight: 1.5, marginTop: 8 }}>
          Reminders ring even during quiet hours. Notifications need to be on in <button type="button" className="link-gold" onClick={() => navigate('/notifications/settings')}>Reminder settings</button>.
        </div>
      </div>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label="Reminder">
        {editing && <Editor key={editing.id} alarm={editing} isNew={!alarms.some((x) => x.id === editing.id)}
          onSave={(a) => { put(a); setEditing(null); flash('Reminder saved') }}
          onDelete={() => { save(alarms.filter((x) => x.id !== editing.id)); setEditing(null) }} />}
      </Sheet>
    </main>
  )
}

function Editor({ alarm, isNew, onSave, onDelete }: { alarm: Alarm; isNew: boolean; onSave: (a: Alarm) => void; onDelete: () => void }) {
  const [a, setA] = useState(alarm)
  const [ranged, setRanged] = useState(!!(alarm.from || alarm.until))
  const count = a.times.length
  const setCount = (n: number) => {
    if (n < 1 || n > 12) return
    const sorted = [...a.times].sort()
    setA({ ...a, times: spreadTimes(n, sorted[0] ?? '06:00', n === 1 ? sorted[0] ?? '06:00' : sorted.length > 1 ? sorted[sorted.length - 1] : '21:00') })
  }
  const setTime = (i: number, t: string) => t && setA({ ...a, times: a.times.map((x, j) => (j === i ? t : x)) })
  const toggleDay = (d: number) => setA({ ...a, days: a.days.includes(d) ? a.days.filter((x) => x !== d) : [...a.days, d].sort() })
  const ok = a.title.trim() && a.times.length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <input className="text-input" autoFocus={isNew} value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} placeholder="What for? e.g. Pray"
        aria-label="Reminder name" style={{ fontSize: 22, fontWeight: 600, padding: '4px 0' }} />

      <div>
        <div className="field-label">How many times a day</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8 }}>
          <button type="button" className="step-btn" aria-label="Fewer" onClick={() => setCount(count - 1)} disabled={count <= 1}>−</button>
          <div className="num" style={{ fontSize: 26, fontWeight: 600, minWidth: 30, textAlign: 'center' }} aria-live="polite">{count}</div>
          <button type="button" className="step-btn" aria-label="More" onClick={() => setCount(count + 1)} disabled={count >= 12}>+</button>
        </div>
      </div>

      <div>
        <div className="field-label">At</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8, marginTop: 8 }}>
          {a.times.map((t, i) => (
            <input key={i} type="time" className="time-input num" value={t} aria-label={`Time ${i + 1}`} onChange={(e) => setTime(i, e.target.value)} />
          ))}
        </div>
      </div>

      <div>
        <div className="field-label">Days {a.days.length === 0 && <span style={{ color: 'var(--muted-3)' }}>· every day</span>}</div>
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          {WEEKDAY_LETTER.map((l, d) => (
            <button key={d} type="button" className={a.days.includes(d) ? 'day-dot on' : 'day-dot'} aria-pressed={a.days.includes(d)} onClick={() => toggleDay(d)}>{l}</button>
          ))}
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="field-label">Only between dates <span style={{ color: 'var(--muted-3)' }}>· for a fast</span></div>
          <Toggle label="Only between dates" on={ranged} onChange={(v) => { setRanged(v); if (!v) setA({ ...a, from: undefined, until: undefined }) }} />
        </div>
        {ranged && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
            <input type="date" className="time-input" aria-label="From" value={a.from ?? ''} onChange={(e) => setA({ ...a, from: e.target.value || undefined })} />
            <input type="date" className="time-input" aria-label="Until" value={a.until ?? ''} onChange={(e) => setA({ ...a, until: e.target.value || undefined })} />
          </div>
        )}
      </div>

      <input className="text-input" value={a.note ?? ''} onChange={(e) => setA({ ...a, note: e.target.value || undefined })} placeholder="Note on the notification (optional)" aria-label="Note" style={{ fontSize: 15 }} />

      <div style={{ display: 'flex', gap: 10 }}>
        {!isNew && <button type="button" className="btn-sm" style={{ color: 'var(--clay)' }} onClick={onDelete}>Delete</button>}
        <button type="button" className="btn-sm primary" style={{ flex: 1, padding: 14 }} disabled={!ok}
          onClick={() => onSave({ ...a, title: a.title.trim(), times: [...new Set(a.times)].sort() })}>Save</button>
      </div>
    </div>
  )
}
