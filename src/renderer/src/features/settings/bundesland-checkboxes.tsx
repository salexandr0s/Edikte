import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { BundeslandSchema, type Bundesland } from '@shared/enums'
import { Checkbox } from '../../components/ui/checkbox'
import { Legend } from '../../components/ui/field'

interface BundeslandCheckboxesProps {
  legend: string
  help?: string
  selected: readonly Bundesland[]
  disabled?: boolean
  /** Shown below the boxes and announced, e.g. when none is ticked. */
  error?: string
  onToggle: (land: Bundesland, checked: boolean) => void
}

/** One checkbox per Bundesland, used in Settings and in the first-run sync step. */
export function BundeslandCheckboxes({
  legend,
  help,
  selected,
  disabled,
  error,
  onToggle,
}: BundeslandCheckboxesProps) {
  const { t } = useTranslation()
  const id = useId()
  const helpId = help === undefined ? undefined : `${id}-help`
  const errorId = error === undefined ? undefined : `${id}-error`
  const describedBy = [errorId, helpId].filter(Boolean).join(' ')

  return (
    <fieldset
      aria-invalid={error !== undefined || undefined}
      className="min-w-0 rounded-md aria-invalid:outline-2 aria-invalid:outline-offset-4 aria-invalid:outline-danger-text"
      aria-describedby={describedBy === '' ? undefined : describedBy}
    >
      <Legend className="mb-1.5">{legend}</Legend>
      <div className="flex flex-col gap-3">
        {help !== undefined && (
          <p id={helpId} className="text-xs text-fg-muted">
            {help}
          </p>
        )}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-x-1.5 gap-y-1.5 sm:grid-cols-3 short:gap-y-1">
          {BundeslandSchema.options.map((land) => (
            <Checkbox
              key={land}
              className="rounded-sm px-1.5 py-1.5 transition-colors hover:bg-surface-hover has-data-[state=checked]:bg-accent-soft short:py-0.5"
              label={t(`bundesland.${land}`)}
              checked={selected.includes(land)}
              disabled={disabled}
              onCheckedChange={(checked) => onToggle(land, checked)}
            />
          ))}
        </div>
        {error !== undefined && (
          <p id={errorId} role="alert" className="text-sm text-danger-text">
            {error}
          </p>
        )}
      </div>
    </fieldset>
  )
}
