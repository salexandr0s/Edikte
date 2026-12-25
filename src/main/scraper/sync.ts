import type { SyncRunSummary, SyncStatus } from '@shared/domain'
import type { Bundesland, EdictSource, NoticeType } from '@shared/enums'
import { AppError, isAppError, type AppErrorCode } from '@shared/errors'
import type { DocumentLink } from './detail'
import type { EdictRecord } from './edict-record'
import { exceedsShare } from './health'
import type { ChangedPage, PageResult, SiteRun, SyncListing, SyncRow, SyncSite } from './sync-site'

const FULL_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000
const FAILED_PAGE_LIMIT = 0.2
const MASS_REMOVAL_MIN = 10
const MAX_ERRORS = 100

type Awaitable<T> = T | Promise<T>
type RunKind = SyncRunSummary['kind']
type Phase = NonNullable<SyncStatus['phase']>

/** What the store knows about an edict; enough to decide whether to read its page again. */
export interface KnownEdict {
  id: string
  noticeType: NoticeType
  bundesland: Bundesland | null
  contentHash: string
  parserVersion: number
  auctionAt: string | null
  fetchedAt: string
  removedAt: string | null
}

/** What the store holds for one source over one scope. */
export interface SyncStoreState {
  /** Stored edicts of the source whose Bundesland is in scope, removed ones included. */
  known: ReadonlyMap<string, KnownEdict>
  /** Start of the latest complete refresh covering the scope, or null when a full sweep is needed. */
  lastOkRunStartedAt: string | null
  /** The same for full runs. */
  lastOkFullRunStartedAt: string | null
}

export interface SyncRunStart {
  source: EdictSource
  kind: RunKind
  scope: Bundesland[]
  startedAt: string
}

export interface EdictWrite {
  edict: EdictRecord
  /** Every document link on the page. */
  documents: DocumentLink[]
}

/** Result of a run, applied by the store in one transaction. Runs that are not ok carry no writes. */
export interface SyncCommit {
  summary: SyncRunSummary
  /** Code of the error that ended a failed run; null for other runs. */
  failureCode: AppErrorCode | null
  errors: string[]
  /** New and changed edicts: insert or update, keeping firstSeenAt of an existing row. */
  upserts: EdictWrite[]
  /** Listed, page not read: set lastSeenAt. */
  seenIds: string[]
  /** Page read and unchanged: set lastSeenAt and fetchedAt. */
  unchangedIds: string[]
  /** Listed pages that failed to load. Keep their stored facts and retry their details. */
  retryIds: string[]
  /** Missing from a complete full list: set removedAt. */
  removedIds: string[]
  /** Time for lastSeenAt, fetchedAt and removedAt. */
  at: string
}

export interface SyncStore {
  loadState(scope: readonly Bundesland[], source: EdictSource): Awaitable<SyncStoreState>
  /** Records a run with status running and returns its ID. */
  startRun(run: SyncRunStart): Awaitable<number>
  commitRun(commit: SyncCommit): Awaitable<void>
}

/** Where a run stands. The service turns it into the status the renderer sees. */
export interface RunProgress {
  phase: Phase
  done: number
  total: number
  /** A copy of the run's summary so far. */
  current: SyncRunSummary
}

export interface SyncOptions<Row extends SyncRow = SyncRow, Page = unknown> {
  site: SyncSite<Row, Page>
  store: SyncStore
  scope: readonly Bundesland[]
  signal?: AbortSignal
  onProgress?: (progress: RunProgress) => void
  now?: () => Date
  forceFull?: boolean
}

interface RunResult {
  upserts: EdictWrite[]
  seenIds: string[]
  unchangedIds: string[]
  retryIds: string[]
  removedIds: string[]
  degradedNote: string | null
  note: string | null
}

/** Runs one source. Failed, cancelled and degraded runs write no edicts. */
export async function runSync<Row extends SyncRow, Page>(
  options: SyncOptions<Row, Page>,
): Promise<SyncRunSummary> {
  return (await prepareSync(options)).finish()
}

/** Capture the index once. On first launch the service can read both
 * directories before either source starts fetching individual notices. */
export async function prepareSync<Row extends SyncRow, Page>(
  options: SyncOptions<Row, Page>,
): Promise<{
  run: SiteRun
  listing: SyncListing<Row> | null
  finish: () => Promise<SyncRunSummary>
}> {
  const { site, store, signal, onProgress } = options
  const now = options.now ?? (() => new Date())
  const scope = [...new Set(options.scope)]
  const state = await store.loadState(scope, site.source)
  const startedAt = now().toISOString()
  const kind = chooseKind(state, startedAt, options.forceFull === true, site)
  const summary: SyncRunSummary = {
    id: await store.startRun({ source: site.source, kind, scope, startedAt }),
    source: site.source,
    kind,
    status: 'running',
    startedAt,
    finishedAt: null,
    listed: 0,
    fetched: 0,
    changed: 0,
    removed: 0,
    requests: 0,
    note: null,
  }
  let requestsAtStart = site.requestCount
  const errors: string[] = []
  const report = (phase: Phase, done: number, total: number): void => {
    summary.requests = site.requestCount - requestsAtStart
    onProgress?.({ phase, done, total, current: { ...summary } })
  }
  const run: SiteRun = {
    signal,
    state,
    scope,
    kind,
    startedAt,
    now,
    errors,
    report,
    attempt: (label, read) => readPage(signal, errors, label, read),
  }
  let listing: SyncListing<Row> | null = null
  let listFailure: unknown
  try {
    throwIfCancelled(signal)
    listing = await site.list(run)
  } catch (error) {
    listFailure = error
  }
  const afterList = site.requestCount
  return {
    run,
    listing,
    finish: async () => {
      // The other source may have used the shared client while we waited.
      requestsAtStart += site.requestCount - afterList
      let result: RunResult | null = null
      let failureCode: AppErrorCode | null = null
      try {
        throwIfCancelled(signal)
        if (listing === null) throw listFailure
        result = await executeRun(run, site, summary, listing)
      } catch (error) {
        const failure = toAppError(error)
        summary.status = failure.code === 'cancelled' ? 'cancelled' : 'failed'
        summary.note = failure.code === 'cancelled' ? null : `${failure.code}: ${failure.message}`
        if (failure.code !== 'cancelled') failureCode = failure.code
      }
      const finishedAt = now().toISOString()
      const writes = result !== null && result.degradedNote === null ? result : null
      if (result !== null) {
        summary.status = writes === null ? 'degraded' : 'ok'
        summary.note = result.degradedNote ?? result.note
      }
      summary.finishedAt = finishedAt
      summary.requests = site.requestCount - requestsAtStart
      summary.changed = writes?.upserts.length ?? 0
      summary.removed = writes?.removedIds.length ?? 0
      await store.commitRun({
        summary: { ...summary },
        failureCode,
        errors: errors.slice(0, MAX_ERRORS),
        upserts: writes?.upserts ?? [],
        seenIds: writes?.seenIds ?? [],
        unchangedIds: writes?.unchangedIds ?? [],
        retryIds: writes?.retryIds ?? [],
        removedIds: writes?.removedIds ?? [],
        at: finishedAt,
      })
      return summary
    },
  }
}

function chooseKind<Row extends SyncRow, Page>(
  state: SyncStoreState,
  startedAt: string,
  forceFull: boolean,
  site: SyncSite<Row, Page>,
): RunKind {
  const lastFull = state.lastOkFullRunStartedAt
  if (!site.incrementalList || forceFull || lastFull === null || state.lastOkRunStartedAt === null)
    return 'full'
  for (const edict of state.known.values()) {
    if (edict.removedAt === null && edict.parserVersion < site.parserVersion) return 'full'
  }
  return Date.parse(startedAt) - Date.parse(lastFull) >= FULL_SYNC_INTERVAL_MS
    ? 'full'
    : 'incremental'
}

async function executeRun<Row extends SyncRow, Page>(
  run: SiteRun,
  site: SyncSite<Row, Page>,
  summary: SyncRunSummary,
  listing: SyncListing<Row>,
): Promise<RunResult> {
  summary.listed = listing.rows.size
  const listTotal = listing.pageCount ?? run.scope.length
  run.report('list', listTotal, listTotal)
  const known = run.state.known
  const toFetch: Row[] = []
  const seenIds: string[] = []
  for (const row of listing.rows.values()) {
    if (site.needsPage(run, row, known.get(row.id))) toFetch.push(row)
    else seenIds.push(row.id)
  }
  const pages: ChangedPage<Row, Page>[] = []
  const changed: ChangedPage<Row, Page>[] = []
  const unchangedIds: string[] = []
  const retryIds: string[] = []
  let gone = 0
  for (const [index, row] of toFetch.entries()) {
    run.report('details', index, toFetch.length)
    const result = await run.attempt(row.id, () => site.readPage(run, row))
    if (!result.ok) {
      // An unreadable candidate from a national index has no confirmed
      // region. Retain known rows for retry without counting a new match.
      if (site.inScope && !known.has(row.id)) {
        listing.rows.delete(row.id)
        summary.listed = listing.rows.size
      }
      if (result.gone) gone += 1
      else retryIds.push(row.id)
      continue
    }
    const page = result.value
    if (site.inScope && !site.inScope(run, row, page)) {
      listing.rows.delete(row.id)
      summary.listed = listing.rows.size
      continue
    }
    summary.fetched += 1
    pages.push({ row, page })
    const before = known.get(row.id)
    if (
      before !== undefined &&
      before.contentHash === site.contentHash(page) &&
      before.parserVersion === site.parserVersion &&
      before.removedAt === null
    )
      unchangedIds.push(row.id)
    else changed.push({ row, page })
  }
  run.report('details', toFetch.length, toFetch.length)
  const upserts = await site.finish(run, changed)
  throwIfCancelled(run.signal)
  const problems: string[] = []
  const healthNote = site.assessHealth({ rows: [...listing.rows.values()], pages })
  if (healthNote !== null) problems.push(healthNote)
  const attempted = toFetch.length - gone
  const notes: string[] = []
  if (retryIds.length > 0) {
    const detailNote = `${retryIds.length} of ${attempted} edict pages could not be read`
    if (exceedsShare(retryIds.length, attempted, FAILED_PAGE_LIMIT)) problems.push(detailNote)
    else notes.push(detailNote)
  }
  let removedIds: string[] = []
  if (listing.incomplete !== null) {
    notes.push(
      run.kind === 'full'
        ? `${listing.incomplete}, so no edicts were marked as removed`
        : listing.incomplete,
    )
  } else if (run.kind === 'full') {
    const active = [...known.values()].filter(
      (edict) =>
        edict.removedAt === null &&
        edict.bundesland !== null &&
        run.scope.includes(edict.bundesland),
    )
    removedIds = active.filter((edict) => !listing.rows.has(edict.id)).map((edict) => edict.id)
    if (removedIds.length > MASS_REMOVAL_MIN && removedIds.length > active.length / 2)
      problems.push(`The list would remove ${removedIds.length} of ${active.length} edicts`)
  }
  return {
    upserts,
    seenIds,
    unchangedIds,
    retryIds,
    removedIds,
    degradedNote: problems.length > 0 ? problems.join('; ') : null,
    note: notes.length > 0 ? notes.join('; ') : null,
  }
}

async function readPage<T>(
  signal: AbortSignal | undefined,
  errors: string[],
  label: string,
  read: () => Promise<T>,
): Promise<PageResult<T>> {
  throwIfCancelled(signal)
  try {
    return { ok: true, value: await read() }
  } catch (error) {
    const failure = toAppError(error)
    if (['cancelled', 'site_unavailable', 'rate_limited'].includes(failure.code)) throw failure
    errors.push(`${label}: ${failure.code}: ${failure.message}`)
    return { ok: false, gone: failure.code === 'not_found' }
  }
}

function throwIfCancelled(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) throw new AppError('cancelled', 'Cancelled')
}

function toAppError(error: unknown): AppError {
  return isAppError(error)
    ? error
    : new AppError('internal', 'Unexpected error during sync', { cause: error })
}
