import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SavedFilter } from '@shared/domain'
import type { AppErrorCode } from '@shared/errors'
import type { CollectionItem, ListingCollection, NotificationSummary } from '@shared/notifications'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { EmptyState } from '../../components/ui/empty-state'
import {
  AlertCircleIcon,
  ChevronLeftIcon,
  GridIcon,
  ListIcon,
  SearchIcon,
} from '../../components/ui/icons'
import { Page, PageHeader } from '../../components/ui/page'
import { SegmentedControl } from '../../components/ui/segmented-control'
import { Spinner } from '../../components/ui/spinner'
import { useApp, type CollectionOrigin } from '../../lib/app-context'
import { errorCode, invoke } from '../../lib/bridge'
import { useFormat } from '../../lib/format'
import { useBridgeEvent } from '../../lib/use-bridge-event'
import { ComparisonTable } from './comparison-table'
import { OpportunityList } from './opportunity-list'

interface CollectionAnswer {
  collection: ListingCollection
  items: CollectionItem[]
  total: number
  filters: Pick<SavedFilter, 'id' | 'name' | 'presetKey'>[]
  notification: NotificationSummary | null
}

async function loadCollection(collection: ListingCollection): Promise<CollectionAnswer> {
  if (collection.kind === 'notification') {
    const { notification, items } = await invoke('notifications:get', {
      id: collection.notificationId,
    })
    const { filterId, filterName, presetKey } = notification
    return {
      collection,
      items,
      total: notification.count,
      filters: filterId === null ? [] : [{ id: filterId, name: filterName, presetKey }],
      notification,
    }
  }
  const [page, filters] = await Promise.all([
    invoke('listings:queryCollection', collection),
    collection.kind === 'saved_searches' ? invoke('filters:list') : Promise.resolve([]),
  ])
  return { collection, items: page.items, total: page.total, filters, notification: null }
}

/** Shows current search collections or a digest's immutable membership. */
export function CollectionScreen({
  collection,
  origin,
}: {
  collection: ListingCollection
  origin: CollectionOrigin
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const { navigate, view } = useApp()
  const active = view.screen === 'collection'
  const [answer, setAnswer] = useState<CollectionAnswer | null>(null)
  const [failure, setFailure] = useState<{
    collection: ListingCollection
    code: AppErrorCode
  } | null>(null)
  const [refreshes, setRefreshes] = useState(0)
  const [readRetries, setReadRetries] = useState(0)
  const [readFailure, setReadFailure] = useState<{
    collection: ListingCollection
    code: AppErrorCode
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const reload = () => setRefreshes((value) => value + 1)
  const data = answer?.collection === collection ? answer : null
  const error = failure?.collection === collection ? failure.code : null
  const readError = readFailure?.collection === collection ? readFailure.code : null
  const [layout, setLayout] = useState<'cards' | 'compare'>('cards')
  const openItem = useCallback(
    (item: CollectionItem) =>
      navigate({ screen: 'detail', id: item.current?.id ?? item.listing.id, origin: 'collection' }),
    [navigate],
  )
  const historical = collection.kind === 'notification'
  const title = historical
    ? t('collections.notificationTitle')
    : collection.kind === 'saved_searches'
      ? t(`collections.sections.${collection.section}`)
      : t('collections.title')

  useEffect(() => {
    if (!active) return
    let ignore = false
    const timer = window.setTimeout(
      () => {
        setLoading(true)
        loadCollection(collection).then(
          (answer) => {
            if (ignore) return
            setAnswer(answer)
            setFailure(null)
            setLoading(false)
          },
          (reason: unknown) => {
            if (ignore) return
            setFailure({ collection, code: errorCode(reason) })
            setLoading(false)
          },
        )
      },
      refreshes === 0 ? 0 : 100,
    )
    return () => {
      ignore = true
      window.clearTimeout(timer)
    }
  }, [active, collection, refreshes])

  useEffect(() => {
    if (collection.kind !== 'notification') return
    let ignore = false
    invoke('notifications:markRead', { id: collection.notificationId }).then(
      () => {
        if (!ignore) setReadFailure(null)
      },
      (reason: unknown) => {
        if (!ignore) setReadFailure({ collection, code: errorCode(reason) })
      },
    )
    return () => {
      ignore = true
    }
  }, [collection, readRetries])

  useBridgeEvent('listings:changed', reload, active)
  useBridgeEvent('filters:changed', reload, active && collection.kind === 'saved_searches')

  const names = useMemo(
    () =>
      new Map(
        (data?.filters ?? []).map((filter) => [
          filter.id,
          filter.presetKey === null ? filter.name : t(`filters.presets.${filter.presetKey}`),
        ]),
      ),
    [data?.filters, t],
  )
  const searchNames =
    collection.kind === 'saved_searches' && collection.filterId !== null
      ? names.get(collection.filterId)
      : null

  return (
    <Page>
      <PageHeader
        title={title}
        count={
          data !== null && (
            <div aria-live="polite" className="flex items-center gap-2">
              {loading && <Spinner className="size-4" />}
              <Badge variant="primary">{t('collections.count', { count: data.total })}</Badge>
            </div>
          )
        }
        actions={
          data !== null && !historical && data.items.length > 0 ? (
            <SegmentedControl
              aria-label={t('collections.layout')}
              size="sm"
              value={layout}
              onValueChange={setLayout}
              segments={[
                {
                  value: 'cards',
                  label: (
                    <>
                      <GridIcon />
                      {t('collections.cards')}
                    </>
                  ),
                },
                {
                  value: 'compare',
                  label: (
                    <>
                      <ListIcon />
                      {t('collections.compare')}
                    </>
                  ),
                },
              ]}
            />
          ) : undefined
        }
        back={
          <Button variant="ghost" size="sm" onClick={() => navigate({ screen: origin })}>
            <ChevronLeftIcon />
            {t(
              origin === 'dashboard'
                ? 'collections.backDashboard'
                : 'collections.backNotifications',
            )}
          </Button>
        }
      >
        {data?.notification !== null && data?.notification !== undefined ? (
          <>
            <p className="text-base font-medium wrap-break-word">
              {data.notification.presetKey === null
                ? data.notification.filterName
                : t(`filters.presets.${data.notification.presetKey}`)}
            </p>
            <p className="text-sm text-fg-muted">
              {t('collections.period', {
                from: format.timestamp(data.notification.periodFrom),
                to: format.timestamp(data.notification.periodTo),
              })}
            </p>
          </>
        ) : collection.kind === 'saved_searches' ? (
          <p className="text-sm wrap-anywhere text-fg-muted">
            {searchNames ?? t('collections.allSearches')}
          </p>
        ) : null}
        {historical && (
          <p className="max-w-3xl text-sm text-fg-muted">{t('collections.historical')}</p>
        )}
      </PageHeader>

      {readError !== null && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <p className="min-w-0 flex-1 text-danger-text">
            {t('collections.markReadFailed')} {t(`errors.${readError}`)}
          </p>
          <Button variant="outline" size="sm" onClick={() => setReadRetries((value) => value + 1)}>
            {t('common.retry')}
          </Button>
        </div>
      )}

      {data === null ? (
        error === null ? (
          <div className="flex justify-center py-16">
            <Spinner label={t('common.loading')} />
          </div>
        ) : (
          <EmptyState
            icon={<AlertCircleIcon />}
            title={t('collections.loadFailed')}
            description={t(`errors.${error}`)}
            action={
              <Button variant="outline" onClick={reload}>
                {t('common.retry')}
              </Button>
            }
          />
        )
      ) : (
        <>
          {error !== null && (
            <p role="alert" className="text-sm text-danger-text">
              {t('collections.updateFailed')} {t(`errors.${error}`)}
            </p>
          )}
          {data.items.length === 0 ? (
            <EmptyState
              className="rounded-lg border border-border bg-surface shadow-xs"
              icon={<SearchIcon />}
              title={t('collections.emptyTitle')}
              description={t('collections.emptyText')}
            />
          ) : layout === 'compare' && !historical ? (
            <ComparisonTable title={title} items={data.items} onOpen={openItem} />
          ) : (
            <OpportunityList
              items={data.items}
              filterNames={names}
              historical={historical}
              showBothPrices={collection.kind === 'saved_searches' && collection.filterId === null}
              onOpen={openItem}
            />
          )}
        </>
      )}
    </Page>
  )
}
