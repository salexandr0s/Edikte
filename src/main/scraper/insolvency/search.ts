import { insolvencyEdictId } from '@shared/edict-id'
import { AppError } from '@shared/errors'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import {
  IndexEntrySchema,
  InsolvencySearchEnvelopeSchema,
  InsolvencySearchRowSchema,
  publishedText,
  withIssueFields,
} from './api'

export interface InsolvencySearchRow {
  recordNumber: number
  /** Stored edict ID, `mv-<record number>`. */
  id: string
  /** Vienna date, "YYYY-MM-DD". */
  publishedAt: string
  /** Date of the last change; null for a record that was never changed. */
  updatedAt: string | null
  caseNumber: string | null
  /** Court as the list names it, without its code. */
  court: string | null
  /** Display fields from the property index, never the debtor section. */
  summary: { title: string; address: string; fingerprint: string } | null
  /** Recheck a cached notice even if the directory kept the same date. */
  verifyDetail?: boolean
}

const PreviewFields = z.object({
  primaryInfos: z.object({
    values: z.tuple([
      z.object({ info: z.string().trim().min(1) }),
      z.object({ info: z.string().trim().min(1) }),
    ]),
  }),
})

/** Match only this exact published version. Even a same-day edit to the
 * address invalidates the region lookup. No address goes into the cache. */
function summaryFor(
  candidate: unknown,
  id: number,
  published: string,
  updated: string | null,
): InsolvencySearchRow['summary'] {
  const parsed = PreviewFields.safeParse(candidate)
  if (!parsed.success) return null
  const [first, second] = parsed.data.primaryInfos.values
  const address = second.info
  if (!address.includes(', ')) return null
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([id, published, updated, first.info, address]))
    .digest('base64url')
  return { title: first.info, address, fingerprint }
}

export interface InsolvencySearchPage {
  /** Includes unrelated notices, for detecting missing or repeated pages. */
  entryIds: number[]
  rows: InsolvencySearchRow[]
  /** Matches the API reports for the whole search, over all pages. */
  total: number
  /**
   * The API's `incompleteResult`. What `total` counts in that case is not
   * known, so such a list must not be taken for a complete one.
   */
  incomplete: boolean
  page: number
  pageSize: number
  /** Why each unreadable row was left out. */
  skipped: string[]
}

/**
 * Reads one page of the JustizOnline search. Each row is checked on its own:
 * an unreadable row is left out and noted in `skipped`, so the caller can see
 * that it got fewer rows than the page held.
 */
export function parseInsolvencySearchPage(json: unknown): InsolvencySearchPage {
  const envelope = InsolvencySearchEnvelopeSchema.safeParse(json)
  if (!envelope.success) {
    throw new AppError(
      'site_changed',
      withIssueFields('The JustizOnline search answer has an unknown layout', envelope.error),
    )
  }
  const { page, pageSize, total, incompleteResult, edikte } = envelope.data
  const rows: InsolvencySearchRow[] = []
  const entryIds: number[] = []
  const skipped: string[] = []
  for (const [index, candidate] of edikte.entries()) {
    const entry = IndexEntrySchema.safeParse(candidate)
    if (!entry.success) {
      skipped.push(withIssueFields(`Index row ${index + 1} could not be read`, entry.error))
      continue
    }
    entryIds.push(entry.data.id)
    if (entry.data.type !== 'MV') continue
    const subtype = entry.data.ediktSubType
    if (subtype === 'Unternehmen(steile)' || subtype === 'Anlage- und Umlaufvermögen') continue
    if (subtype !== 'Liegenschaft') {
      skipped.push(`Index row ${index + 1} has an unknown insolvency category`)
      continue
    }
    const row = InsolvencySearchRowSchema.safeParse(candidate)
    if (!row.success) {
      skipped.push(withIssueFields(`Search row ${index + 1} could not be read`, row.error))
      continue
    }
    rows.push({
      recordNumber: row.data.id,
      id: insolvencyEdictId(row.data.id),
      publishedAt: row.data.publishedAt,
      updatedAt: row.data.updatedAt ?? null,
      caseNumber: publishedText(row.data.aktenzeichen),
      court: publishedText(row.data.publisherInfo),
      summary: summaryFor(candidate, row.data.id, row.data.publishedAt, row.data.updatedAt ?? null),
    })
  }
  return { rows, entryIds, total, incomplete: incompleteResult, page, pageSize, skipped }
}
