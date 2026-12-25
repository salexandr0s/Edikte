import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ListingRow } from '@shared/domain'
import type { PriceBasis } from '@shared/enums'
import { ChevronDownIcon, ChevronUpIcon, SortableIcon } from '../../components/ui/icons'
import { cx } from '../../lib/cx'
import { CELL_X, ListingTableRow } from './listing-row'
import {
  currentAnalysisStatus,
  nextSort,
  type AnalysisTracker,
  type ListingSort,
  type SortColumn,
} from './query-helpers'

// table.v1. The header sticks to the top of the shell's scroll container.
// `isolate` on the frame keeps its z-index inside the table, so menus,
// dialogs and toasts still cover it.
const HEADER =
  'sticky top-0 z-(--edk-z-sticky) h-10 border-b border-border bg-bg-muted text-xs font-semibold whitespace-nowrap text-fg-muted'

interface ResultsTableProps {
  labelledBy: string
  rows: ListingRow[]
  sort: ListingSort
  priceBasis: PriceBasis
  tracker: AnalysisTracker
  busy: boolean
  salesOnly: boolean
  onSort: (sort: ListingSort) => void
  onOpen: (row: ListingRow) => void
  onStar: (row: ListingRow) => void
  onToggleHidden: (row: ListingRow) => void
}

export function ResultsTable({
  labelledBy,
  rows,
  sort,
  priceBasis,
  tracker,
  busy,
  salesOnly,
  onSort,
  onOpen,
  onStar,
  onToggleHidden,
}: ResultsTableProps) {
  const { t } = useTranslation()
  const publicationDates = salesOnly || sort.column === 'publishedAt'
  const sortable = (column: SortColumn, label: string, align: 'left' | 'right' = 'left') => (
    <SortHeader column={column} sort={sort} align={align} onSort={onSort}>
      {label}
    </SortHeader>
  )

  return (
    <div className="relative isolate rounded-lg border border-border bg-surface shadow-xs max-[960px]:overflow-x-auto">
      <table
        aria-labelledby={labelledBy}
        aria-busy={busy || undefined}
        className={cx(
          'w-full min-w-[54rem] border-separate border-spacing-0 text-sm transition-opacity duration-160',
          busy && 'opacity-70',
        )}
      >
        <thead>
          <tr>
            <th scope="col" className={cx(HEADER, 'w-10 rounded-tl-lg px-1')}>
              <span className="sr-only">{t('listings.columns.star')}</span>
            </th>
            <th scope="col" className={cx(HEADER, CELL_X, 'text-left')}>
              {t('listings.columns.object')}
            </th>
            {publicationDates
              ? sortable('publishedAt', t('listings.columns.publishedAt'))
              : sortable('auctionAt', t('listings.columns.auctionAt'))}
            {sortable('price', t(`listings.columns.price.${priceBasis}`), 'right')}
            {sortable('area', t('listings.columns.area'), 'right')}
            {sortable('pricePerSqm', t('listings.columns.pricePerSqm'), 'right')}
            <th scope="col" className={cx(HEADER, CELL_X, 'text-left')}>
              {t('listings.columns.analysis')}
            </th>
            <th scope="col" className={cx(HEADER, 'w-10 rounded-tr-lg px-1')}>
              <span className="sr-only">{t('listings.columns.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <ListingTableRow
              key={row.id}
              row={row}
              columnPriceBasis={priceBasis}
              publicationDates={publicationDates}
              analysisStatus={currentAnalysisStatus(row, tracker)}
              onOpen={onOpen}
              onStar={onStar}
              onToggleHidden={onToggleHidden}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface SortHeaderProps {
  column: SortColumn
  sort: ListingSort
  align: 'left' | 'right'
  onSort: (sort: ListingSort) => void
  children: ReactNode
}

/** Clicking the active column flips the direction. */
function SortHeader({ column, sort, align, onSort, children }: SortHeaderProps) {
  const active = sort.column === column
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}
      // The button's own 8px completes the cell padding, so labels line up with the cells.
      className={cx(HEADER, 'px-1 xl:px-2', align === 'right' ? 'text-right' : 'text-left')}
    >
      <button
        type="button"
        onClick={() => onSort(nextSort(sort, column))}
        className={cx(
          'group inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs font-medium transition-colors duration-120 hover:bg-fill-muted hover:text-fg',
          active && 'font-semibold text-accent-text',
          align === 'right' && 'flex-row-reverse',
        )}
      >
        {children}
        {!active && (
          <SortableIcon className="size-3.5 opacity-60 transition-opacity group-hover:opacity-100" />
        )}
        {active && sort.direction === 'asc' && (
          <ChevronUpIcon className="size-3.5 text-accent-text" strokeWidth={2} />
        )}
        {active && sort.direction === 'desc' && (
          <ChevronDownIcon className="size-3.5 text-accent-text" strokeWidth={2} />
        )}
      </button>
    </th>
  )
}
