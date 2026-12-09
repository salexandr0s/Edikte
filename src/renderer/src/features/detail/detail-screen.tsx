import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/button'
import { EmptyState } from '../../components/ui/empty-state'
import { AlertCircleIcon, SearchIcon } from '../../components/ui/icons'
import { Skeleton } from '../../components/ui/skeleton'
import { AnalysisCard } from './analysis/analysis-card'
import { AreaCandidatesCard } from './area-candidates-card'
import { AuctionFacts } from './auction-facts'
import { BackToListButton, DetailHeader } from './detail-header'
import { DocumentsCard } from './documents-card'
import { EdictLabelsCard } from './edict-labels-card'
import { KeyFigures } from './key-figures'
import { InsolvencyCard } from './insolvency-card'
import { KurzgutachtenCard } from './kurzgutachten-card'
import { NotesDock } from './notes-dock'
import { RelatedCard } from './related-card'
import { useListingDetail } from './use-listing-detail'

// The screen is at least as tall as the window, so the notes dock sits at the
// bottom edge on a short page as well.
const SCREEN = 'flex min-h-full flex-col'
const PAGE = 'mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 py-6'
// A band is one card across the page or two cards of the same height, so no
// part of the scroll has a card beside an empty column.
const OVERVIEW = 'grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-6'
const HALVES = 'grid grid-cols-2 gap-6'

/**
 * One listing as a stack of bands: title and key figures, then the edict facts
 * beside the documents, the AI analysis across the page, the Kurzgutachten
 * beside the area values, and the other edicts of the case. The notes stay in
 * a dock at the bottom of the screen.
 */
export function DetailScreen({ id, onBack }: { id: string; onBack: () => void }) {
  const { t } = useTranslation()
  const { state, reload, retry } = useListingDetail(id)
  const notesDockId = useId()
  const [notesOpen, setNotesOpen] = useState(false)
  const back = onBack

  if (state.status !== 'ready') {
    return (
      <div className={PAGE}>
        <div className="self-start">
          <BackToListButton onBack={back} />
        </div>
        {state.status === 'loading' ? (
          <DetailSkeleton label={t('common.loading')} />
        ) : state.code === 'not_found' ? (
          <EmptyState
            icon={<SearchIcon />}
            title={t('detail.notFoundTitle')}
            description={t('errors.not_found')}
            action={<Button onClick={back}>{t('common.back')}</Button>}
          />
        ) : (
          <EmptyState
            icon={<AlertCircleIcon />}
            title={t('detail.loadFailed')}
            description={t(`errors.${state.code}`)}
            action={<Button onClick={retry}>{t('common.retry')}</Button>}
          />
        )}
      </div>
    )
  }

  const { detail, reloadError } = state
  return (
    <div className={SCREEN}>
      <div className={PAGE}>
        <DetailHeader
          detail={detail}
          onBack={back}
          notes={{
            dockId: notesDockId,
            open: notesOpen,
            onToggle: () => setNotesOpen((open) => !open),
          }}
        />
        <KeyFigures detail={detail} />
        <div className={OVERVIEW}>
          <AuctionFacts detail={detail} />
          <DocumentsCard documents={detail.documents} />
        </div>
        {detail.insolvency !== null && <InsolvencyCard facts={detail.insolvency} />}
        <AnalysisCard detail={detail} reload={reload} reloadError={reloadError} />
        {detail.kurzgutachten === null ? (
          <AreaCandidatesCard detail={detail} />
        ) : (
          <div className={HALVES}>
            <KurzgutachtenCard facts={detail.kurzgutachten} source={detail.source} />
            <AreaCandidatesCard detail={detail} />
          </div>
        )}
        {detail.related.length > 0 && <RelatedCard related={detail.related} />}
        {Object.keys(detail.rawLabels).length > 0 && <EdictLabelsCard labels={detail.rawLabels} />}
      </div>
      {/* A new case gets a new dock; the old one still saves its last text. */}
      <NotesDock
        key={detail.caseKey}
        id={notesDockId}
        caseKey={detail.caseKey}
        initialNotes={detail.notes}
        open={notesOpen}
        onOpenChange={setNotesOpen}
      />
    </div>
  )
}

const FRAME = 'rounded-lg border border-border bg-surface'

/** The page's outline while the listing loads, so nothing jumps when it arrives. */
function DetailSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <Skeleton className="h-6 w-48 rounded-full" />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-5 w-1/2" />
      </div>
      <div aria-hidden="true" className={`${FRAME} grid grid-cols-4 divide-x divide-border`}>
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="flex flex-col gap-2 px-5 py-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-28" />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className={OVERVIEW}>
        <div className={`${FRAME} flex flex-col gap-5 p-6`}>
          <Skeleton className="h-5 w-32" />
          <div className="grid grid-cols-3 gap-x-6 gap-y-5">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <div key={index} className="flex flex-col gap-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-28" />
              </div>
            ))}
          </div>
        </div>
        <div className={`${FRAME} flex flex-col gap-4 p-6`}>
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
      <div aria-hidden="true" className={`${FRAME} flex h-96 flex-col gap-4 p-6`}>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  )
}
