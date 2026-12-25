import { describe, expect, it } from 'vitest'
import { InitialSyncPace } from '../../src/main/scraper/initial-sync-pace'

const COURT = 'edikte.justiz.gv.at'
const OFFERS = 'justizonline.gv.at'

describe('initial sync pacing', () => {
  it('increases the pace in two steps up to four requests per second', () => {
    const pace = new InitialSyncPace()
    const intervals = [pace.spacingMs(COURT)]
    for (let i = 0; i < 7; i++) {
      pace.success(COURT, 80)
      intervals.push(pace.spacingMs(COURT))
    }
    expect(intervals).toEqual([1_000, 1_000, 500, 500, 500, 250, 250, 250])
    expect(pace.spacingMs(OFFERS)).toBe(1_000)
  })

  it('requires a new streak of quick responses after a slow one', () => {
    const pace = new InitialSyncPace()
    for (let i = 0; i < 5; i++) pace.success(OFFERS, 100)
    pace.success(OFFERS, 500)
    expect(pace.spacingMs(OFFERS)).toBe(1_000)
    pace.success(OFFERS, 100)
    expect(pace.spacingMs(OFFERS)).toBe(1_000)
    pace.success(OFFERS, 100)
    expect(pace.spacingMs(OFFERS)).toBe(500)
  })

  it('disables acceleration for the failing host until this import ends', () => {
    const pace = new InitialSyncPace()
    for (let i = 0; i < 5; i++) pace.success(COURT, 80)
    pace.failure(COURT)
    expect(pace.spacingMs(COURT)).toBe(1_000)
    for (let i = 0; i < 5; i++) {
      pace.success(COURT, 80)
      pace.success(OFFERS, 80)
    }
    expect(pace.spacingMs(COURT)).toBe(1_000)
    expect(pace.spacingMs(OFFERS)).toBe(250)
  })
})
