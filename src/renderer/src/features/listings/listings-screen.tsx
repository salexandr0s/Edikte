import { useCallback, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ListingQuery, ListingRow } from '@shared/domain'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { FilterIcon, StarIcon } from '../../components/ui/icons'
import { PageHeader } from '../../components/ui/page'
import { Spinner } from '../../components/ui/spinner'
import { cx } from '../../lib/cx'
import { useFormat } from '../../lib/format'
import { useApp } from '../../lib/app-context'
import { ActiveFilterChips } from './active-filter-chips'
import { AnalysisQueueStatus, AnalyzeFilteredButton } from './analysis-actions'
import { FillAreasButton, FillProgressPanel, useFillJob } from './fill-areas'
import { FilterDialog } from './filter-dialog'
import { ListingSearch } from './listing-search'
import { ListingResults, type ListingView } from './listing-results'
import {
  applyPatch,
  countActiveFilters,
  defaultQuery,
  forEnabledSources,
  resetFilters,
  selectSources,
  selectsDisabledSources,
} from './query-helpers'
import { SavedFilters } from './saved-filters'
import { SourceSwitch } from './source-switch'
import { SyncBar } from './sync-bar'
import { useAnalysisTracker } from './use-analysis-tracker'
import { useListingPage } from './use-listing-page'
import { useSync } from './use-sync'
import { useUserState } from './use-user-state'

/**
 * The listing screen. The shell keeps this screen mounted while a listing or
 * Settings is open, so the query lives here and survives navigation. The
 * filters open in a dialog over the list; the chips under the toolbar show
 * which ones are in force.
 */
export function ListingsScreen() {
  const { t } = useTranslation()
  const format = useFormat()
  const { settings, navigate, view: screenView } = useApp()
  const active = screenView.screen === 'listings'
  const [query, setQuery] = useState(() =>
    forEnabledSources(defaultQuery(settings.priceBasis), settings.syncSources),
  )
  const sourceScope = settings.syncSources.join(',')
  const [previousSourceScope, setPreviousSourceScope] = useState(sourceScope)
  if (sourceScope !== previousSourceScope) {
    setPreviousSourceScope(sourceScope)
    setQuery((current) => forEnabledSources(current, settings.syncSources))
  }
  // A new default price basis from Settings applies to the current list.
  const [priceBasis, setPriceBasis] = useState(settings.priceBasis)
  if (settings.priceBasis !== priceBasis) {
    setPriceBasis(settings.priceBasis)
    setQuery((current) => applyPatch(current, { priceBasis: settings.priceBasis }))
  }
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [view, setView] = useState<ListingView>('list')
  const titleId = useId()

  const listing = useListingPage(query, active)
  const userState = useUserState(listing, query)
  const tracker = useAnalysisTracker()
  const sync = useSync(active)
  const fill = useFillJob(query)
  const expanded = view === 'expanded' && userState.rows.length > 0
  const activeFilters = countActiveFilters(query)
  const disabledSources = selectsDisabledSources(query, settings.syncSources)

  const openRow = useCallback(
    (row: ListingRow) => navigate({ screen: 'detail', id: row.id }),
    [navigate],
  )
  const updateQuery = (patch: Partial<ListingQuery>) =>
    setQuery((current) => applyPatch(current, patch))
  const reset = () => setQuery((current) => resetFilters(current, settings.priceBasis))

  return (
    // At least the screen's height, so the map view can take what the list leaves.
    <div
      className={cx(
        'mx-auto flex min-h-full w-full flex-col',
        expanded
          ? 'gap-2 p-3'
          : 'max-w-screen-2xl gap-4 px-4 py-5 sm:px-6 sm:py-6 xl:px-8 short:gap-3 short:py-3',
      )}
    >
      <div className={expanded ? 'hidden' : 'contents'}>
        <PageHeader
          title={t('listings.title')}
          description={sync.status?.browsing ? t('sync.loadingDetails') : undefined}
          titleId={titleId}
          count={
            listing.page && (
              <span aria-live="polite" className="flex items-center gap-2 tabular-nums">
                <Badge variant="primary">
                  {t('listings.count', {
                    count: listing.page.totalInScope,
                    shown: format.number(userState.rows.length),
                    total: format.number(listing.page.totalInScope),
                  })}
                </Badge>
                {listing.loading && <Spinner className="size-4" />}
              </span>
            )
          }
          actions={<SyncBar sync={sync} sources={settings.syncSources} />}
        />

        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-xs short:py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2 lg:gap-3">
            <ListingSearch
              value={query.text}
              onChange={(text) => updateQuery({ text })}
              placeholder={t('listings.search')}
              className="min-w-40 flex-1 max-md:basis-full"
            />
            {settings.syncSources.length > 1 && (
              <SourceSwitch
                sources={query.sources}
                onChange={(sources) => setQuery((current) => selectSources(current, sources))}
              />
            )}
            <Button
              variant="outline"
              className="max-xl:w-10 max-xl:px-0 aria-pressed:border-warning-subtle aria-pressed:bg-warning-subtle/50 aria-pressed:text-warning-text"
              title={t('filters.starredOnly')}
              aria-pressed={query.starredOnly}
              onClick={() => updateQuery({ starredOnly: !query.starredOnly })}
            >
              <StarIcon filled={query.starredOnly} />
              <span className="max-xl:sr-only">{t('filters.starredOnly')}</span>
            </Button>
            <FilterDialog
              trigger={
                <Button variant={activeFilters > 0 ? 'primary' : 'outline'} className="max-lg:px-3">
                  <FilterIcon />
                  {t('filters.title')}
                  {activeFilters > 0 && (
                    <Badge size="sm" variant="primary">
                      <span aria-label={t('filters.activeCount', { count: activeFilters })}>
                        {activeFilters}
                      </span>
                    </Badge>
                  )}
                </Button>
              }
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              query={query}
              onChange={updateQuery}
              onReset={reset}
              activeCount={activeFilters}
              matches={listing.page === null ? null : userState.rows.length}
              loading={listing.loading}
            />
            <SavedFilters
              query={query}
              onApply={(saved) =>
                setQuery(
                  saved.sources.length === 1
                    ? selectSources(saved, saved.sources)
                    : forEnabledSources(saved, settings.syncSources),
                )
              }
            />
          </div>
          <ActiveFilterChips query={query} onChange={updateQuery} onReset={reset} />
        </div>

        {disabledSources && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-bg-muted px-4 py-3 text-sm"
          >
            <p className="min-w-0 flex-1 text-fg-muted">
              {t('listings.sources.disabled', {
                sources: query.sources.map((source) => t(`edictSource.${source}`)).join(', '),
              })}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setQuery((current) => forEnabledSources(current, settings.syncSources))
              }
            >
              {t('listings.sources.showEnabled')}
            </Button>
          </div>
        )}
      </div>
      {expanded && (
        <h1 className="sr-only" tabIndex={-1}>
          {t('map.region')}
        </h1>
      )}
      <FillProgressPanel job={fill} />

      <ListingResults
        actions={
          <>
            <AnalysisQueueStatus rows={userState.rows} tracker={tracker} />
            <FillAreasButton job={fill} disabled={!listing.settled} />
            <AnalyzeFilteredButton
              rows={userState.rows}
              tracker={tracker}
              disabled={!listing.settled}
            />
          </>
        }
        titleId={titleId}
        query={query}
        state={listing}
        rows={userState.rows}
        tracker={tracker}
        sync={sync}
        view={view === 'expanded' && !expanded ? 'map' : view}
        onViewChange={setView}
        onSort={(sort) => updateQuery({ sort })}
        onReset={reset}
        onOpen={openRow}
        onStar={userState.star}
        onToggleHidden={userState.toggleHidden}
      />
    </div>
  )
}
