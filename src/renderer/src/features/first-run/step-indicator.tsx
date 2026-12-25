import { useTranslation } from 'react-i18next'
import { CheckIcon } from '../../components/ui/icons'
import { cx } from '../../lib/cx'

interface StepIndicatorProps {
  steps: ReadonlyArray<{ id: string; label: string }>
  /** Index of the current step. */
  current: number
}

/** Numbered steps; done steps carry a check mark, the current one is bold. */
export function StepIndicator({ steps, current }: StepIndicatorProps) {
  const { t } = useTranslation()
  return (
    <ol aria-label={t('firstRun.steps')} className="mt-4 hidden flex-col md:flex">
      {steps.map(({ id, label }, index) => {
        const done = index < current
        const active = index === current
        return (
          <li
            key={id}
            aria-current={active ? 'step' : undefined}
            className="flex flex-col items-start"
          >
            <span
              className={cx(
                'flex min-h-8 items-center gap-3 text-sm transition-colors',
                active ? 'font-semibold text-accent-text' : 'text-fg-muted',
              )}
            >
              <span
                aria-hidden
                className={cx(
                  'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors duration-160',
                  active && 'bg-accent-fill text-white shadow-raised',
                  done && 'bg-accent-subtle text-accent-subtle-fg',
                  !done && !active && 'bg-surface text-fg-muted ring-1 ring-border',
                )}
              >
                {done ? <CheckIcon className="size-3" strokeWidth={2.25} /> : index + 1}
              </span>
              <span aria-hidden={done}>{label}</span>
              {done && <span className="sr-only">{t('firstRun.stepDone', { step: label })}</span>}
            </span>
            {index < steps.length - 1 && (
              <span
                aria-hidden
                className={cx(
                  'ml-4 h-5 w-px transition-colors',
                  done ? 'bg-accent-fill' : 'bg-border-strong',
                )}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}
