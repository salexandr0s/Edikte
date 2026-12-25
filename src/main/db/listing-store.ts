import { and, asc, desc, eq, inArray, isNotNull, isNull, max, ne, or } from 'drizzle-orm'
import type {
  ListingDetail,
  ListingLocation,
  ListingPage,
  ListingQuery,
  ListingRow,
  RelatedEdict,
} from '@shared/domain'
import type { Bundesland, EdictSource, NoticeType, PriceBasis } from '@shared/enums'
import { AppError } from '@shared/errors'
import { applyListingQuery } from '@shared/listing-query'
import { analysisColumns, latestCurrentAnalysisIds } from './analysis-store'
import type { AppDatabase } from './client'
import { activeReportIds, loadActiveReports } from './document-store'
import {
  buildListingRow,
  toAnalysisRecord,
  toAreaEstimate,
  toDocumentInfo,
  toFinishedAnalysis,
  toInsolvencyFacts,
  toKurzgutachtenFacts,
  type AnalysisRow,
  type AreaEstimateRow,
  type EdictRow,
  type ListingEdict,
} from './records'
import {
  analyses,
  areaEstimates,
  documentPages,
  documents,
  edictLocations,
  edicts,
  userState,
} from './schema'
import { readSettings } from './settings-store'
import { visiblePreviews } from './listing-previews'

// The listing read model. A query loads each source table once and joins in
// memory: a few thousand edicts take a handful of queries, never one per row.

const listingColumns = {
  id: edicts.id,
  source: edicts.source,
  caseKey: edicts.caseKey,
  url: edicts.url,
  status: edicts.status,
  noticeType: edicts.noticeType,
  title: edicts.title,
  categoryLabel: edicts.categoryLabel,
  categoryCodes: edicts.categoryCodes,
  propertyType: edicts.propertyType,
  street: edicts.street,
  plz: edicts.plz,
  city: edicts.city,
  bundesland: edicts.bundesland,
  bezirk: edicts.bezirk,
  court: edicts.court,
  caseNumber: edicts.caseNumber,
  auctionAt: edicts.auctionAt,
  publishedAt: edicts.publishedAt,
  schaetzwertEur: edicts.schaetzwertEur,
  geringstesGebotEur: edicts.geringstesGebotEur,
  objektgroesseSqm: edicts.objektgroesseSqm,
  grundstuecksgroesseSqm: edicts.grundstuecksgroesseSqm,
  removedAt: edicts.removedAt,
} satisfies Record<keyof ListingEdict, unknown>

/**
 * The `listings:query` response: one row per case in the Bundesländer of the
 * sync settings. Removed cases stay when starred or carrying notes.
 */
export function queryListings(db: AppDatabase, query: ListingQuery): ListingPage {
  const { syncBundeslaender, syncSources } = readSettings(db)
  return applyListingQuery(
    loadListingRows(db, syncBundeslaender, syncSources, query.priceBasis),
    query,
  )
}

export interface ListingSnapshotOptions {
  includeRemoved?: boolean
  allScopes?: boolean
}

/** A single case snapshot reused by dashboard collections and discovery commits. */
export function loadListingSnapshot(
  db: AppDatabase,
  options: ListingSnapshotOptions = {},
): ListingRow[] {
  const settings = readSettings(db)
  return loadListingRows(
    db,
    settings.syncBundeslaender,
    settings.syncSources,
    settings.priceBasis,
    options,
  )
}

/** The `listings:get` response. Opens removed edicts too. */
export function getListing(db: AppDatabase, id: string): ListingDetail {
  const edict = db.select().from(edicts).where(eq(edicts.id, id)).get()
  if (edict === undefined) throw new AppError('not_found', `Edict ${id} is not stored`)
  const documentRows = db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.edictId, id),
        or(isNull(documents.removedAt), isNotNull(documents.localPath)),
      ),
    )
    .orderBy(asc(documents.id))
    .all()
  const scanned = loadScannedPages(
    db,
    documentRows.map((row) => row.id),
  )
  const estimateRows = currentEstimates(db, [id])
  const report = loadActiveReports(db, [id]).get(id) ?? null
  const latest = latestAnalysis(db, id)
  const latestDone = latest?.status === 'done' ? latest : latestAnalysis(db, id, 'done')
  const currentDone = db
    .select(analysisColumns)
    .from(analyses)
    .where(and(eq(analyses.edictId, id), inArray(analyses.id, latestCurrentAnalysisIds(db))))
    .get()
  const user = db.select().from(userState).where(eq(userState.caseKey, edict.caseKey)).get()
  const { row, areaCandidates } = buildListingRow(
    edict,
    {
      starred: user?.starred ?? false,
      hidden: user?.hidden ?? false,
      hasLanggutachten: documentRows.some(
        (document) => document.kind === 'langgutachten' && document.removedAt === null,
      ),
      analysisStatus: latest?.status ?? null,
      analysisStale: latestDone !== undefined && currentDone === undefined,
      finished: currentDone === undefined ? null : toFinishedAnalysis(currentDone),
      estimates: estimateRows,
      location: loadLocations(db, [id]).get(id) ?? null,
    },
    readSettings(db).priceBasis,
  )
  const decider = caseDecider(db, edict)
  return {
    ...row,
    // The header shows the case's status, as the list row does, and the Meistbot
    // of the sale that decided it. The rest is this edict's.
    status: decider.status,
    noticeType: decider.noticeType,
    vadiumEur: edict.vadiumEur,
    meistbotEur: edict.meistbotEur ?? decider.meistbotEur,
    zubehoer: edict.zubehoer,
    objektgroesseRaw: edict.objektgroesseRaw,
    grundbuch: edict.grundbuch,
    ez: edict.ez,
    auctionPlace: edict.auctionPlace,
    viewing: edict.viewing,
    remarks: edict.remarks,
    rawLabels: edict.rawLabels,
    kurzgutachten: toKurzgutachtenFacts(edict.kurzgutachten),
    insolvency: toInsolvencyFacts(edict.insolvency),
    documents: documentRows.map((document) =>
      toDocumentInfo(document, scanned.get(document.id) ?? []),
    ),
    estimates: estimateRows.map(toAreaEstimate),
    areaCandidates,
    related: loadRelated(db, edict),
    analysis: latest === undefined ? null : toAnalysisRecord(latest, report),
    notes: user?.notes ?? '',
    firstSeenAt: edict.firstSeenAt,
    lastSeenAt: edict.lastSeenAt,
  }
}

/**
 * The edict that decides the status of `edict`'s case, by the rule of the list
 * rows. When the site lists no edict of the case, the opened edict decides.
 */
function caseDecider(db: AppDatabase, edict: EdictRow): CaseEdict & Pick<EdictRow, 'meistbotEur'> {
  const [first, ...others] = db
    .select({
      id: edicts.id,
      noticeType: edicts.noticeType,
      status: edicts.status,
      publishedAt: edicts.publishedAt,
      auctionAt: edicts.auctionAt,
      meistbotEur: edicts.meistbotEur,
    })
    .from(edicts)
    .where(and(eq(edicts.caseKey, edict.caseKey), isNull(edicts.removedAt)))
    .all()
  return first === undefined ? edict : pickCaseEdicts([first, ...others]).decider
}

/** Pages without a text layer, by document ID, for `DocumentInfo.scannedPages`. */
export function loadScannedPages(
  db: AppDatabase,
  documentIds: readonly number[],
): Map<number, number[]> {
  const pages = new Map<number, number[]>()
  if (documentIds.length === 0) return pages
  const rows = db
    .select({ documentId: documentPages.documentId, pageNumber: documentPages.pageNumber })
    .from(documentPages)
    .where(
      and(inArray(documentPages.documentId, [...documentIds]), eq(documentPages.hasText, false)),
    )
    .orderBy(asc(documentPages.pageNumber))
    .all()
  for (const row of rows) {
    const group = pages.get(row.documentId)
    if (group) group.push(row.pageNumber)
    else pages.set(row.documentId, [row.pageNumber])
  }
  return pages
}

function loadListingRows(
  db: AppDatabase,
  scope: readonly Bundesland[],
  enabledSources: readonly EdictSource[],
  basis: PriceBasis,
  options: ListingSnapshotOptions = {},
): ListingRow[] {
  if (!options.allScopes && (scope.length === 0 || enabledSources.length === 0)) return []
  const rows = db
    .select({ ...listingColumns, starred: userState.starred, hidden: userState.hidden })
    .from(edicts)
    .leftJoin(userState, eq(userState.caseKey, edicts.caseKey))
    .where(
      and(
        options.allScopes ? undefined : inArray(edicts.bundesland, [...scope]),
        options.allScopes ? undefined : inArray(edicts.source, [...enabledSources]),
        options.includeRemoved
          ? undefined
          : or(isNull(edicts.removedAt), eq(userState.starred, true), ne(userState.notes, '')),
      ),
    )
    .all()
  if (!options.allScopes && !options.includeRemoved) {
    const previews = visiblePreviews(db, scope, enabledSources)
    if (previews.length > 0) {
      const saved = new Set(rows.map((row) => row.id))
      for (const preview of previews) {
        if (!saved.has(preview.id)) rows.push({ ...preview, starred: null, hidden: null })
      }
    }
  }
  if (rows.length === 0) return []
  type CaseRow = (typeof rows)[number]
  const cases = new Map<string, [CaseRow, ...CaseRow[]]>()
  for (const edict of rows) {
    const group = cases.get(edict.caseKey)
    if (group === undefined) cases.set(edict.caseKey, [edict])
    else group.push(edict)
  }
  const selected = [...cases.values()].map((group) => {
    const [first, ...others] = group.filter((edict) => edict.removedAt === null)
    return pickCaseEdicts(first === undefined ? group : [first, ...others])
  })
  const ids = selected.map(({ representative }) => representative.id)
  const reports = new Set(
    db
      .selectDistinct({ edictId: documents.edictId })
      .from(documents)
      .where(
        and(
          inArray(documents.edictId, ids),
          eq(documents.kind, 'langgutachten'),
          isNull(documents.removedAt),
        ),
      )
      .all()
      .map((row) => row.edictId),
  )
  const withFinished = new Set(
    db
      .selectDistinct({ edictId: analyses.edictId })
      .from(analyses)
      .where(and(inArray(analyses.edictId, ids), eq(analyses.status, 'done')))
      .all()
      .map((analysis) => analysis.edictId),
  )
  const estimates = new Map<string, AreaEstimateRow[]>()
  for (const estimate of currentEstimates(db, ids)) {
    estimates.set(estimate.edictId, [...(estimates.get(estimate.edictId) ?? []), estimate])
  }
  const statuses = new Map(
    db
      .select({ edictId: analyses.edictId, status: analyses.status })
      .from(analyses)
      .where(and(inArray(analyses.edictId, ids), inArray(analyses.id, latestAnalysisIds(db))))
      .all()
      .map((analysis) => [analysis.edictId, analysis.status]),
  )
  const finished = new Map(
    db
      .select({
        edictId: analyses.edictId,
        result: analyses.result,
        evidence: analyses.evidence,
        documentIds: analyses.documentIds,
      })
      .from(analyses)
      .where(
        and(inArray(analyses.edictId, ids), inArray(analyses.id, latestCurrentAnalysisIds(db))),
      )
      .all()
      .map((analysis) => [analysis.edictId, toFinishedAnalysis(analysis)]),
  )
  const locations = loadLocations(db, ids)
  return selected.map(({ representative: edict, decider }) => {
    const sources = {
      starred: edict.starred ?? false,
      hidden: edict.hidden ?? false,
      hasLanggutachten: reports.has(edict.id),
      analysisStatus: statuses.get(edict.id) ?? null,
      analysisStale: withFinished.has(edict.id) && !finished.has(edict.id),
      finished: finished.get(edict.id) ?? null,
      estimates: estimates.get(edict.id) ?? [],
      location: locations.get(edict.id) ?? null,
    }
    const { row } = buildListingRow(edict, sources, basis)
    return { ...row, status: decider.status, noticeType: decider.noticeType }
  })
}

/** Local values may contribute only while their report and byte identity are current. */
function currentEstimates(db: AppDatabase, edictIds: readonly string[]): AreaEstimateRow[] {
  if (edictIds.length === 0) return []
  return db
    .select({ estimate: areaEstimates })
    .from(areaEstimates)
    .innerJoin(
      documents,
      and(
        eq(documents.id, areaEstimates.documentId),
        eq(documents.edictId, areaEstimates.edictId),
        inArray(documents.id, activeReportIds(db)),
        eq(documents.sha256, areaEstimates.documentSha256),
      ),
    )
    .where(inArray(areaEstimates.edictId, [...edictIds]))
    .orderBy(asc(areaEstimates.id))
    .all()
    .map(({ estimate }) => estimate)
}

/** Positions the geocoder found, by edict ID; edicts it looked up without a hit are left out. */
function loadLocations(db: AppDatabase, edictIds: readonly string[]): Map<string, ListingLocation> {
  const found = new Map<string, ListingLocation>()
  if (edictIds.length === 0) return found
  const rows = db
    .select({
      edictId: edictLocations.edictId,
      lat: edictLocations.lat,
      lng: edictLocations.lng,
      precision: edictLocations.precision,
    })
    .from(edictLocations)
    .where(and(inArray(edictLocations.edictId, [...edictIds]), isNotNull(edictLocations.lat)))
    .all()
  for (const row of rows) {
    if (row.lat === null || row.lng === null || row.precision === null) continue
    found.set(row.edictId, { lat: row.lat, lng: row.lng, precision: row.precision })
  }
  return found
}

/** Notices of a case whose auction is still ahead or was moved or called off. */
const AUCTION_STAGE: ReadonlySet<NoticeType> = new Set<NoticeType>([
  'versteigerung',
  'schriftliche_anbote',
  'verschiebung',
  'entfall',
])

type CaseEdict = Pick<ListingEdict, 'id' | 'noticeType' | 'status' | 'publishedAt' | 'auctionAt'>

/**
 * The edicts that stand for a case. A sold or closed notice decides the status
 * unless an auction-stage notice was published after it; closed outranks sold.
 * Otherwise the newest auction-stage notice decides. Numbers, documents and
 * analyses come from the representative: the newest auction-stage edict, or
 * the newest edict when the case has none.
 */
function pickCaseEdicts<T extends CaseEdict>(
  group: readonly [T, ...T[]],
): { representative: T; decider: T } {
  const [first, ...others] = group
  const latest = others.reduce((best, edict) => (compareAge(edict, best) > 0 ? edict : best), first)
  const representative = newest(group.filter((edict) => AUCTION_STAGE.has(edict.noticeType)))
  const standing = group.filter(
    (edict) =>
      (edict.status === 'sold' || edict.status === 'closed') &&
      !group.some((later) => AUCTION_STAGE.has(later.noticeType) && publishedAfter(later, edict)),
  )
  const final = newest(standing.filter((edict) => edict.status === 'closed')) ?? newest(standing)
  return {
    representative: representative ?? latest,
    decider: final ?? representative ?? latest,
  }
}

function newest<T extends CaseEdict>(candidates: readonly T[]): T | undefined {
  let best: T | undefined
  for (const candidate of candidates) {
    if (best === undefined || compareAge(candidate, best) > 0) best = candidate
  }
  return best
}

/** Positive when `a` is newer: by publication date, then auction date, then ID. */
function compareAge(a: CaseEdict, b: CaseEdict): number {
  const byPublished = compareText(a.publishedAt, b.publishedAt)
  if (byPublished !== 0) return byPublished
  const byAuction = compareText(a.auctionAt, b.auctionAt)
  return byAuction !== 0 ? byAuction : compareText(a.id, b.id)
}

/** Compares site dates or IDs as text; a missing value counts as oldest. */
function compareText(a: string | null, b: string | null): number {
  if (a === b) return 0
  if (a === null) return -1
  if (b === null) return 1
  return a < b ? -1 : 1
}

/** Published on a later day; an edict without a date is never later. */
function publishedAfter(a: CaseEdict, b: CaseEdict): boolean {
  return a.publishedAt !== null && b.publishedAt !== null && a.publishedAt > b.publishedAt
}

/** Subquery: the newest analysis ID per edict. */
function latestAnalysisIds(db: AppDatabase) {
  return db
    .select({ id: max(analyses.id) })
    .from(analyses)
    .groupBy(analyses.edictId)
}

function latestAnalysis(
  db: AppDatabase,
  edictId: string,
  status?: 'done',
): AnalysisRow | undefined {
  return db
    .select(analysisColumns)
    .from(analyses)
    .where(
      and(
        eq(analyses.edictId, edictId),
        status === undefined ? undefined : eq(analyses.status, status),
      ),
    )
    .orderBy(desc(analyses.id))
    .limit(1)
    .get()
}

/** Stored edicts of the same case or from the page's "Alle Edikte zum Fall" chain. */
function loadRelated(db: AppDatabase, edict: EdictRow): RelatedEdict[] {
  const sameCase = eq(edicts.caseKey, edict.caseKey)
  const linked =
    edict.relatedIds.length > 0 ? or(sameCase, inArray(edicts.id, edict.relatedIds)) : sameCase
  return db
    .select({
      id: edicts.id,
      noticeType: edicts.noticeType,
      status: edicts.status,
      publishedAt: edicts.publishedAt,
      auctionAt: edicts.auctionAt,
      url: edicts.url,
    })
    .from(edicts)
    .where(and(ne(edicts.id, edict.id), linked))
    .orderBy(asc(edicts.publishedAt), asc(edicts.id))
    .all()
}
