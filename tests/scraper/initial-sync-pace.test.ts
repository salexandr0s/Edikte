import { describe, expect, it } from 'vitest'
import { InitialSyncPace } from '../../src/main/scraper/initial-sync-pace'

const COURT = 'edikte.justiz.gv.at'
const OFFERS = 'justizonline.gv.at'

describe('initial sync pacing', () => {
  it('increases the pace in four steps up to nine requests per second', () => {
    const pace = new InitialSyncPace()
    const intervals = [pace.spacingMs(COURT)]
    for (let i = 0; i < 11; i++) {
      pace.success(COURT, 80)
      intervals.push(pace.spacingMs(COURT))
    }
    expect(intervals).toEqual([1_000, 500, 500, 250, 250, 250, 125, 125, 125, 125, 112, 112])
    expect(pace.spacingMs(OFFERS)).toBe(1_000)
  })

  it('requires four consecutive replies under 125 ms to regain top speed', () => {
    const pace = new InitialSyncPace()
    for (let i = 0; i < 10; i++) pace.success(OFFERS, 100)
    pace.success(OFFERS, 125)
    expect(pace.spacingMs(OFFERS)).toBe(125)
    for (const ms of [100, 100, 100, 249, 124, 124, 124]) {
      pace.success(OFFERS, ms)
      expect(pace.spacingMs(OFFERS)).toBe(125)
    }
    pace.success(OFFERS, 124)
    expect(pace.spacingMs(OFFERS)).toBe(112)
  })

  it('requires three quick replies to regain 125 ms spacing after a moderate response', () => {
    const pace = new InitialSyncPace()
    for (let i = 0; i < 6; i++) pace.success(OFFERS, 100)
    pace.success(OFFERS, 250)
    expect(pace.spacingMs(OFFERS)).toBe(250)
    pace.success(OFFERS, 249)
    pace.success(OFFERS, 249)
    expect(pace.spacingMs(OFFERS)).toBe(250)
    pace.success(OFFERS, 249)
    expect(pace.spacingMs(OFFERS)).toBe(125)
  })

  it('caps sustained moderate responses and resets on a slow one', () => {
    const pace = new InitialSyncPace()
    pace.success(OFFERS, 499)
    expect(pace.spacingMs(OFFERS)).toBe(500)
    for (let i = 0; i < 6; i++) pace.success(OFFERS, 499)
    expect(pace.spacingMs(OFFERS)).toBe(250)
    pace.success(OFFERS, 500)
    expect(pace.spacingMs(OFFERS)).toBe(1_000)
    pace.success(OFFERS, 100)
    expect(pace.spacingMs(OFFERS)).toBe(500)
  })

  it('disables acceleration for the failing host until this import ends', () => {
    const pace = new InitialSyncPace()
    for (let i = 0; i < 10; i++) pace.success(COURT, 80)
    pace.failure(COURT)
    expect(pace.spacingMs(COURT)).toBe(1_000)
    for (let i = 0; i < 10; i++) {
      pace.success(COURT, 80)
      pace.success(OFFERS, 80)
    }
    expect(pace.spacingMs(COURT)).toBe(1_000)
    expect(pace.spacingMs(OFFERS)).toBe(112)
  })
})
