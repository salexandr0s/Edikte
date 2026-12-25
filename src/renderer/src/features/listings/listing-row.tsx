import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import { priceForBasis } from '@shared/area'
import type { ListingRow } from '@shared/domain'
import type { AnalysisStatus, ListingStatus, PriceBasis, RiskLevel } from '@shared/enums'
import { bezirkName } from '@shared/wien-bezirke'
import { Badge, type BadgeVariant } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import {
  EyeIcon,
  EyeOffIcon,
  HomeIcon,
  BuildingsIcon,
  MapPinIcon,
  StarIcon,
} from '../../components/ui/icons'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/ui/tooltip'
import { cx } from '../../lib/cx'
import { useFormat } from '../../lib/format'
import { publishedPrice } from '../../lib/published-price'

// table.v1: numbers right-aligned. The last row leaves its border to the frame.
const CELL = 'border-b border-border py-3 align-middle group-last/row:border-b-0 short:py-1.5'

/**
 * Horizontal cell padding. table.v1 asks for 16px; below 1280px the columns
 * give 4px a side back to the property column, whose titles otherwise break
 * mid-word at the minimum window width.
 */
export const CELL_X = 'px-2 lg:px-3 xl:px-4'

export const STATUS_VARIANT: Readonly<Record<ListingStatus, BadgeVariant>> = {
  upcoming: 'primary',
  postponed: 'warning',
  on_offer: 'primary',
  cancelled: 'danger',
  sold: 'default',
  closed: 'outline',
}

export const RISK_VARIANT: Readonly<Record<RiskLevel, BadgeVariant>> = {
  low: 'success',
  medium: 'warning',
  high: 'danger',
}

const ANALYSIS_VARIANT: Readonly<Record<Exclude<AnalysisStatus, 'done'>, BadgeVariant>> = {
  queued: 'default',
  running: 'primary',
  failed: 'danger',
  cancelled: 'outline',
}

interface ListingTableRowProps {
  row: ListingRow
  columnPriceBasis: PriceBasis
  publicationDates: boolean
  /** From the latest analysis event when there is one, else from the row. */
  analysisStatus: AnalysisStatus | null
  onOpen: (row: ListingRow) => void
  onStar: (row: ListingRow) => void
  onToggleHidden: (row: ListingRow) => void
}

export const ListingTableRow = memo(function ListingTableRow({
  row,
  columnPriceBasis,
  publicationDates,
  analysisStatus,
  onOpen,
  onStar,
  onToggleHidden,
}: ListingTableRowProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const notStated = t('common.notStated')
  const otherBasis = row.priceBasis === 'schaetzwert' ? 'geringstes_gebot' : 'schaetzwert'
  const price = publishedPrice(row)
  const otherPrice = priceForBasis(otherBasis, row)
  const districtName = row.bezirk === null ? null : bezirkName(row.bezirk)
  const district =
    row.bezirk !== null && districtName !== null
      ? t('bezirk.full', { number: row.bezirk, name: districtName })
      : null
  const address = addressLine(row, district)
  const propertyType = t(`propertyType.${row.propertyType}`)
  const TypeIcon =
    row.propertyType === 'house'
      ? HomeIcon
      : row.propertyType === 'land' || row.propertyType === 'agricultural'
        ? MapPinIcon
        : BuildingsIcon
  const auctionTime = row.auctionAt === null ? null : format.localTime(row.auctionAt)
  const place = address === null ? propertyType : `${propertyType} · ${address}`
  const hideLabel = row.hidden
    ? t('listings.row.unhide', { title: row.title })
    : t('listings.row.hide', { title: row.title })

  return (
    <tr
      className={cx(
        'group/row transition-colors duration-120 hover:bg-accent-soft/60 focus-within:bg-accent-soft/60',
        row.hidden && 'opacity-70',
      )}
    >
      <td className={cx(CELL, 'px-1')}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-pressed={row.starred}
          aria-label={t('listings.row.star', { title: row.title })}
          title={t('listings.columns.star')}
          onClick={() => onStar(row)}
        >
          <StarIcon
            filled={row.starred}
            className={
              row.starred ? 'text-warning-text' : 'text-control group-hover/row:text-fg-muted'
            }
          />
        </Button>
      </td>
      <td className={cx(CELL, CELL_X, 'min-w-36')}>
        <div className="flex items-center gap-3">
          <span
            className={cx(
              'hidden size-10 shrink-0 items-center justify-center rounded-md xl:flex',
              TypeIcon === MapPinIcon
                ? 'bg-success-subtle text-success-subtle-fg'
                : 'bg-accent-soft text-accent-text',
            )}
          >
            <TypeIcon className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col items-start gap-1">
            <button
              type="button"
              // The shell returns focus here when the user comes back from the listing.
              data-listing-link={row.id}
              onClick={() => onOpen(row)}
              title={row.title}
              // Titles come from the site in German; long compounds break with hyphens.
              lang="de"
              className={cx(
                'line-clamp-2 rounded-sm text-left font-semibold wrap-anywhere hyphens-auto transition-colors duration-120 hover:text-accent-text',
                row.hidden ? 'text-fg-muted' : 'text-fg',
              )}
            >
              {row.title}
            </button>
            <span title={place} className="line-clamp-2 text-xs wrap-anywhere text-fg-muted">
              {place}
            </span>
            {(row.hidden || row.removedAt !== null) && (
              <span className="mt-1 flex flex-wrap gap-1">
                {row.hidden && (
                  <Badge size="sm" variant="outline">
                    {t('listings.row.hidden')}
                  </Badge>
                )}
                {row.removedAt !== null && <Badge size="sm">{t('listings.row.removed')}</Badge>}
              </span>
            )}
          </div>
        </div>
      </td>
      <td className={cx(CELL, CELL_X)}>
        <div className="flex flex-col items-start gap-1">
          {publicationDates || row.source === 'insolvency_sale' ? (
            row.publishedAt === null ? (
              <Missing label={notStated} />
            ) : (
              <time dateTime={row.publishedAt} className="tabular-nums">
                {publicationDates
                  ? format.localDate(row.publishedAt)
                  : t('listings.row.published', { date: format.localDate(row.publishedAt) })}
              </time>
            )
          ) : row.auctionAt === null ? (
            <Missing label={notStated} />
          ) : (
            <span className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
              <span className="whitespace-nowrap">
                {format.localDate(row.auctionAt.slice(0, 10))}
              </span>
              {auctionTime !== null && <span className="text-xs text-fg-muted">{auctionTime}</span>}
            </span>
          )}
          <Badge
            size="sm"
            variant={STATUS_VARIANT[row.status]}
            title={t(`noticeType.${row.noticeType}`)}
          >
            {t(`listingStatus.${row.status}`)}
          </Badge>
          {row.noticeType !== 'versteigerung' && (
            <span className="text-xs text-fg-muted">{t(`noticeType.${row.noticeType}`)}</span>
          )}
        </div>
      </td>
      <td className={cx(CELL, CELL_X, 'text-right')}>
        <div className="flex flex-col items-end gap-0.5">
          {price === null ? (
            <span className="text-xs text-fg-muted">{notStated}</span>
          ) : (
            <span className="font-semibold whitespace-nowrap tabular-nums">
              {format.eur(price.amount)}
            </span>
          )}
          {price !== null && price.basis !== columnPriceBasis && (
            <span className="text-xs text-fg-muted">{t(`priceBasis.${price.basis}`)}</span>
          )}
          {row.source === 'court_auction' &&
            price?.basis === row.priceBasis &&
            otherPrice !== null && (
              <span className="text-xs text-fg-muted">
                {t(`listings.row.otherPrice.${otherBasis}`, { value: format.eur(otherPrice) })}
              </span>
            )}
        </div>
      </td>
      <td className={cx(CELL, CELL_X, 'text-right')}>
        {row.area === null ? (
          <Missing label={notStated} />
        ) : (
          <div className="flex flex-col items-end gap-0.5">
            <span className="whitespace-nowrap tabular-nums">{format.sqm(row.area.sqm)}</span>
            <span className="text-xs whitespace-nowrap text-fg-muted">
              {t(`listings.row.areaKind.${row.area.kind}`)}
            </span>
            <span className="text-xs whitespace-nowrap text-fg-muted">
              {t('listings.row.areaSource', { source: t(`areaSource.${row.area.source}`) })}
            </span>
          </div>
        )}
      </td>
      <td className={cx(CELL, CELL_X, 'text-right')}>
        <PricePerSqm row={row} />
      </td>
      <td className={cx(CELL, CELL_X)}>
        <div className="flex flex-col items-start gap-1">
          {row.analysisStale && (
            <Badge size="sm" variant="warning" title={t('listings.row.analysisStaleHint')}>
              {t('listings.row.analysisStale')}
            </Badge>
          )}
          {(!row.analysisStale || (analysisStatus !== null && analysisStatus !== 'done')) && (
            <AnalysisBadge status={analysisStatus} risk={row.riskLevel} />
          )}
        </div>
      </td>
      <td className={cx(CELL, 'px-1')}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={hideLabel}
          title={hideLabel}
          onClick={() => onToggleHidden(row)}
          // Appears when the pointer is on the row or the button has focus; stays for hidden rows.
          className={cx(
            'text-fg-muted transition-opacity duration-120 group-hover/row:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100',
            !row.hidden && 'opacity-0',
          )}
        >
          {row.hidden ? <EyeIcon /> : <EyeOffIcon />}
        </Button>
      </td>
    </tr>
  )
})

/** €/m², with the reasons in a tooltip when it is approximate. Focus opens it too. */
function PricePerSqm({ row }: { row: ListingRow }) {
  const { t } = useTranslation()
  const format = useFormat()
  if (row.pricePerSqm === null) return <Missing label={t('common.notStated')} />
  const value = format.eurPerSqm(row.pricePerSqm)
  if (row.approximate.length === 0) {
    return (
      <span className="font-semibold whitespace-nowrap text-accent-text tabular-nums">{value}</span>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="rounded-sm font-semibold whitespace-nowrap text-accent-text tabular-nums underline decoration-fg-muted/60 decoration-dotted underline-offset-4"
        >
          {t('listings.row.approximateValue', { value })}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" align="end" className="max-w-64">
        <p className="font-medium">{t('listings.row.approximate')}</p>
        <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4 opacity-90">
          {row.approximate.map((reason) => (
            <li key={reason}>{t(`approximate.${reason}`)}</li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  )
}

export function AnalysisBadge({
  status,
  risk,
}: {
  status: AnalysisStatus | null
  risk: RiskLevel | null
}) {
  const { t } = useTranslation()
  if (status === null) return <Missing label={t('listings.row.notAnalyzed')} />
  if (status === 'done') {
    return risk === null ? (
      <Badge size="sm" variant="success">
        {t('analysisStatus.done')}
      </Badge>
    ) : (
      <Badge size="sm" variant={RISK_VARIANT[risk]}>
        {t('listings.row.risk', { level: t(`riskLevel.${risk}`) })}
      </Badge>
    )
  }
  return (
    <Badge size="sm" variant={ANALYSIS_VARIANT[status]} dot={status === 'running'}>
      {t(`analysisStatus.${status}`)}
    </Badge>
  )
}

/** A dash on screen; screen readers hear why the cell is empty. */
function Missing({ label }: { label: string }) {
  return (
    <span className="text-fg-muted">
      <span aria-hidden="true">–</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** Street, then postcode and town, or the district when the site named no town. */
export function addressLine(row: ListingRow, district: string | null): string | null {
  const place = [row.plz, row.city].filter((part) => part !== null && part !== '').join(' ')
  const parts = [row.street, place === '' ? district : place].filter(
    (part): part is string => part !== null && part !== '',
  )
  return parts.length === 0 ? null : parts.join(', ')
}
