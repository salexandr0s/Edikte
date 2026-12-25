import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SyncRunDetail } from '@shared/domain'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../components/ui/collapsible'
import { useApp } from '../../lib/app-context'
import { cx } from '../../lib/cx'
import { useFormat } from '../../lib/format'
import { RUN_VARIANT } from '../listings/sync-badge'
import { displaySyncStatus } from '../listings/sync-summary'
import { useSyncHistory } from './use-sync-history'

/** The newest sync runs with what went wrong in them. Loads when the section is opened. */
export function SyncHistory() {
  const { t } = useTranslation()
  const { view } = useApp()
  const [open, setOpen] = useState(false)
  const { runs, error, reload } = useSyncHistory(open && view.screen === 'dashboard')

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="-ml-1.5">{t('dashboard.history.title')}</CollapsibleTrigger>
      <CollapsibleContent>
        <div className="pt-2">
          {error !== null && (
            <div role="alert" className="flex flex-wrap items-center gap-3 pb-2 text-xs">
              <p className="min-w-0 flex-1 text-danger-text">
                {t('dashboard.history.loadFailed')} {t(`errors.${error}`)}
              </p>
              <Button variant="outline" size="sm" onClick={reload}>
                {t('common.retry')}
              </Button>
            </div>
          )}
          {runs === null ? (
            error === null && <p className="text-sm text-fg-muted">{t('common.loading')}</p>
          ) : runs.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('dashboard.history.empty')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {runs.map((run) => (
                <RunRow key={run.id} run={run} />
              ))}
            </ul>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

function RunRow({ run }: { run: SyncRunDetail }) {
  const { t } = useTranslation()
  const format = useFormat()
  const status = displaySyncStatus(run)

  return (
    <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm font-medium">{t(`edictSource.${run.source}`)}</p>
          <p className="text-xs text-fg-muted">
            {t('dashboard.history.when', {
              time: format.timestamp(run.startedAt),
              kind: t(`dashboard.history.kind.${run.kind}`),
            })}
          </p>
        </div>
        <Badge size="sm" variant={RUN_VARIANT[status]} dot={status === 'running'}>
          {t(`sync.status.${status}`)}
        </Badge>
      </div>
      {run.status !== 'running' && (
        <p className="text-xs text-fg-muted tabular-nums">
          {t('dashboard.history.counts', {
            listed: format.number(run.listed),
            changed: format.number(run.changed),
            removed: format.number(run.removed),
          })}
        </p>
      )}
      {run.note !== null && (
        // Preserve the full technical reason when the sync bar shows a translated message.
        <p
          className={cx(
            'text-xs wrap-anywhere',
            status === 'failed' ? 'text-danger-text' : 'text-warning-text',
          )}
        >
          {run.note}
        </p>
      )}
      {run.errors.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger
            className="-ml-1.5"
            // Every run has this button; the label says which run it belongs to.
            aria-label={t('dashboard.history.detailsOf', {
              source: t(`edictSource.${run.source}`),
              time: format.timestamp(run.startedAt),
            })}
          >
            {t('common.details')}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="flex flex-col gap-1 pt-1 text-xs text-fg-muted">
              {run.errors.map((line, index) => (
                // Two pages can fail with the same line, so the position is part of the key.
                <li key={`${index}:${line}`} className="wrap-anywhere">
                  {line}
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}
    </li>
  )
}
