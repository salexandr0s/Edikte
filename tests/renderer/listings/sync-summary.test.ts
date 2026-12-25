import { describe, expect, it } from 'vitest'
import type { SyncRunSummary } from '@shared/domain'
import {
  summarizeRuns,
  syncFailureKey,
} from '../../../src/renderer/src/features/listings/sync-summary'

function run(fields: Partial<SyncRunSummary>): SyncRunSummary {
  return {
    id: 1,
    source: 'court_auction',
    kind: 'incremental',
    status: 'ok',
    startedAt: '2026-11-10T07:00:00.000Z',
    finishedAt: '2026-11-10T07:04:00.000Z',
    listed: 0,
    fetched: 0,
    changed: 0,
    removed: 0,
    requests: 0,
    note: null,
    ...fields,
  }
}

describe('syncFailureKey', () => {
  it('distinguishes refusals from throttling without hiding other diagnostics', () => {
    const failure = (note: string) => run({ status: 'failed', note })
    expect(syncFailureKey(failure('rate_limited: HTTP 403 from the site'))).toBe(
      'sync.accessDenied',
    )
    expect(syncFailureKey(failure('rate_limited: HTTP 429 from the site'))).toBe(
      'errors.rate_limited',
    )
    expect(syncFailureKey(failure('network: offline'))).toBe('errors.network')
    expect(syncFailureKey(failure('Unexpected result count'))).toBeNull()
    expect(syncFailureKey(run({ note: 'network: one page unreadable' }))).toBeNull()
  })
})

describe('summarizeRuns', () => {
  it('reports a failed source next to one that finished later without a problem', () => {
    const failed = run({ status: 'failed', note: 'network: the server did not answer' })
    const ok = run({
      id: 2,
      source: 'insolvency_sale',
      startedAt: '2026-11-10T07:04:00.000Z',
      finishedAt: '2026-11-10T07:06:30.000Z',
    })
    expect(summarizeRuns([failed, ok])).toEqual({
      finishedAt: '2026-11-10T07:06:30.000Z',
      status: 'failed',
      troubled: [failed],
    })
  })

  it('shows an incomplete list even when the source committed readable listings', () => {
    const incomplete = run({ status: 'ok', note: 'Source returned only the first page' })
    expect(summarizeRuns([run({}), incomplete])).toMatchObject({
      status: 'degraded',
      troubled: [incomplete],
    })
  })

  it('has nothing to sum up without a run', () => {
    expect(summarizeRuns([])).toBeNull()
  })
})
