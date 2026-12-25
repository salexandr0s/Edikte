import { RadioGroup as RadixRadioGroup } from 'radix-ui'
import { useId, type ReactNode } from 'react'
import { cx } from '../../lib/cx'

export interface RadioOption<T extends string> {
  value: T
  label: ReactNode
  description?: ReactNode
  preview?: ReactNode
}

interface RadioGroupProps<T extends string> {
  /** The group's accessible name; shown unless `hideLabel` is set. */
  label: ReactNode
  hideLabel?: boolean
  options: readonly RadioOption<T>[]
  value: T
  onValueChange: (value: T) => void
  disabled?: boolean
  /** Cards form a list of rows. Tiles place a preview above each label. */
  variant?: 'list' | 'cards' | 'tiles'
  'aria-describedby'?: string
  className?: string
}

/**
 * Radio buttons drawn by the app. Arrow keys move the selection; the whole
 * label is the click target.
 */
export function RadioGroup<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onValueChange,
  disabled,
  variant = 'list',
  className,
  ...props
}: RadioGroupProps<T>) {
  const labelId = useId()
  const cards = variant !== 'list'
  const tiles = variant === 'tiles'
  return (
    <div className={cx('flex min-w-0 flex-col', hideLabel ? '' : 'gap-2', className)}>
      <span id={labelId} className={cx('text-sm font-medium text-fg', hideLabel && 'sr-only')}>
        {label}
      </span>
      <RadixRadioGroup.Root
        aria-labelledby={labelId}
        aria-describedby={props['aria-describedby']}
        value={value}
        disabled={disabled}
        onValueChange={(next) => onValueChange(next as T)}
        className={tiles ? 'grid gap-3 sm:grid-cols-3' : 'flex flex-col gap-2'}
      >
        {options.map((option) => {
          const itemId = `${labelId}-${option.value}`
          return (
            <label
              key={option.value}
              htmlFor={itemId}
              className={cx(
                'min-w-0 gap-2 text-sm text-fg',
                tiles ? 'grid grid-cols-[1fr_auto] items-center p-3' : 'flex',
                variant === 'cards' &&
                  'min-h-12 flex-row-reverse items-center justify-between px-4 py-4 short:py-3',
                cards &&
                  'cursor-pointer rounded-md border border-border bg-surface shadow-xs transition-[border-color,background-color,box-shadow] duration-120 hover:border-border-strong has-data-[state=checked]:border-accent-fill has-data-[state=checked]:bg-accent-soft',
                disabled === true && 'cursor-not-allowed opacity-55',
              )}
            >
              {tiles && (
                <span aria-hidden="true" className="col-span-2">
                  {option.preview}
                </span>
              )}
              <RadixRadioGroup.Item
                id={itemId}
                value={option.value}
                className={cx(
                  !cards && 'mt-0.5',
                  tiles && 'col-start-2 row-start-2',
                  'flex size-4 shrink-0 items-center justify-center rounded-full border border-control bg-surface shadow-xs transition-[background-color,border-color,box-shadow] duration-120',
                  'hover:border-fg-muted data-[state=checked]:border-accent-fill data-[state=checked]:bg-accent-fill',
                  'focus-visible:ring-3 focus-visible:ring-ring-soft',
                  'disabled:cursor-not-allowed',
                )}
              >
                <RadixRadioGroup.Indicator className="size-1.5 animate-check-in rounded-full bg-white" />
              </RadixRadioGroup.Item>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className={cx(cards && 'font-medium')}>{option.label}</span>
                {option.description !== undefined && (
                  <span className="text-xs text-fg-muted">{option.description}</span>
                )}
              </span>
            </label>
          )
        })}
      </RadixRadioGroup.Root>
    </div>
  )
}
