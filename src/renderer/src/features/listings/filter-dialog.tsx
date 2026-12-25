import { useId, useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ListingQuery } from '@shared/domain'
import {
  BundeslandSchema,
  ListingStatusSchema,
  PriceBasisSchema,
  PropertyTypeSchema,
  RiskLevelSchema,
} from '@shared/enums'
import { WIEN_BEZIRKE } from '@shared/wien-bezirke'
import { Button } from '../../components/ui/button'
import { Dialog } from '../../components/ui/dialog'
import { Checkbox } from '../../components/ui/checkbox'
import {
  BuildingsIcon,
  CalendarIcon,
  EuroIcon,
  FilterIcon,
  FitIcon,
  MapPinIcon,
  SearchIcon,
  SparklesIcon,
  StarIcon,
} from '../../components/ui/icons'
import { SectionIndex } from '../../components/ui/section-index'
import { SegmentedControl } from '../../components/ui/segmented-control'
import { Spinner } from '../../components/ui/spinner'
import { SwitchRow } from '../../components/ui/switch'
import { ChipGroup, DateRangeFilter, NumberFilter, RangeFilter } from './filter-controls'
import { ListingSearch } from './listing-search'
import { activeFilters, insolvencyOnly, showsBezirke, type ActiveFilterKey } from './query-helpers'

const CATEGORIES = [
  ['search', SearchIcon, ['text']],
  ['price', EuroIcon, ['price', 'maxPricePerSqm', 'includeWithoutArea']],
  ['area', FitIcon, ['area']],
  ['location', MapPinIcon, ['bundeslaender', 'bezirke']],
  ['property', BuildingsIcon, ['propertyTypes']],
  ['auction', CalendarIcon, ['statuses', 'auctionDate']],
  ['analysis', SparklesIcon, ['riskLevels', 'analyzedOnly']],
  ['marks', StarIcon, ['starredOnly', 'showHidden']],
] as const satisfies readonly [string, typeof SearchIcon, readonly ActiveFilterKey[]][]

interface FilterDialogProps {
  /** The toolbar button. The dialog renders in its place and portals its panel. */
  trigger: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  query: ListingQuery
  onChange: (patch: Partial<ListingQuery>) => void
  onReset: () => void
  activeCount: number
  /** Listings the query matches, or null until the first page has loaded. */
  matches: number | null
  loading: boolean
}

/**
 * Every field of the listing query, grouped under headings with an in-page index. Changes apply to the list at once; the footer counts what matches.
 */
export function FilterDialog({
  trigger,
  open,
  onOpenChange,
  query,
  onChange,
  onReset,
  activeCount,
  matches,
  loading,
}: FilterDialogProps) {
  const { t } = useTranslation()
  const salesOnly = insolvencyOnly(query)
  const links = useMemo(() => {
    const active = new Set(activeFilters(query).map((filter) => filter.key))
    return CATEGORIES.map(([id, Icon, keys]) => {
      const count = keys.filter((key) => active.has(key)).length
      return {
        id: `filters-${id}`,
        label: t(`filters.sections.${id}`),
        icon: <Icon />,
        indicator:
          count === 0 ? undefined : { count, description: t('filters.activeCount', { count }) },
      }
    })
  }, [t, query])

  return (
    <Dialog
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      initialFocus={() => document.querySelector<HTMLInputElement>('#filters-search input')}
      title={
        <span className="flex items-center gap-2">
          <FilterIcon className="size-5 text-accent-text" />
          {t('filters.title')}
        </span>
      }
      description={t('filters.dialogHint')}
      footer={
        <>
          <p
            aria-live="polite"
            className="mr-auto flex items-center gap-2 text-sm font-medium text-accent-text max-sm:basis-full"
          >
            {matches !== null && <span>{t('filters.matches', { count: matches })}</span>}
            {loading && <Spinner />}
          </p>
          <Button variant="outline" disabled={activeCount === 0} onClick={onReset}>
            {t('filters.reset')}
          </Button>
          <Button onClick={() => onOpenChange(false)}>{t('filters.done')}</Button>
        </>
      }
    >
      <div className="grid items-start gap-6 md:grid-cols-[14rem_minmax(0,1fr)]">
        <SectionIndex
          label={t('filters.title')}
          sections={links}
          className="top-0 max-h-[calc(90dvh-13rem)] overflow-y-auto border-r border-border pr-3 max-md:hidden short:gap-0 short:[&>button]:min-h-8 short:[&>button]:py-1.5 [&>button]:gap-2"
        />
        <div className="flex min-w-0 flex-col divide-y divide-border">
          <FilterSection category="search">
            <ListingSearch value={query.text} onChange={(text) => onChange({ text })} />
          </FilterSection>

          <FilterSection category="price">
            {!salesOnly && (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium text-fg">{t('filters.priceBasis')}</span>
                <SegmentedControl
                  aria-label={t('filters.priceBasis')}
                  size="sm"
                  className="self-start"
                  segments={PriceBasisSchema.options.map((value) => ({
                    value,
                    label: t(`priceBasis.${value}`),
                  }))}
                  value={query.priceBasis}
                  onValueChange={(priceBasis) => onChange({ priceBasis })}
                />
              </div>
            )}
            <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <RangeFilter
                label={t('filters.price')}
                min={query.minPrice}
                max={query.maxPrice}
                onChange={({ min, max }) => onChange({ minPrice: min, maxPrice: max })}
              />
              <NumberFilter
                className="max-w-48"
                label={t('filters.maxPricePerSqm')}
                value={query.maxPricePerSqm}
                positive
                onChange={(maxPricePerSqm) => onChange({ maxPricePerSqm })}
              />
            </div>
            <p className="text-xs text-fg-muted">{t('filters.priceHelp')}</p>
            <Checkbox
              label={t('filters.includeWithoutArea')}
              description={t('filters.includeWithoutAreaHelp')}
              checked={query.includeWithoutArea}
              onCheckedChange={(includeWithoutArea) => onChange({ includeWithoutArea })}
            />
          </FilterSection>

          <FilterSection category="area">
            <RangeFilter
              className="max-w-sm"
              label={t('filters.area')}
              min={query.minArea}
              max={query.maxArea}
              onChange={({ min, max }) => onChange({ minArea: min, maxArea: max })}
            />
          </FilterSection>

          <FilterSection category="location">
            <ChipGroup
              label={t('filters.bundeslaender')}
              options={BundeslandSchema.options.map((value) => ({
                value,
                label: t(`bundesland.${value}`),
              }))}
              selected={query.bundeslaender}
              // A hidden district filter would still restrict the list, so it goes too.
              onChange={(bundeslaender) =>
                onChange({
                  bundeslaender,
                  bezirke: showsBezirke(bundeslaender) ? query.bezirke : [],
                })
              }
            />
            {showsBezirke(query.bundeslaender) && (
              <ChipGroup
                label={t('filters.bezirke')}
                options={WIEN_BEZIRKE.map(({ number, name }) => ({
                  value: number,
                  label: t('bezirk.short', { number }),
                  fullLabel: t('bezirk.full', { number, name }),
                }))}
                selected={query.bezirke}
                onChange={(bezirke) => onChange({ bezirke })}
              />
            )}
          </FilterSection>

          <FilterSection category="property">
            <ChipGroup
              hideLabel
              label={t('filters.propertyTypes')}
              options={PropertyTypeSchema.options.map((value) => ({
                value,
                label: t(`propertyType.${value}`),
              }))}
              selected={query.propertyTypes}
              onChange={(propertyTypes) => onChange({ propertyTypes })}
            />
          </FilterSection>

          <FilterSection category="auction">
            <ChipGroup
              label={t('filters.statuses')}
              options={ListingStatusSchema.options.map((value) => ({
                value,
                label: t(`listingStatus.${value}`),
              }))}
              selected={query.statuses}
              onChange={(statuses) => onChange({ statuses })}
            />
            {!salesOnly && (
              <DateRangeFilter
                className="max-w-sm"
                label={t('filters.auctionDate')}
                min={query.auctionFrom}
                max={query.auctionTo}
                onChange={({ min, max }) => onChange({ auctionFrom: min, auctionTo: max })}
              />
            )}
          </FilterSection>

          <FilterSection category="analysis">
            <ChipGroup
              label={t('filters.riskLevels')}
              options={RiskLevelSchema.options.map((value) => ({
                value,
                label: t(`riskLevel.${value}`),
              }))}
              selected={query.riskLevels}
              onChange={(riskLevels) => onChange({ riskLevels })}
            />
            <SwitchRow
              className="max-w-sm"
              label={t('filters.analyzedOnly')}
              checked={query.analyzedOnly}
              onCheckedChange={(analyzedOnly) => onChange({ analyzedOnly })}
            />
          </FilterSection>

          <FilterSection category="marks">
            <SwitchRow
              className="max-w-sm"
              label={t('filters.starredOnly')}
              checked={query.starredOnly}
              onCheckedChange={(starredOnly) => onChange({ starredOnly })}
            />
            <SwitchRow
              className="max-w-sm"
              label={t('filters.showHidden')}
              checked={query.showHidden}
              onCheckedChange={(showHidden) => onChange({ showHidden })}
            />
          </FilterSection>
        </div>
      </div>
    </Dialog>
  )
}

function FilterSection({
  category,
  children,
}: {
  category: (typeof CATEGORIES)[number][0]
  children: ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      id={`filters-${category}`}
      tabIndex={-1}
      className="flex min-w-0 scroll-mt-2 flex-col gap-3 rounded-sm py-5 first:pt-0 last:pb-0 focus-visible:outline-offset-4"
    >
      <h3 id={id} className="text-base font-semibold tracking-tight text-fg">
        {t(`filters.sections.${category}`)}
      </h3>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  )
}
