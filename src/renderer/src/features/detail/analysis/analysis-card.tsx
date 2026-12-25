import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AnalysisProgress, ListingDetail } from '@shared/domain'
import type { EdictSource } from '@shared/enums'
import type { AppErrorCode } from '@shared/errors'
import { useAnalysisGate } from '../../../components/analysis-gate'
import { Button } from '../../../components/ui/button'
import { Card } from '../../../components/ui/card'
import { RefreshIcon, SparklesIcon } from '../../../components/ui/icons'
import { useBridgeEvent } from '../../../lib/use-bridge-event'
import { analysisView, isPending, type AnalysisView } from '../detail-helpers'
import { AnalysisHistory, OlderRunNotice, useAnalysisHistory } from './analysis-history'
import { AnalysisResult, StaleAnalysisNotice } from './analysis-result'
import { EndedAnalysis, NoAnalysis, PendingAnalysis, StoppedAnalysis } from './analysis-states'

interface AnalysisCardProps {
  id: string
  detail: ListingDetail
  /** Loads the listing again, e.g. when a run has ended. */
  reload: () => void
  /** Why the latest reload failed, or null. */
  reloadError: AppErrorCode | null
}

/**
 * The latest analysis with live progress, earlier runs, and the way to start
 * one. Every start goes through the analysis gate, never analysis:start.
 */
export function AnalysisCard({ id, detail, reload, reloadError }: AnalysisCardProps) {
  const { t } = useTranslation()
  const { requestAnalysis } = useAnalysisGate()
  const [progress, setProgress] = useState<AnalysisProgress | null>(null)
  const [requesting, setRequesting] = useState(false)
  const [viewedRunId, setViewedRunId] = useState<number | null>(null)

  useBridgeEvent('analysis:progress', (event) => {
    if (event.edictId !== detail.id) return
    setProgress(event)
    if (!isPending(event.status)) reload()
  })

  const record = detail.analysis
  const view = analysisView(record, progress)
  // While a newer run is pending or loading, the previous one stays reachable in the history.
  const latestId =
    view.kind === 'pending' || view.kind === 'ended' ? view.analysisId : (record?.id ?? null)
  const report = detail.documents.find(
    (document) => document.kind === 'langgutachten' && document.removedAt === null,
  )
  const history = useAnalysisHistory(
    detail.id,
    `${record?.id ?? 'none'}:${record?.status ?? ''}:${record?.stale ?? false}:${detail.analysisStale}:${report?.id ?? 'none'}:${report?.downloadedAt ?? ''}`,
  )
  const viewedRun =
    history.runs?.find((run) => run.id === viewedRunId && run.status === 'done') ?? null
  const canAnalyze = detail.hasLanggutachten

  async function analyze() {
    setViewedRunId(null)
    setRequesting(true)
    try {
      await requestAnalysis([detail.id])
    } finally {
      setRequesting(false)
    }
  }
  const start = () => void analyze()

  return (
    <Card
      id={id}
      icon={<SparklesIcon />}
      className="scroll-mt-5 min-[60rem]:scroll-mt-16 wrap-anywhere [&>header]:items-center"
      title={t('analysis.title')}
      actions={
        view.kind === 'done' && canAnalyze ? (
          <Button variant="outline" size="sm" loading={requesting} onClick={start}>
            <RefreshIcon />
            {t('analysis.again')}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-6">
        {detail.analysisStale && view.kind !== 'done' && viewedRun === null && (
          <StaleAnalysisNotice previous />
        )}
        {viewedRun === null ? (
          <CurrentAnalysis
            edictSource={detail.source}
            view={view}
            canAnalyze={canAnalyze}
            requesting={requesting}
            onAnalyze={start}
            reloadError={reloadError}
            onReload={reload}
          />
        ) : (
          <>
            <OlderRunNotice run={viewedRun} onShowLatest={() => setViewedRunId(null)} />
            <AnalysisResult record={viewedRun} edictSource={detail.source} />
          </>
        )}
        <AnalysisHistory
          history={history}
          latestId={latestId}
          viewedRunId={viewedRun?.id ?? null}
          onView={setViewedRunId}
        />
      </div>
    </Card>
  )
}

interface CurrentAnalysisProps {
  edictSource: EdictSource
  view: AnalysisView
  canAnalyze: boolean
  requesting: boolean
  onAnalyze: () => void
  reloadError: AppErrorCode | null
  onReload: () => void
}

function CurrentAnalysis({
  view,
  edictSource,
  reloadError,
  onReload,
  ...start
}: CurrentAnalysisProps) {
  switch (view.kind) {
    case 'none':
      return <NoAnalysis {...start} />
    case 'pending':
      // A new run starts with a fresh Cancel button.
      return <PendingAnalysis key={view.analysisId} view={view} />
    case 'ended':
      return <EndedAnalysis error={reloadError} onRetry={onReload} />
    case 'stopped':
      return <StoppedAnalysis record={view.record} {...start} />
    case 'done':
      return <AnalysisResult record={view.record} edictSource={edictSource} />
  }
}
