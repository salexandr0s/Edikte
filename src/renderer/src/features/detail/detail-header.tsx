import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ListingDetail } from '@shared/domain'
import { bezirkName } from '@shared/wien-bezirke'
import { PropertyDrawing } from '../../components/ui/architecture'
import { Button } from '../../components/ui/button'
import {
  AlertIcon,
  ArrowUpIcon,
  DocumentIcon,
  ChevronLeftIcon,
  ExternalLinkIcon,
  MapPinIcon,
  PencilIcon,
  SparklesIcon,
} from '../../components/ui/icons'
import { useFormat } from '../../lib/format'
import { StarToggle } from '../listings/star-toggle'
import { joinPresent } from './detail-helpers'
import { ListingStatusBadge } from './status-badge'
import { useOpenExternal } from './use-detail-actions'

/** The way back to the list, shown above the title and while the listing loads. */
export function BackToListButton({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation()
  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ml-3 text-fg-muted whitespace-nowrap"
      onClick={onBack}
    >
      <ChevronLeftIcon />
      {t('common.back')}
    </Button>
  )
}

interface DetailToolbarProps {
  overviewId: string
  documentsId: string
  detail: ListingDetail
  analysisId: string
  onBack: () => void
  /** The notes dock at the bottom of the screen, which the Notes button opens and closes. */
  notes: { dockId: string; open: boolean; onToggle: () => void }
}

function jumpTo(id: string) {
  const section = document.getElementById(id)
  section?.focus({ preventScroll: true })
  section?.scrollIntoView({ block: 'start' })
}

/** Keep the property and its actions within reach while reading long notices. */
export function DetailToolbar({
  detail,
  overviewId,
  documentsId,
  analysisId,
  onBack,
  notes,
}: DetailToolbarProps) {
  const { t } = useTranslation()
  const openExternal = useOpenExternal()
  const [pastOverview, setPastOverview] = useState(false)

  useEffect(() => {
    const overview = document.getElementById(overviewId)
    if (!overview) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setPastOverview(!entry.isIntersecting)
    })
    observer.observe(overview)
    return () => observer.disconnect()
  }, [overviewId])

  return (
    <div className="-mb-5 flex flex-wrap items-center justify-between gap-3 bg-canvas py-3 min-[60rem]:sticky min-[60rem]:top-0 min-[60rem]:z-(--edk-z-sticky)">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <BackToListButton onBack={onBack} />
        {pastOverview && (
          <span className="hidden min-w-0 min-[60rem]:block">
            <Button
              size="sm"
              variant="ghost"
              aria-controls={overviewId}
              title={detail.title}
              onClick={() => jumpTo(overviewId)}
            >
              <ArrowUpIcon className="shrink-0 text-accent-text" />
              <span className="truncate" lang="de">
                {detail.title}
              </span>
            </Button>
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-wrap gap-2">
        {detail.documents.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            aria-controls={documentsId}
            onClick={() => jumpTo(documentsId)}
          >
            <DocumentIcon className="text-accent-text" />
            {t('documents.title')}
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          aria-controls={analysisId}
          onClick={() => jumpTo(analysisId)}
        >
          <SparklesIcon className="text-accent-text" />
          {t('analysis.title')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="aria-expanded:bg-accent-soft aria-expanded:text-accent-text"
          aria-expanded={notes.open}
          aria-controls={notes.dockId}
          onClick={notes.onToggle}
        >
          <PencilIcon className="text-fg-muted" />
          {t('detail.notes.title')}
        </Button>
        <StarToggle caseKey={detail.caseKey} starred={detail.starred} />
        <Button size="sm" onClick={() => void openExternal(detail.url)}>
          {t('detail.openOnSite', {
            host:
              detail.source === 'insolvency_sale' ? 'justizonline.gv.at' : 'edikte.justiz.gv.at',
          })}
          <ExternalLinkIcon />
        </Button>
      </div>
    </div>
  )
}

export function DetailHeader({ detail, id }: { detail: ListingDetail; id: string }) {
  const { t } = useTranslation()
  const format = useFormat()
  const address = joinPresent([detail.street, joinPresent([detail.plz, detail.city], ' ')], ', ')
  const district =
    detail.bundesland === 'wien' && detail.bezirk !== null
      ? t('bezirk.full', { number: detail.bezirk, name: bezirkName(detail.bezirk) ?? '' })
      : null
  const location = joinPresent([address, district], ' · ')

  return (
    <header
      id={id}
      tabIndex={-1}
      className="scroll-mt-14 flex items-end justify-between gap-4 rounded-t-lg border border-border bg-linear-to-t from-accent-soft to-surface px-4 sm:px-6"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2 py-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-muted">
          <ListingStatusBadge status={detail.status} />
          <span>{t(`noticeType.${detail.noticeType}`)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {t(`propertyType.${detail.propertyType}`)}
            {detail.categoryLabel !== null && <span lang="de"> ({detail.categoryLabel})</span>}
          </span>
        </div>
        <h1
          lang="de"
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight wrap-anywhere md:text-3xl outline-none"
        >
          {detail.title}
        </h1>
        <p className="flex items-center gap-1.5 text-sm wrap-anywhere text-fg-muted">
          <MapPinIcon className="shrink-0" />
          <span>{location === '' ? t('common.notStated') : location}</span>
        </p>
        {detail.removedAt !== null && (
          <p className="flex items-center gap-2 rounded-md border border-warning-subtle bg-warning-subtle/40 px-4 py-3 text-sm text-warning-text">
            <AlertIcon />
            {t('detail.removed', { date: format.timestamp(detail.removedAt) })}
          </p>
        )}
      </div>
      <PropertyDrawing type={detail.propertyType} className="hidden w-40 shrink-0 md:block" />
    </header>
  )
}
