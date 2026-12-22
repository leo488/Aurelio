import type { Alarm } from '../data/types'
import { addDays, dt, logicalToday, toDate, weekday } from './date'

// Reminders from the Reminders page: each alarm rings at each of its times, on its days, between
// its optional start and end dates.

export interface AlarmRing {
  key: string
  alarm: Alarm
  date: string
  time: string
  at: Date
}

export const ringsOn = (a: Alarm, date: string) =>
  a.on && a.times.length > 0 && (!a.days.length || a.days.includes(weekday(date))) && (!a.from || date >= a.from) && (!a.until || date <= a.until)

/** Every ring of these alarms over the next `days` days (today included), in time order. */
export function alarmRings(alarms: Alarm[] | undefined, now = new Date(), days = 7): AlarmRing[] {
  if (!alarms?.length) return []
  const today = logicalToday(now)
  const out: AlarmRing[] = []
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i)
    for (const a of alarms) {
      if (!ringsOn(a, date)) continue
      for (const time of a.times) out.push({ key: `alarm|${a.id}|${date}|${time}`, alarm: a, date, time, at: toDate(dt(date, time)) })
    }
  }
  return out.sort((x, y) => x.at.getTime() - y.at.getTime())
}

/** The next ring after `now`, if any in the coming week. */
export const nextRing = (alarms: Alarm[] | undefined, now = new Date()) => alarmRings(alarms, now).find((r) => r.at > now)

/** Evenly spread times between two clock times: 3 between 06:00 and 18:00 gives 06:00, 12:00, 18:00. */
export function spreadTimes(count: number, from = '06:00', to = '21:00'): string[] {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  const a = m(from)
  const b = m(to)
  if (count <= 1) return [from]
  const step = (b - a) / (count - 1)
  return Array.from({ length: count }, (_, i) => {
    const v = Math.round((a + step * i) / 5) * 5
    return `${String(Math.floor(v / 60) % 24).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`
  })
}
