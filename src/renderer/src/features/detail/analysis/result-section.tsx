import { useId, type ReactNode } from 'react'
import type { AnalysisRecord } from '@shared/analysis-schema'
import { checkedSource } from '../detail-helpers'
import { GermanQuote } from '../fact-list'
import { PageLink } from '../page-link'
import { EvidenceBadge } from './evidence-badge'

/** The run that page links and evidence badges refer to. */
export interface ResultSource {
  /** Page numbers refer to `record.documentId`, the Langgutachten the run read. */
  record: AnalysisRecord
}

/**
 * Two result sections side by side. Rows inside a section use the same halves,
 * so the right-hand parts line up down the card.
 */
export const HALVES = 'grid gap-5 md:grid-cols-2 lg:gap-x-8'

/**
 * A titled part of the result. Beside other sections, the title and the body
 * share their two rows, so the bodies start level when one title wraps.
 */
export function ResultSection({ title, children }: { title: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="row-span-2 grid min-w-0 grid-cols-1 grid-rows-subgrid gap-y-3"
    >
      <h3 id={id} className="text-base font-semibold tracking-tight">
        {title}
      </h3>
      <div className="flex min-w-0 flex-col gap-3">{children}</div>
    </section>
  )
}

interface SourceLineProps {
  source: ResultSource
  /** Evidence path into the result, e.g. "risks.2". */
  path: string
  page: number | null
  quote: string | null
}

/** Page link, evidence badge and German quote of one value in the result. */
export function SourceLine({ source, path, page, quote }: SourceLineProps) {
  const checked = checkedSource(source.record, path, page)
  if (checked.page === null && quote === null && checked.status === null) return null
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {(checked.page !== null || checked.status !== null) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <PageLink documentId={source.record.documentId} page={checked.page} />
          {checked.status !== null && <EvidenceBadge status={checked.status} />}
        </div>
      )}
      {quote !== null && <GermanQuote text={quote} />}
    </div>
  )
}
