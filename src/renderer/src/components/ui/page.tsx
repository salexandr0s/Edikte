import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'

interface PageProps {
  /** Form pages include room for a section index. */
  width?: 'wide' | 'form' | 'narrow'
  className?: string
  children: ReactNode
}

/** A screen's column, so every screen has the same gutters and rhythm. */
export function Page({ width = 'wide', className, children }: PageProps) {
  return (
    <div
      className={cx(
        'mx-auto flex w-full flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-6 xl:px-8 xl:py-8',
        width === 'wide' ? 'max-w-7xl' : width === 'form' ? 'max-w-6xl' : 'max-w-3xl',
        className,
      )}
    >
      {children}
    </div>
  )
}

interface PageHeaderProps {
  title: ReactNode
  /** For `aria-labelledby` on the screen's main region or table. */
  titleId?: string
  /** Result count displayed beside the heading, outside its accessible name. */
  count?: ReactNode
  description?: ReactNode
  /** A back button above the title. */
  back?: ReactNode
  /** Buttons and status on the right; the group moves under the title when space runs out. */
  actions?: ReactNode
  /** Further lines under the description. */
  children?: ReactNode
}

/**
 * The screen title. The shell moves focus to this h1 after a screen change,
 * so it takes focus but shows no ring.
 */
export function PageHeader({
  title,
  titleId,
  count,
  description,
  back,
  actions,
  children,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-3">
      {back !== undefined && <div className="-ml-3 self-start">{back}</div>}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1
              id={titleId}
              tabIndex={-1}
              className="text-2xl font-semibold tracking-tight wrap-anywhere outline-none sm:text-3xl"
            >
              {title}
            </h1>
            {count}
          </div>
          {description !== undefined && <p className="text-sm text-fg-muted">{description}</p>}
          {children}
        </div>
        {actions !== undefined && (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">{actions}</div>
        )}
      </div>
    </header>
  )
}
