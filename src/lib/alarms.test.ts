import { describe, expect, it } from 'vitest'
import { alarmRings, spreadTimes } from './alarms'

describe('alarms', () => {
  const pray = { id: 'p', title: 'Pray', times: ['06:00', '12:00', '18:00'], days: [], on: true }
  it('rings at each time on each day', () => {
    const now = new Date(2026, 11, 22, 11, 0)
    const rings = alarmRings([pray], now, 2)
    expect(rings.map((r) => `${r.date} ${r.time}`)).toEqual(['2026-12-22 06:00', '2026-12-22 12:00', '2026-12-22 18:00', '2026-12-23 06:00', '2026-12-23 12:00', '2026-12-23 18:00'])
  })
  it('keeps to its days and dates, and stays quiet when off', () => {
    const now = new Date(2026, 11, 22, 11, 0) // a Tuesday
    expect(alarmRings([{ ...pray, days: [0] }], now, 7).every((r) => r.date === '2026-12-28')).toBe(true)
    expect(alarmRings([{ ...pray, until: '2026-12-22' }], now, 7).every((r) => r.date === '2026-12-22')).toBe(true)
    expect(alarmRings([{ ...pray, on: false }], now)).toEqual([])
  })
  it('spreads times evenly', () => {
    expect(spreadTimes(3, '06:00', '18:00')).toEqual(['06:00', '12:00', '18:00'])
    expect(spreadTimes(1, '07:30')).toEqual(['07:30'])
  })
})
