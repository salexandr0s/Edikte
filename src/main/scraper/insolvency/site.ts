import { AppError } from '@shared/errors'
import type { Bundesland } from '@shared/enums'
import type { JsonSource } from '../client'
import { labelKey } from '../site-text'
import type { KnownEdict } from '../sync'
import type { SiteRun, SyncListing, SyncSite } from '../sync-site'
import { insolvencyDetailUrl, insolvencySearchUrl } from './api'
import { parseInsolvencyDetail, type InsolvencyDetail } from './detail'
import { buildInsolvencyRecord, insolvencyContentHash } from './edict-record'
import { INSOLVENCY_PARSER_VERSION } from './parser-version'
import { verifiedRegion } from './region-snapshot'
import { parseInsolvencySearchPage, type InsolvencySearchRow } from './search'

/** Only the region and freshness of a published record survive a run. */
export interface RegionHint {
  bundesland: Bundesland | 'abroad'
  checkedAt: string
  publishedAt: string
  updatedAt: string | null
  fingerprint?: string
}

const REFRESH_AFTER_MS = 7 * 24 * 60 * 60 * 1000
const HEALTH_LIMIT = 0.2
const VIENNA_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Vienna',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Reads the public real-estate notices in the selected Bundesländer. */
export function createInsolvencySite(
  source: JsonSource,
  regions = new Map<string, RegionHint>(),
): SyncSite<InsolvencySearchRow, InsolvencyDetail> {
  return {
    source: 'insolvency_sale',
    parserVersion: INSOLVENCY_PARSER_VERSION,
    incrementalList: false,
    get requestCount() {
      return source.requestCount
    },
    list: (run) => listRows(run, source, regions),
    needsPage,
    readPage: async (run, row) => {
      const detail = parseInsolvencyDetail(
        await source.getJson(insolvencyDetailUrl(row.recordNumber), run.signal),
        row.recordNumber,
      )
      // The nationwide directory includes properties abroad. They have a
      // country but no Austrian Bundesland, even in a healthy response.
      const region = propertyRegion(detail)
      if (region === null) {
        throw new AppError('site_changed', 'JustizOnline detail has no recognised Bundesland')
      }
      regions.set(row.id, {
        bundesland: region,
        checkedAt: run.now().toISOString(),
        publishedAt: row.publishedAt,
        updatedAt: row.updatedAt,
        fingerprint: row.summary?.fingerprint,
      })
      if (detail.transaction === 'other') run.errors.push(`${row.id}: unknown transaction type`)
      if (detail.skippedFiles.foreignUrl > 0)
        run.errors.push(
          `${row.id}: skipped ${detail.skippedFiles.foreignUrl} files with invalid URLs`,
        )
      return detail
    },
    inScope: (run, _row, page) => page.bundesland !== null && run.scope.includes(page.bundesland),
    contentHash: insolvencyContentHash,
    finish: (run, changed) =>
      Promise.resolve(
        changed.map(({ row, page }) => ({
          edict: buildInsolvencyRecord({ detail: page, row, fetchedAt: run.now().toISOString() }),
          documents: page.documents,
        })),
      ),
    assessHealth: ({ pages }) => {
      const notes: string[] = []
      const unreadableFiles = pages.reduce(
        (count, { page }) => count + page.skippedFiles.unreadable,
        0,
      )
      if (unreadableFiles > 0)
        notes.push(`${unreadableFiles} declared files or file lists could not be read`)
      const invalid = pages.filter(
        ({ page }) => page.court === null || page.caseNumber === null || page.plz === null,
      ).length
      if (pages.length > 0 && invalid / pages.length > HEALTH_LIMIT)
        notes.push(
          `${invalid} of ${pages.length} insolvency pages lack court, case number or postcode`,
        )
      const missingSections = new Set(
        pages.flatMap(({ page }) =>
          page.missing.filter(
            (part) => !['court', 'caseNumber', 'plz', 'bundesland'].includes(part),
          ),
        ),
      )
      if (missingSections.size > 0)
        notes.push(`Known insolvency sections are missing: ${[...missingSections].join(', ')}`)
      const unknown = pages.filter(({ page }) => page.transaction === 'other').length
      if (pages.length > 0 && unknown / pages.length > HEALTH_LIMIT)
        notes.push(
          `${unknown} of ${pages.length} insolvency pages have an unknown transaction type`,
        )
      return notes.length > 0 ? notes.join('; ') : null
    },
  }
}

function propertyRegion(detail: InsolvencyDetail): RegionHint['bundesland'] | null {
  if (detail.bundesland !== null) return detail.bundesland
  // Land is a country selector on JustizOnline. Older notices can omit it.
  if (
    detail.country !== null &&
    !['oesterreich', 'austria', 'at', 'aut'].includes(labelKey(detail.country))
  )
    return 'abroad'
  return null
}

function needsPage(run: SiteRun, row: InsolvencySearchRow, known: KnownEdict | undefined): boolean {
  if (
    row.verifyDetail ||
    known === undefined ||
    known.removedAt !== null ||
    known.parserVersion < INSOLVENCY_PARSER_VERSION ||
    known.contentHash === ''
  )
    return true
  return (
    (row.updatedAt ?? row.publishedAt) >= viennaDay(known.fetchedAt) ||
    Date.parse(run.startedAt) - Date.parse(known.fetchedAt) >= REFRESH_AFTER_MS
  )
}

function viennaDay(at: string): string {
  const parts = VIENNA_DAY.formatToParts(new Date(at))
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((entry) => entry.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

async function listRows(
  run: SiteRun,
  source: JsonSource,
  regions: Map<string, RegionHint>,
): Promise<SyncListing<InsolvencySearchRow>> {
  if (run.scope.length === 0) return { rows: new Map(), incomplete: null }
  let index = await readPublicIndex(run, source)
  // Publication while paging can shift a row from one page to the next.
  if (index.incomplete !== null) index = await readPublicIndex(run, source)
  run.errors.push(...index.errors)
  if (index.incomplete === null) {
    for (const id of regions.keys()) if (!index.rows.has(id)) regions.delete(id)
  }
  const pending = new Map<string, InsolvencySearchRow>()
  const local = new Map<string, InsolvencySearchRow>()
  const recheck = new Map<string, InsolvencySearchRow>()
  const started = Date.parse(run.startedAt)
  for (const [id, row] of index.rows) {
    const fingerprint = row.summary?.fingerprint
    let hint = regions.get(id)
    if (hint?.fingerprint === undefined && fingerprint !== undefined) {
      const verified = verifiedRegion(fingerprint)
      if (
        verified &&
        Date.parse(verified.checkedAt) <= started &&
        (hint === undefined ||
          (hint.bundesland === verified.bundesland &&
            hint.publishedAt === row.publishedAt &&
            hint.updatedAt === row.updatedAt))
      ) {
        hint = { ...verified, fingerprint, publishedAt: row.publishedAt, updatedAt: row.updatedAt }
        regions.set(id, hint)
      }
    }
    if (
      hint === undefined ||
      hint.publishedAt !== row.publishedAt ||
      hint.updatedAt !== row.updatedAt ||
      fingerprint !== hint.fingerprint ||
      Date.parse(hint.checkedAt) > started
    ) {
      regions.delete(id)
      pending.set(id, hint ? { ...row, verifyDetail: true } : row)
      continue
    }
    if (hint.bundesland !== 'abroad' && run.scope.includes(hint.bundesland)) {
      local.set(id, row)
      continue
    }
    // A cached exclusion never removes a known listing. Check it against the
    // authoritative detail whenever its publication or update stamp changes.
    if (
      run.state.known.has(id) ||
      (row.updatedAt ?? row.publishedAt) >= viennaDay(hint.checkedAt) ||
      started - Date.parse(hint.checkedAt) >= REFRESH_AFTER_MS
    )
      recheck.set(id, { ...row, verifyDetail: true })
  }
  // Resolve new and changed offers first. Old exclusions are verified last.
  return { ...index, rows: new Map([...pending, ...local, ...recheck]) }
}

interface PublicIndex extends SyncListing<InsolvencySearchRow> {
  errors: string[]
}

/** One pass over all notice types, independent of the number of selected regions. */
export async function readPublicIndex(run: SiteRun, source: JsonSource): Promise<PublicIndex> {
  const rows = new Map<string, InsolvencySearchRow>()
  const seen = new Set<number>()
  const errors: string[] = []
  let expected = 0
  let size = 0
  let incomplete = false
  let pages = 1
  for (let page = 1; page <= pages; page += 1) {
    run.report('list', page - 1, pages)
    const result = parseInsolvencySearchPage(
      await source.getJson(insolvencySearchUrl(page), run.signal),
    )
    if (page === 1) {
      expected = result.total
      size = result.pageSize
      pages = Math.max(1, Math.ceil(expected / size))
    }
    const count = Math.min(size, expected - (page - 1) * size)
    if (
      result.incomplete ||
      result.total !== expected ||
      result.pageSize !== size ||
      result.entryIds.length !== count
    )
      incomplete = true
    errors.push(...result.skipped.map((message) => `Index page ${page}: ${message}`))
    const previous = seen.size
    for (const id of result.entryIds) seen.add(id)
    if (seen.size !== previous + result.entryIds.length) incomplete = true
    for (const row of result.rows) rows.set(row.id, row)
    if (result.page !== page || (previous === seen.size && page < pages)) {
      incomplete = true
      break
    }
  }
  if (seen.size !== expected || errors.length > 0) incomplete = true
  // A changed type code must not silently empty a small local collection.
  const lostCategory =
    rows.size === 0 && [...run.state.known.values()].some((record) => record.removedAt === null)
  return {
    rows,
    pageCount: pages,
    errors,
    incomplete: lostCategory
      ? 'No property notices were found in the nationwide JustizOnline index'
      : incomplete
        ? `The JustizOnline index is incomplete (${seen.size} of ${expected} distinct notices)`
        : null,
  }
}
