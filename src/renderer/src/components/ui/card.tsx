import { useId, type ReactNode } from 'react'
import { cx } from '../../lib/cx'

interface CardProps {
  /** Optional target for a keyboard-accessible jump to this section. */
  id?: string
  icon?: ReactNode
  title?: ReactNode
  /** One line under the title on what the card holds. */
  description?: ReactNode
  /** Buttons or links shown next to the title. */
  actions?: ReactNode
  className?: string
  children: ReactNode
}

/** card.v1 default variant, as a labelled section. */
export function Card({ id, icon, title, description, actions, className, children }: CardProps) {
  const titleId = useId()
  const hasHeader = title !== undefined || actions !== undefined
  return (
    <section
      id={id}
      tabIndex={id === undefined ? undefined : -1}
      aria-labelledby={title === undefined ? undefined : titleId}
      className={cx(
        'min-w-0 rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-6',
        className,
      )}
    >
      {hasHeader && (
        <header className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          {title !== undefined && (
            <div className="flex min-w-0 flex-1 basis-40 flex-col gap-1.5">
              <h2
                id={titleId}
                className="flex items-center gap-2 text-lg font-semibold tracking-tight wrap-anywhere"
              >
                {icon && <span className="text-accent-text [&_svg]:size-5">{icon}</span>}
                {title}
              </h2>
              {description !== undefined && <p className="text-sm text-fg-muted">{description}</p>}
            </div>
          )}
          {actions !== undefined && (
            <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>
          )}
        </header>
      )}
      {children}
    </section>
  )
}
