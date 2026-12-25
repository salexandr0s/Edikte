import type { SyncRunSummary } from '@shared/domain'

// The summary behind the sync bar, without React or the DOM, so it runs under Vitest.

/** The statuses from the worst to the best. A run in progress has no result yet and comes last. */
const RANK: Readonly<Record<SyncRunSummary['status'], number>> = {
  failed: 0,
  degraded: 1,
  cancelled: 2,
  ok: 3,
  running: 4,
}

export interface RunsSummary {
  /** When the newest of the runs ended. */
  finishedAt: string
  /** The worst status among the runs. */
  status: SyncRunSummary['status']
  /** The degraded and failed runs that carry a note, in the given order. */
  troubled: SyncRunSummary[]
}

// Readable pages from an incomplete list are committed as 'ok', with the reason in the note.
export function displaySyncStatus(run: SyncRunSummary): SyncRunSummary['status'] {
  return run.status === 'ok' && run.note !== null ? 'degraded' : run.status
}

/** Match the stored error prefix. Sync history retains the full diagnostic. */
export function syncFailureKey(run: SyncRunSummary) {
  if (run.status !== 'failed' || !run.note) return null
  if (run.note.startsWith('rate_limited: HTTP 403 ')) return 'sync.accessDenied'
  for (const code of [
    'rate_limited',
    'network',
    'timeout',
    'site_unavailable',
    'site_changed',
  ] as const) {
    if (run.note.startsWith(`${code}: `)) return `errors.${code}` as const
  }
  return null
}

/** Sums up the last run of each source for the sync bar. Null when there is none. */
export function summarizeRuns(runs: readonly SyncRunSummary[]): RunsSummary | null {
  const [first, ...rest] = runs
  if (first === undefined) return null
  let finishedAt = timeOf(first)
  let status = displaySyncStatus(first)
  for (const run of rest) {
    // App timestamps are ISO UTC strings in one format, so they compare as text.
    if (timeOf(run) > finishedAt) finishedAt = timeOf(run)
    const sourceStatus = displaySyncStatus(run)
    if (RANK[sourceStatus] < RANK[status]) status = sourceStatus
  }
  return { finishedAt, status, troubled: runs.filter(isTroubled) }
}

/** When a run ended, or when it started as long as it has no end. */
function timeOf(run: SyncRunSummary): string {
  return run.finishedAt ?? run.startedAt
}

function isTroubled(run: SyncRunSummary): boolean {
  const status = displaySyncStatus(run)
  return (status === 'degraded' || status === 'failed') && run.note !== null
}
