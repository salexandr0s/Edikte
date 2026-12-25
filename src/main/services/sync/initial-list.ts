import { statusFor } from '@shared/edikte-codes'
import { AppError } from '@shared/errors'
import { bezirkFromPlz } from '@shared/wien-bezirke'
import type { AppDatabase } from '../../db/client'
import type { ListingPreview } from '../../db/listing-previews'
import type { ListingEdict } from '../../db/records'
import { saveOpenedNotice } from '../../db/sync-store'
import { buildEdictRecord } from '../../scraper/edict-record'
import type { ParsedDetail } from '../../scraper/detail'
import { insolvencyPublicUrl } from '../../scraper/insolvency/api'
import { buildInsolvencyRecord } from '../../scraper/insolvency/edict-record'
import type { InsolvencyDetail } from '../../scraper/insolvency/detail'
import type { RegionHint } from '../../scraper/insolvency/site'
import type { InsolvencySearchRow } from '../../scraper/insolvency/search'
import { propertyTypeFor } from '../../scraper/object-title'
import type { SearchRow } from '../../scraper/search'
import { categoryCodesFor } from '../../scraper/site-text'
import type { SiteRun, SyncListing, SyncRow, SyncSite } from '../../scraper/sync-site'

export function auctionListing(row: SearchRow, page?: ParsedDetail): ListingEdict {
  if (page) return buildEdictRecord({ id: row.id, row, detail: page, fetchedAt: '' })
  const title = row.title ?? row.categoryLabel ?? row.noticeText
  return {
    id: row.id,
    source: 'court_auction',
    caseKey: 'edict:' + row.id,
    url: row.url,
    status: statusFor('court_auction', row.noticeType),
    noticeType: row.noticeType,
    title,
    categoryLabel: row.categoryLabel,
    categoryCodes: row.categoryCodes,
    propertyType: propertyTypeFor(row.categoryCodes, title),
    street: row.street,
    plz: row.plz,
    city: row.city,
    bundesland: row.bundesland,
    bezirk: bezirkFromPlz(row.plz),
    court: null,
    caseNumber: null,
    auctionAt: null,
    publishedAt: null,
    schaetzwertEur: null,
    geringstesGebotEur: null,
    objektgroesseSqm: null,
    grundstuecksgroesseSqm: null,
    removedAt: null,
  }
}

export function offerListing(regions: Map<string, RegionHint>) {
  return (row: InsolvencySearchRow, page?: InsolvencyDetail): ListingEdict | null => {
    if (page) return buildInsolvencyRecord({ row, detail: page, fetchedAt: '' })
    const region = regions.get(row.id)?.bundesland
    if (!row.summary || !region || region === 'abroad') return null
    const { title, address } = row.summary
    const match = /^(?:(.*),\s*)?(\d{4})\s+([^,]+),\s*Österreich$/iu.exec(address)
    const plz = match?.[2] ?? null
    const codes = categoryCodesFor(title)
    return {
      id: row.id,
      source: 'insolvency_sale',
      caseKey: 'insolvency:' + row.recordNumber,
      url: insolvencyPublicUrl(row.recordNumber),
      status: 'on_offer',
      noticeType: 'other',
      title,
      categoryLabel: title,
      categoryCodes: codes,
      propertyType: propertyTypeFor(codes, title),
      street: match?.[1] ?? null,
      plz,
      city: match?.[3] ?? null,
      bundesland: region,
      bezirk: bezirkFromPlz(plz),
      court: row.court,
      caseNumber: row.caseNumber,
      auctionAt: null,
      publishedAt: row.publishedAt,
      schaetzwertEur: null,
      geringstesGebotEur: null,
      objektgroesseSqm: null,
      grundstuecksgroesseSqm: null,
      removedAt: null,
    }
  }
}

/** Index entries stay in memory while this source runs. Sharing the promise
 * lets a user jump directly to any result without waiting for the queue of
 * background work or asking the site for the same page twice. */
export function showInitialList<Row extends SyncRow, Page>(
  db: AppDatabase,
  entries: Map<string, ListingPreview>,
  site: SyncSite<Row, Page>,
  run: SiteRun,
  listing: SyncListing<Row>,
  describe: (row: Row, page?: Page) => ListingEdict | null,
  refresh: (ids: string[]) => void,
): void {
  const read = site.readPage
  const pages = new Map<string, Promise<Page>>()
  const updated: string[] = []
  const show = (row: Row, page?: Page) => {
    if (run.state.known.has(row.id)) return
    const item = describe(row, page)
    if (!item || item.bundesland === null || !run.scope.includes(item.bundesland)) {
      entries.delete(row.id)
      return
    }
    const existing = entries.get(row.id)
    if (existing) {
      existing.listing = item
      return
    }
    const open = async () => {
      const detail = await site.readPage(run, row)
      if (site.inScope && !site.inScope(run, row, detail))
        throw new AppError('not_found', 'Outside the selected region')
      // An on-demand report is separate from the current sync progress.
      const [write] = await site.finish({ ...run, report: () => {} }, [{ row, page: detail }])
      if (!write || run.signal?.aborted) throw new AppError('cancelled', 'Sync cancelled')
      const key = saveOpenedNotice(db, write)
      entries.delete(row.id)
      refresh([row.id])
      return key
    }
    let opening: Promise<string> | undefined
    entries.set(row.id, {
      listing: item,
      open: () =>
        (opening ??= open().finally(() => {
          opening = undefined
        })),
    })
  }
  for (const row of listing.rows.values()) show(row)
  if (entries.size > 0) refresh([...entries.keys()])
  site.readPage = (context, row) => {
    let ready = pages.get(row.id)
    if (!ready) {
      ready = read(context, row)
        .then((page) => {
          const isNew = !entries.has(row.id)
          show(row, page)
          if (!isNew || entries.has(row.id)) updated.push(row.id)
          if ((isNew && entries.has(row.id)) || updated.length >= 10) {
            refresh(updated.splice(0))
          }
          return page
        })
        .catch((error: unknown) => {
          pages.delete(row.id)
          throw error
        })
      pages.set(row.id, ready)
    }
    return ready
  }
}
