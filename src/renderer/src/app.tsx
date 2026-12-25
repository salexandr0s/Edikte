import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Tooltip } from 'radix-ui'
import {
  LanguageSettingSchema,
  type AppInfo,
  type Settings,
  type SettingsPatch,
} from '@shared/domain'
import type { AppErrorCode } from '@shared/errors'
import { AnalysisGateProvider } from './components/analysis-gate'
import { PropertyDrawingDefinitions } from './components/ui/architecture'
import { Badge } from './components/ui/badge'
import { Button } from './components/ui/button'
import {
  AlertCircleIcon,
  BuildingsIcon,
  CourtIcon,
  GlobeIcon,
  GridIcon,
  SettingsIcon,
} from './components/ui/icons'
import { Select } from './components/ui/select'
import { ToastProvider, useToast } from './components/ui/toast'
import { DetailScreen } from './features/detail/detail-screen'
import { FirstRunScreen } from './features/first-run/first-run-screen'
import { ListingsScreen } from './features/listings/listings-screen'
import { SettingsScreen } from './features/settings/settings-screen'
import { DashboardScreen } from './features/dashboard/dashboard-screen'
import { CollectionScreen } from './features/collections/collection-screen'
import { NotificationBell, NotificationsScreen } from './features/notifications'
import { changeLanguage, resolveLanguage } from './i18n'
import { AppContext, useApp, type AppContextValue, type View } from './lib/app-context'
import { errorCode, invoke, usingMockBridge } from './lib/bridge'
import { cx } from './lib/cx'
import { useBridgeEvent } from './lib/use-bridge-event'

interface AppProps {
  info: AppInfo
  initialSettings: Settings
}

export function App({ info, initialSettings }: AppProps) {
  const [settings, setSettings] = useState(initialSettings)
  const [view, setView] = useState<View>(() =>
    initialSettings.firstRunCompletedAt === null ? { screen: 'firstRun' } : { screen: 'dashboard' },
  )
  const [collectionView, setCollectionView] = useState<Extract<
    View,
    { screen: 'collection' }
  > | null>(null)
  const navigate = useCallback((next: View) => {
    // Keep the collection alive for Back from a property. Leaving the
    // collection entirely can release hundreds of cards and their handlers.
    if (next.screen === 'collection') setCollectionView(next)
    else if (next.screen !== 'detail') setCollectionView(null)
    setView((current) => {
      if (next.screen !== 'detail' || next.origin !== undefined) return next
      const origin =
        current.screen === 'detail'
          ? current.origin
          : current.screen === 'dashboard'
            ? 'dashboard'
            : current.screen === 'collection'
              ? 'collection'
              : 'listings'
      return { ...next, origin }
    })
  }, [])

  // Counts settings writes and reloads; a reload applies only if nothing newer arrived meanwhile.
  const settingsRevision = useRef(0)

  const updateSettings = useCallback(
    async (patch: SettingsPatch) => {
      const next = await invoke('settings:update', patch)
      settingsRevision.current += 1
      setSettings(next)
      if (patch.language !== undefined) {
        await changeLanguage(resolveLanguage(next.language, info.systemLocale))
      }
      return next
    },
    [info.systemLocale],
  )

  // Main changes the selected provider, models and CLI paths when providers change.
  useBridgeEvent('providers:changed', () => {
    const revision = (settingsRevision.current += 1)
    invoke('settings:get').then(
      (next) => {
        if (settingsRevision.current === revision) setSettings(next)
      },
      // The next providers:changed event or settings write brings the state up to date.
      () => undefined,
    )
  })

  const context = useMemo<AppContextValue>(
    () => ({ info, settings, updateSettings, view, navigate }),
    [info, settings, updateSettings, view, navigate],
  )

  return (
    <AppContext.Provider value={context}>
      <PropertyDrawingDefinitions />
      <ToastProvider>
        <Tooltip.Provider delayDuration={300}>
          <AnalysisGateProvider>
            <Shell collectionView={collectionView} />
          </AnalysisGateProvider>
        </Tooltip.Provider>
      </ToastProvider>
    </AppContext.Provider>
  )
}

/**
 * Header and main area. The listings screen stays mounted under the
 * other screens, so its filters and scroll position survive a visit to a
 * listing or to Settings. Each screen fills a scroll container of its own,
 * isolated so sticky headers inside stay below menus and dialogs in portals.
 */
function Shell({
  collectionView,
}: {
  collectionView: Extract<View, { screen: 'collection' }> | null
}) {
  const { t } = useTranslation()
  const { settings, updateSettings, view, navigate } = useApp()
  const toast = useToast()
  const [savingLanguage, setSavingLanguage] = useState(false)
  const firstRun = view.screen === 'firstRun'
  const section =
    view.screen === 'detail'
      ? ((view.origin === 'collection' ? collectionView?.origin : view.origin) ?? 'listings')
      : view.screen === 'collection'
        ? view.origin
        : view.screen
  const listingsRef = useRef<HTMLDivElement>(null)
  const dashboardRef = useRef<HTMLDivElement>(null)
  const collectionRef = useRef<HTMLDivElement>(null)
  const screenRef = useRef<HTMLDivElement>(null)
  const shownView = useRef(view)

  // After a screen change, keyboard and screen reader users continue at the
  // new screen's heading, or on the list at the row of the listing they left.
  useEffect(() => {
    const previous = shownView.current
    shownView.current = view
    if (viewKey(previous) === viewKey(view)) return
    const container =
      view.screen === 'listings'
        ? listingsRef.current
        : view.screen === 'dashboard'
          ? dashboardRef.current
          : view.screen === 'collection'
            ? collectionRef.current
            : screenRef.current
    const opener =
      previous.screen === 'detail'
        ? container?.querySelector<HTMLElement>(`[data-listing-link="${CSS.escape(previous.id)}"]`)
        : null
    if (opener !== null && opener !== undefined) opener.focus({ preventScroll: true })
    else return focusHeading(container)
  }, [view])

  const openNotification = useCallback(
    (id: number) =>
      navigate({
        screen: 'collection',
        collection: { kind: 'notification', notificationId: id },
        origin: 'notifications',
      }),
    [navigate],
  )
  useBridgeEvent('notifications:open', ({ id }) => {
    if (!firstRun) openNotification(id)
  })
  useEffect(() => {
    if (firstRun) return
    let active = true
    invoke('notifications:pendingOpen')
      .then((id) => {
        if (active && id !== null) openNotification(id)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [firstRun, openNotification])
  useEffect(() => {
    if (view.screen === 'collection' && view.collection.kind === 'notification') {
      void invoke('notifications:ackOpen', { id: view.collection.notificationId }).catch(
        () => undefined,
      )
    }
  }, [view])

  const backFromDetail = () => {
    if (view.screen !== 'detail') return
    if (view.origin === 'dashboard') navigate({ screen: 'dashboard' })
    else if (view.origin === 'collection' && collectionView !== null) navigate(collectionView)
    else navigate({ screen: 'listings' })
  }

  async function selectLanguage(value: string) {
    setSavingLanguage(true)
    try {
      await updateSettings({ language: LanguageSettingSchema.parse(value) })
    } catch (error) {
      toast({
        kind: 'error',
        title: t('language.saveFailed'),
        description: t(`errors.${errorCode(error)}`),
      })
    } finally {
      setSavingLanguage(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <a
        href="#main"
        className="sr-only rounded-sm bg-surface-elevated px-3 py-2 text-sm font-medium shadow-md focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-(--edk-z-tooltip)"
      >
        {t('shell.skipToContent')}
      </a>
      <header className="shrink-0 border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-5 sm:px-6 xl:px-8">
          <div className="flex shrink-0 items-center gap-2 sm:mr-2">
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-md bg-accent-fill text-white shadow-raised"
            >
              <CourtIcon className="size-5" />
            </span>
            <span className="text-xl font-semibold tracking-tight">{t('app.name')}</span>
          </div>
          {!firstRun && (
            <nav aria-label={t('nav.label')} className="flex h-full items-center gap-1">
              <NavItem
                active={section === 'dashboard'}
                icon={<GridIcon />}
                onClick={() => navigate({ screen: 'dashboard' })}
              >
                {t('nav.dashboard')}
              </NavItem>
              <NavItem
                active={section === 'listings'}
                icon={<BuildingsIcon />}
                onClick={() => navigate({ screen: 'listings' })}
              >
                {t('nav.listings')}
              </NavItem>
              <NavItem
                active={section === 'settings'}
                icon={<SettingsIcon />}
                onClick={() => navigate({ screen: 'settings' })}
              >
                {t('nav.settings')}
              </NavItem>
            </nav>
          )}
          <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-4">
            {usingMockBridge && (
              <Badge className="max-sm:hidden" variant="outline">
                {t('shell.sampleData')}
              </Badge>
            )}
            {/*
             * During setup the picker is the one control a reader of the other
             * language needs at once. Afterwards the language lives in Settings.
             */}
            {firstRun ? (
              <>
                <label htmlFor="language" className="sr-only">
                  {t('language.label')}
                </label>
                <Select
                  id="language"
                  size="sm"
                  align="end"
                  className="w-auto"
                  leading={<GlobeIcon />}
                  value={settings.language}
                  disabled={savingLanguage}
                  onValueChange={(value) => void selectLanguage(value)}
                  options={LanguageSettingSchema.options.map((option) => ({
                    value: option,
                    label: t(`language.${option}`),
                  }))}
                />
              </>
            ) : (
              <NotificationBell active={section === 'notifications'} />
            )}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="relative min-h-0 flex-1 outline-none">
        {!firstRun && (
          <div
            ref={listingsRef}
            inert={view.screen !== 'listings'}
            className={cx(
              'absolute inset-0 isolate overflow-auto bg-canvas [container-type:size]',
              view.screen !== 'listings' && 'invisible',
            )}
          >
            <ListingsScreen />
          </div>
        )}
        {!firstRun && (
          <div
            ref={dashboardRef}
            inert={view.screen !== 'dashboard'}
            className={cx(
              'absolute inset-0 isolate overflow-auto bg-canvas',
              view.screen !== 'dashboard' && 'invisible',
            )}
          >
            <DashboardScreen />
          </div>
        )}
        {!firstRun && collectionView !== null && (
          <div
            ref={collectionRef}
            inert={view.screen !== 'collection'}
            className={cx(
              'absolute inset-0 isolate overflow-auto bg-canvas',
              view.screen !== 'collection' && 'invisible',
            )}
          >
            <CollectionScreen
              collection={collectionView.collection}
              origin={collectionView.origin}
            />
          </div>
        )}
        {['detail', 'settings', 'firstRun', 'notifications'].includes(view.screen) && (
          <div
            ref={screenRef}
            data-scroll-viewport
            className="absolute inset-0 isolate overflow-auto bg-canvas"
          >
            {view.screen === 'detail' && (
              <DetailScreen key={view.id} id={view.id} onBack={backFromDetail} />
            )}
            {view.screen === 'settings' && <SettingsScreen />}
            {view.screen === 'firstRun' && <FirstRunScreen />}
            {view.screen === 'notifications' && <NotificationsScreen />}
          </div>
        )}
      </main>
    </div>
  )
}

function viewKey(view: View): string {
  return view.screen === 'detail'
    ? `detail:${view.id}`
    : view.screen === 'collection'
      ? JSON.stringify(view)
      : view.screen
}

/**
 * Focuses the screen's h1 (tabIndex -1). The detail screen renders its h1
 * once the listing has loaded; that late heading takes focus only when no
 * other element has it by then. Returns the cleanup for the effect.
 */
function focusHeading(screen: HTMLElement | null): (() => void) | undefined {
  if (screen === null) return undefined
  const heading = screen.querySelector('h1')
  if (heading !== null) {
    heading.focus()
    return undefined
  }
  const observer = new MutationObserver(() => {
    const late = screen.querySelector('h1')
    if (late === null) return
    observer.disconnect()
    const active = document.activeElement
    if (active === null || active === document.body) late.focus()
  })
  observer.observe(screen, { childList: true, subtree: true })
  return () => observer.disconnect()
}

function NavItem({
  active,
  icon,
  onClick,
  children,
}: {
  active: boolean
  icon: ReactNode
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={typeof children === 'string' ? children : undefined}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={cx(
        'relative inline-flex h-10 items-center gap-2 rounded-md px-2 text-sm font-medium transition-colors duration-120 select-none hover:bg-fill-muted active:bg-fill-muted-hover sm:px-3',
        active
          ? 'text-accent-text after:absolute after:inset-x-2 after:-bottom-2 after:h-0.5 after:bg-accent-fill'
          : 'text-fg-muted hover:text-fg',
      )}
    >
      {icon}
      <span className="max-md:sr-only">{children}</span>
    </button>
  )
}

export function StartupError({ code }: { code: AppErrorCode }) {
  const { t } = useTranslation()
  return (
    <main
      role="alert"
      className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center"
    >
      <AlertCircleIcon className="mb-2 size-10 text-danger-text" />
      <h1 className="text-2xl font-semibold tracking-tight">{t('startup.failed')}</h1>
      <p className="max-w-md text-sm text-fg-muted">{t(`errors.${code}`)}</p>
      <Button className="mt-4" onClick={() => window.location.reload()}>
        {t('common.retry')}
      </Button>
    </main>
  )
}
