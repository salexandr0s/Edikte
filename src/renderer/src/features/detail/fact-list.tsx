import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'

// Keep long addresses and legal terms readable at compact widths.
const COLUMNS = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-2 md:grid-cols-3',
  4: 'grid-cols-2 md:grid-cols-4',
} as const

const WIDE_COLUMNS = {
  3: 'xl:grid-cols-3',
  4: 'xl:grid-cols-4',
  5: 'xl:grid-cols-5',
  6: 'xl:grid-cols-6',
} as const

interface FactListProps {
  columns?: keyof typeof COLUMNS
  /** The count from a window width of 1280 px, where it differs. */
  wideColumns?: keyof typeof WIDE_COLUMNS
  className?: string
  children: ReactNode
}

/** A description list of label and value pairs, laid out in a grid. */
export function FactList({ columns = 2, wideColumns, className, children }: FactListProps) {
  return (
    <dl
      className={cx(
        'grid gap-x-4 gap-y-4 xl:gap-x-6',
        COLUMNS[columns],
        wideColumns !== undefined && WIDE_COLUMNS[wideColumns],
        className,
      )}
    >
      {children}
    </dl>
  )
}

interface FactProps {
  label: ReactNode
  /** Set to "de" for text copied from the site or a Gutachten. */
  lang?: string
  className?: string
  children: ReactNode
}

/**
 * One label with its value. In a FactList the pair shares its two rows with
 * the pairs beside it, so the values line up when one label wraps.
 */
export function Fact({ label, lang, className, children }: FactProps) {
  return (
    <div className={cx('row-span-2 grid min-w-0 grid-cols-1 grid-rows-subgrid gap-y-1', className)}>
      <dt className="self-end text-xs font-medium wrap-anywhere text-fg-muted">{label}</dt>
      <dd lang={lang} className="text-sm wrap-break-word text-fg">
        {children}
      </dd>
    </div>
  )
}

/** Whether site text needs more than one cell of a fact grid to stay readable. */
export function isLongFact(text: string | null): boolean {
  return text !== null && text.length > 40
}

/** A quote copied from the German PDF, shown in German in both UI languages. */
export function GermanQuote({ text, className }: { text: string; className?: string }) {
  return (
    <blockquote
      lang="de"
      className={cx(
        'rounded-r-sm border-l-2 border-accent-subtle bg-bg-muted px-3 py-2 text-xs leading-relaxed wrap-break-word text-fg-muted',
        className,
      )}
    >
      „{text}“
    </blockquote>
  )
}
