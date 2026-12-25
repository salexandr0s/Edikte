import { useTranslation } from 'react-i18next'
import type { AnalysisRecord } from '@shared/analysis-schema'
import type { EdictSource, RiskLevel } from '@shared/enums'
import { Badge, type BadgeVariant } from '../../../components/ui/badge'
import { CrossChecks, ReadingGaps, RunDetails } from './checks'
import {
  AreasSection,
  OwnershipSection,
  PropertySection,
  TenancySection,
  ValuationSection,
} from './result-facts'
import { HALVES, ResultSection, type ResultSource } from './result-section'
import { FindingList, RiskList } from './risks-and-findings'

const CONFIDENCE_VARIANTS: Readonly<Record<RiskLevel, BadgeVariant>> = {
  high: 'success',
  medium: 'warning',
  low: 'danger',
}

// The result is a stack of bands with a rule between them. A band is one
// section or a row of sections.
const BANDS = 'flex flex-col gap-6 [&>*+*]:border-t [&>*+*]:border-border [&>*+*]:pt-6'
const LEAD =
  'grid gap-5 rounded-md bg-accent-soft/60 p-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-8 lg:p-5'
const THIRDS = 'grid gap-5 md:grid-cols-3 lg:gap-x-8'

/**
 * A finished run, most urgent first: the summary beside the checks against
 * the edict, the risks, what stays on the property or is owed, then the facts
 * and the areas. AI output is untrusted, so every value renders as plain text.
 * Page links open the Langgutachten the run read.
 */
export function AnalysisResult({
  record,
  edictSource,
}: {
  record: AnalysisRecord
  edictSource: EdictSource
}) {
  const { t, i18n } = useTranslation()
  const { result } = record
  if (result === null) return <p className="text-sm text-fg-muted">{t('analysis.noResult')}</p>
  const german = i18n.language === 'de'
  const source: ResultSource = { record }

  const summary = (
    <ResultSection title={t('analysis.summary')}>
      <p className="max-w-3xl text-base leading-relaxed">
        {german ? result.summary_de : result.summary_en}
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Badge variant={CONFIDENCE_VARIANTS[result.confidence]}>
          {t('analysis.confidence', { level: t(`riskLevel.${result.confidence}`) })}
        </Badge>
        <span className="text-xs text-fg-muted">{t('analysis.confidenceHint')}</span>
      </div>
      <ReadingGaps result={result} record={record} />
    </ResultSection>
  )

  return (
    <div className="flex flex-col gap-6">
      {record.stale && <StaleAnalysisNotice />}
      <div className={BANDS}>
        {record.crossChecks.length === 0 ? (
          <div className="rounded-md bg-accent-soft/60 p-4 lg:p-5">{summary}</div>
        ) : (
          <div className={LEAD}>
            {summary}
            <CrossChecks checks={record.crossChecks} />
          </div>
        )}
        <RiskList result={result} source={source} german={german} />
        <div className={THIRDS}>
          <FindingList
            kind="encumbrances"
            result={result}
            source={source}
            german={german}
            title={
              edictSource === 'insolvency_sale'
                ? t('analysis.findings.noticeEncumbrances')
                : undefined
            }
          />
          <FindingList kind="arrears" result={result} source={source} german={german} />
          <FindingList kind="defects" result={result} source={source} german={german} />
        </div>
        <div className={HALVES}>
          <ValuationSection result={result} source={source} />
          <TenancySection result={result} source={source} />
        </div>
        <div className={HALVES}>
          <PropertySection result={result} />
          <OwnershipSection result={result} />
        </div>
        <AreasSection result={result} source={source} />
        <RunDetails record={record} />
      </div>
    </div>
  )
}

export function StaleAnalysisNotice({ previous = false }: { previous?: boolean }) {
  const { t } = useTranslation()
  return (
    <div
      role="note"
      className="flex flex-col gap-2 rounded-md border border-warning-subtle bg-warning-subtle/40 p-4 text-sm"
    >
      <div>
        <Badge variant="warning">
          {t(previous ? 'analysis.stale.previous' : 'analysis.stale.label')}
        </Badge>
      </div>
      <p>{t('analysis.stale.reason')}</p>
      <p className="text-fg-muted">{t('analysis.stale.values')}</p>
    </div>
  )
}
