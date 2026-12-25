import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { priceForBasis, pricePerSqm } from '@shared/area'
import type { ListingRow } from '@shared/domain'
import { PriceBasisSchema, type PriceBasis } from '@shared/enums'
import type { CollectionItem } from '@shared/notifications'
import { Badge } from '../../components/ui/badge'
import { PropertyDrawing } from '../../components/ui/architecture'
import {
  BookmarkIcon,
  CalendarIcon,
  FitIcon,
  MapPinIcon,
  StarIcon,
} from '../../components/ui/icons'
import { TILE, TILE_INTERACTIVE } from '../../components/ui/tile'
import { cx } from '../../lib/cx'
import { useFormat } from '../../lib/format'
import { publishedPrice } from '../../lib/published-price'
import { ListingStatusBadge } from '../detail/status-badge'
import { AnalysisBadge } from '../listings/listing-row'
import { StarToggle } from '../listings/star-toggle'

interface OpportunityListProps {
  items: readonly CollectionItem[]
  onOpen: (item: CollectionItem) => void
  filterNames?: ReadonlyMap<number, string>
  showBothPrices?: boolean
  historical?: boolean
}

/** Shared previews keep dashboard and collection facts on the same price basis. */
export const OpportunityList = memo(function OpportunityList({
  items,
  onOpen,
  filterNames,
  showBothPrices = false,
  historical = false,
}: OpportunityListProps) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 min-[60rem]:grid-cols-3">
      {items.map((item) => (
        <li
          key={item.discoveryId ?? item.listing.caseKey}
          className="row-span-3 grid min-w-0 grid-rows-subgrid"
        >
          <OpportunityCard
            item={item}
            onOpen={() => onOpen(item)}
            filterNames={filterNames}
            showBothPrices={showBothPrices}
            historical={historical}
          />
        </li>
      ))}
    </ul>
  )
})

function OpportunityCard({
  item,
  onOpen,
  filterNames,
  showBothPrices,
  historical,
}: {
  item: CollectionItem
  onOpen: () => void
  filterNames: ReadonlyMap<number, string> | undefined
  showBothPrices: boolean
  historical: boolean
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const row = item.listing
  const priceBasis = publishedPrice(row)?.basis ?? row.priceBasis
  const current = historical ? item.current : null
  const changedPrices =
    current === null
      ? []
      : PriceBasisSchema.options.filter(
          (basis) => priceForBasis(basis, row) !== priceForBasis(basis, current),
        )
  const address = [row.street, [row.plz, row.city].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ')
  const names = item.filterIds
    .map((id) => filterNames?.get(id))
    .filter((name): name is string => name !== undefined)
  const unavailable = historical && (item.current === null || item.current.removedAt !== null)

  return (
    // The title button stretches over the tile, so the whole tile opens the listing.
    <article
      className={cx(
        TILE,
        TILE_INTERACTIVE,
        'group relative isolate row-span-3 grid min-w-0 grid-rows-subgrid gap-y-0',
      )}
    >
      <div className="flex flex-col justify-between gap-1 rounded-t-lg border-b border-border bg-linear-to-t from-accent-soft to-surface px-4 pt-3 xl:px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <ListingStatusBadge status={row.status} size="sm" />
            <OpportunityAnalysis row={row} />
          </div>
          {historical ? (
            row.starred && (
              <span className="shrink-0 text-warning-text">
                <StarIcon filled />
                <span className="sr-only">{t('collections.starred')}</span>
              </span>
            )
          ) : (
            <StarToggle caseKey={row.caseKey} starred={row.starred} listingTitle={row.title} />
          )}
        </div>
        <div className="flex flex-1 items-end gap-1.5">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 self-center py-3">
            <button
              type="button"
              data-listing-link={item.current?.id ?? row.id}
              onClick={onOpen}
              title={row.title}
              className="rounded-sm text-left text-sm font-semibold leading-snug tracking-tight text-balance wrap-anywhere lg:text-base transition-colors group-hover:text-accent-text after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring xl:text-lg"
            >
              <span lang="de" className="line-clamp-2 hyphens-auto">
                {row.title}
              </span>
            </button>
            <p className="flex items-start gap-1 text-xs wrap-anywhere text-fg-muted xl:text-sm">
              <MapPinIcon className="size-4 xl:mt-0.5" />
              <span>{address || t(`propertyType.${row.propertyType}`)}</span>
            </p>
          </div>
          <PropertyDrawing type={row.propertyType} className="w-1/4 max-w-28 shrink-0 xl:w-[30%]" />
        </div>
      </div>
      <dl className="flex flex-col justify-start gap-3 px-4 py-4 xl:px-5">
        {showBothPrices && row.source === 'court_auction' ? (
          <>
            <PriceFact row={row} basis="schaetzwert" primary />
            <PriceFact row={row} basis="geringstes_gebot" />
          </>
        ) : (
          <PriceFact
            row={row}
            basis={priceBasis}
            showUnitPrice={priceBasis === row.priceBasis}
            primary
          />
        )}
      </dl>
      <div className="mx-4 flex flex-col gap-2 border-t border-border py-3 text-xs text-fg-muted xl:mx-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-fg tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <FitIcon className="text-fg-muted" />
            <span className="sr-only">{t('collections.area')} </span>
            {row.area === null ? t('collections.areaUnknown') : format.sqm(row.area.sqm)}
          </span>
          <OpportunityDate row={row} />
        </div>
        {row.source === 'insolvency_sale' && <p>{t('edictSource.insolvency_sale')}</p>}
        {row.area === null && <p>{t('collections.areaUnverified')}</p>}
        {names.length > 0 && (
          <p className="flex items-start gap-1.5 wrap-anywhere">
            <BookmarkIcon className="size-3.5" />
            <span>{t('collections.matches', { names: names.join(', ') })}</span>
          </p>
        )}
        {unavailable ? (
          <p className="font-medium text-warning-text">{t('collections.unavailable')}</p>
        ) : current !== null && listingChanged(row, current) ? (
          <>
            <p>
              {t('collections.updated')}{' '}
              {t('collections.currentStatus', { status: t(`listingStatus.${current.status}`) })}
            </p>
            {changedPrices.length > 0 && (
              <div>
                <p className="font-medium">{t('collections.currentPrices')}</p>
                <dl>
                  {changedPrices.map((basis) => (
                    <PriceFact key={basis} row={current} basis={basis} showUnitPrice={false} />
                  ))}
                </dl>
              </div>
            )}
          </>
        ) : null}
      </div>
    </article>
  )
}

export function OpportunityAnalysis({ row }: { row: ListingRow }) {
  const { t } = useTranslation()
  if (row.analysisStale) {
    return (
      <Badge variant="warning" size="sm">
        {t('collections.analysisStale')}
      </Badge>
    )
  }
  if (row.analysisStatus === null || (row.analysisStatus === 'done' && !row.hasAnalysis)) {
    return <span className="text-xs text-fg-muted">{t('collections.notAnalyzed')}</span>
  }
  return <AnalysisBadge status={row.analysisStatus} risk={row.riskLevel} />
}

export function OpportunityDate({ row }: { row: ListingRow }) {
  const { t } = useTranslation()
  const format = useFormat()
  const date =
    row.source === 'court_auction' && row.auctionAt !== null
      ? t('collections.auction', { date: format.localDateTime(row.auctionAt) })
      : row.publishedAt !== null
        ? t('collections.published', { date: format.localDate(row.publishedAt) })
        : t('common.notStated')
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      <CalendarIcon className="text-fg-muted" />
      {date}
      <span className="sr-only"> · {t(`edictSource.${row.source}`)}</span>
    </span>
  )
}

interface PriceProps {
  row: ListingRow
  basis: PriceBasis
  showUnitPrice?: boolean
  primary?: boolean
  stacked?: boolean
}

function PriceFact({ row, basis, ...rest }: PriceProps) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-medium text-fg-muted">{t(`priceBasis.${basis}`)}</dt>
      <dd>
        <OpportunityPrice row={row} basis={basis} {...rest} />
      </dd>
    </div>
  )
}

export function OpportunityPrice({
  row,
  basis,
  showUnitPrice = true,
  primary = false,
  stacked = false,
}: PriceProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const price = priceForBasis(basis, row)
  if (price === null) return <span className="text-sm text-fg-muted">{t('common.notStated')}</span>
  const perSqm = showUnitPrice ? pricePerSqm(price, row.area?.sqm ?? null) : null
  return (
    <span
      className={cx(
        'flex tabular-nums',
        stacked ? 'flex-col items-end gap-0.5' : 'flex-wrap items-baseline justify-between gap-x-3',
      )}
    >
      <span
        className={cx(
          'font-semibold',
          primary ? 'text-xl tracking-tight xl:text-2xl' : 'text-base',
        )}
      >
        {format.eur(price)}
      </span>
      {perSqm !== null && (
        <span
          className={cx(
            'font-medium',
            primary ? 'text-sm text-accent-text' : 'text-xs text-fg-muted',
          )}
        >
          {row.approximate.length > 0
            ? t('listings.row.approximateValue', { value: format.eurPerSqm(perSqm) })
            : format.eurPerSqm(perSqm)}
        </span>
      )}
    </span>
  )
}

function listingChanged(snapshot: ListingRow, current: ListingRow): boolean {
  return (
    snapshot.id !== current.id ||
    snapshot.status !== current.status ||
    snapshot.schaetzwertEur !== current.schaetzwertEur ||
    snapshot.geringstesGebotEur !== current.geringstesGebotEur ||
    snapshot.area?.sqm !== current.area?.sqm ||
    snapshot.auctionAt !== current.auctionAt
  )
}
