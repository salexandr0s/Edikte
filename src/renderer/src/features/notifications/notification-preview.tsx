import { useTranslation } from 'react-i18next'
import type { NotificationSummary } from '@shared/notifications'
import { ChevronRightIcon } from '../../components/ui/icons'
import { Badge } from '../../components/ui/badge'
import { cx } from '../../lib/cx'
import { useFormat } from '../../lib/format'
import { displaySyncStatus } from '../listings/sync-summary'

interface NotificationPreviewProps {
  notification: NotificationSummary
  onOpen: (notification: NotificationSummary) => void
  /** Dashboard previews use compact padding. */
  variant?: 'inbox' | 'row'
}

export function NotificationPreview({
  notification,
  onOpen,
  variant = 'inbox',
}: NotificationPreviewProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const calendar = variant === 'inbox' ? format.calendarDate(notification.createdAt) : null
  const name =
    notification.presetKey === null
      ? notification.filterName
      : t(`filters.presets.${notification.presetKey}`)
  const partial = notification.coverage.some(
    (source) =>
      source.lastSuccessAt === null ||
      source.lastRun === null ||
      displaySyncStatus(source.lastRun) !== 'ok',
  )
  return (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className={cx(
        'group flex w-full items-center gap-3 rounded-md text-left transition-colors duration-120 hover:bg-surface-hover focus-visible:bg-surface-hover sm:gap-4',
        variant === 'row' ? 'px-3 py-2' : 'p-3 sm:p-4',
        notification.readAt === null && 'bg-accent-soft/50 hover:bg-accent-soft',
      )}
    >
      {calendar !== null && (
        <span
          aria-hidden="true"
          className={cx(
            'hidden size-14 shrink-0 flex-col items-center justify-center rounded-md sm:flex',
            notification.readAt === null
              ? 'bg-accent-subtle text-accent-subtle-fg'
              : 'bg-fill-muted text-fg-muted',
          )}
        >
          <span className="text-xs font-semibold tracking-wider uppercase">{calendar.month}</span>
          <span className="text-xl font-semibold tabular-nums">{calendar.day}</span>
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={cx(
              'min-w-0 wrap-break-word',
              notification.readAt === null ? 'font-semibold' : 'font-medium',
            )}
          >
            {name}
          </span>
          {notification.readAt === null && (
            <Badge variant="primary" size="sm">
              {t('notifications.unread')}
            </Badge>
          )}
          <time dateTime={notification.createdAt} className="ml-auto text-xs text-fg-muted">
            {t('notifications.created', { time: format.timestamp(notification.createdAt) })}
          </time>
        </span>
        <span className="text-sm">
          {t('notifications.matchCount', { count: notification.count })}
        </span>
        <span className="text-xs text-fg-muted">
          {t('notifications.period', {
            from: format.timestamp(notification.periodFrom),
            to: format.timestamp(notification.periodTo),
          })}
        </span>
        {partial && (
          <span className="text-xs text-warning-text">{t('notifications.partialCoverage')}</span>
        )}
        {(notification.desktopStatus === 'failed' ||
          notification.desktopStatus === 'unsupported') && (
          <span className="text-xs text-fg-muted">
            {t(`notifications.attempt.${notification.desktopStatus}`)}
          </span>
        )}
      </span>
      <ChevronRightIcon className="text-fg-muted group-hover:text-accent-text" />
    </button>
  )
}
