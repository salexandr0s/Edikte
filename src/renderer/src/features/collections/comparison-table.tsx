import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import type { CollectionItem } from '@shared/notifications'
import { useFormat } from '../../lib/format'
import { ListingStatusBadge } from '../detail/status-badge'
import { StarToggle } from '../listings/star-toggle'
import { OpportunityAnalysis, OpportunityDate, OpportunityPrice } from './opportunity-list'

interface ComparisonTableProps {
  title: string
  items: readonly CollectionItem[]
  onOpen: (item: CollectionItem) => void
}

const HEAD =
  'sticky top-0 z-(--edk-z-sticky) bg-bg-muted px-3 py-3 text-xs font-medium text-fg-muted border-b border-border'

/** One row per current result. Separate columns keep the two price bases comparable. */
export const ComparisonTable = memo(function ComparisonTable({
  title,
  items,
  onOpen,
}: ComparisonTableProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const auctions = items.some(({ listing }) => listing.source === 'court_auction')
  return (
    <div className="relative isolate rounded-lg border border-border bg-surface shadow-xs max-[960px]:overflow-x-auto">
      <table
        aria-label={title}
        className="w-full min-w-[54rem] border-separate border-spacing-0 text-left text-sm"
      >
        <thead>
          <tr>
            <th className={HEAD + ' rounded-tl-lg'} scope="col">
              <span className="sr-only">{t('listings.columns.star')}</span>
            </th>
            <th className={HEAD} scope="col">
              {t('listings.columns.object')}
            </th>
            <th className={HEAD} scope="col">
              {t('collections.date')}
            </th>
            <th className={HEAD + ' text-right'} scope="col">
              {t('priceBasis.schaetzwert')}
            </th>
            {auctions && (
              <th className={HEAD + ' text-right'} scope="col">
                {t('priceBasis.geringstes_gebot')}
              </th>
            )}
            <th className={HEAD + ' text-right'} scope="col">
              {t('collections.area')}
            </th>
            <th className={HEAD + ' rounded-tr-lg'} scope="col">
              {t('listings.columns.analysis')}
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const row = item.listing
            const address = [row.street, [row.plz, row.city].filter(Boolean).join(' ')]
              .filter(Boolean)
              .join(', ')
            return (
              <tr
                key={row.id}
                className="transition-colors hover:bg-accent-soft/60 focus-within:bg-accent-soft/60 [&>td]:border-border [&>td]:px-3 [&>td]:py-4 short:[&>td]:py-2.5 [&:not(:last-child)>td]:border-b"
              >
                <td className="w-12">
                  <StarToggle
                    caseKey={row.caseKey}
                    starred={row.starred}
                    listingTitle={row.title}
                  />
                </td>
                <td className="w-1/4 min-w-40">
                  <button
                    type="button"
                    className="rounded-sm text-left font-semibold wrap-anywhere hover:text-accent-text"
                    lang="de"
                    data-listing-link={item.current?.id ?? row.id}
                    onClick={() => onOpen(item)}
                  >
                    {row.title}
                  </button>
                  <p className="mt-1 text-xs text-fg-muted wrap-anywhere">
                    {address || t(`propertyType.${row.propertyType}`)}
                  </p>
                </td>
                <td>
                  <div className="flex flex-col items-start gap-1.5 text-xs">
                    <OpportunityDate row={row} />
                    <ListingStatusBadge status={row.status} size="sm" />
                  </div>
                </td>
                <td className="text-right">
                  <OpportunityPrice stacked row={row} basis="schaetzwert" />
                </td>
                {auctions && (
                  <td className="text-right">
                    {row.source === 'court_auction' ? (
                      <OpportunityPrice stacked row={row} basis="geringstes_gebot" />
                    ) : (
                      <span className="text-xs text-fg-muted">{t('collections.noBid')}</span>
                    )}
                  </td>
                )}
                <td className="text-right whitespace-nowrap tabular-nums">
                  {row.area ? format.sqm(row.area.sqm) : t('common.notStated')}
                </td>
                <td>
                  <OpportunityAnalysis row={row} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
})
