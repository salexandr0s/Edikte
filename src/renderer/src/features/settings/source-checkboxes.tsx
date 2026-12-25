import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { EdictSourceSchema, type EdictSource } from '@shared/enums'
import { Checkbox } from '../../components/ui/checkbox'
import { Legend } from '../../components/ui/field'

interface SourceCheckboxesProps {
  selected: readonly EdictSource[]
  disabled?: boolean
  error?: string
  onToggle: (source: EdictSource, checked: boolean) => void
}

/** Source scope, shared by settings and first-run setup. */
export function SourceCheckboxes({ selected, disabled, error, onToggle }: SourceCheckboxesProps) {
  const { t } = useTranslation()
  const id = useId()
  const errorId = error === undefined ? undefined : `${id}-error`
  return (
    <fieldset
      aria-invalid={error !== undefined || undefined}
      className="min-w-0 rounded-md aria-invalid:outline-2 aria-invalid:outline-offset-4 aria-invalid:outline-danger-text"
      aria-describedby={errorId}
    >
      <Legend className="mb-1.5">{t('settings.data.sources')}</Legend>
      <div className="flex flex-col gap-3">
        <div className="grid gap-2 sm:grid-cols-2">
          {EdictSourceSchema.options.map((source) => (
            <Checkbox
              key={source}
              className="rounded-md border border-border px-3 py-3 short:py-2 transition-colors hover:border-border-strong has-[[data-state=checked]]:border-accent/50 has-[[data-state=checked]]:bg-accent-soft"
              label={t(`edictSource.${source}`)}
              checked={selected.includes(source)}
              disabled={disabled}
              onCheckedChange={(checked) => onToggle(source, checked)}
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
