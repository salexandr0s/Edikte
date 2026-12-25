import { ToggleGroup } from 'radix-ui'
import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'

export interface Segment<T extends string> {
  value: T
  label: ReactNode
  /** The accessible name when the label is an icon. */
  'aria-label'?: string
  title?: string
}

interface SegmentedControlProps<T extends string> {
  'aria-label': string
  segments: readonly Segment<T>[]
  value: T
  onValueChange: (value: T) => void
  size?: 'sm' | 'md'
  /** Segments share the width instead of fitting their labels. */
  fill?: boolean
  disabled?: boolean
  className?: string
}

/**
 * One choice from a few, side by side. The chosen segment is raised; a click
 * on it keeps it chosen, so there is always a value.
 */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onValueChange,
  size = 'md',
  fill = false,
  disabled,
  className,
  ...aria
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      disabled={disabled}
      value={value}
      onValueChange={(next) => {
        if (next !== '') onValueChange(next as T)
      }}
      aria-label={aria['aria-label']}
      className={cx(
        'max-w-full shrink-0 items-stretch rounded-md bg-fill-muted p-0.5 ring-1 ring-border ring-inset',
        size === 'sm' ? 'min-h-8' : 'min-h-10',
        fill ? 'grid w-full auto-cols-fr grid-flow-col' : 'inline-flex',
        className,
      )}
    >
      {segments.map((segment) => (
        <ToggleGroup.Item
          key={segment.value}
          value={segment.value}
          aria-label={segment['aria-label']}
          title={segment.title}
          className={cx(
            'inline-flex items-center justify-center gap-1.5 rounded-sm text-sm font-medium hyphens-auto text-fg-muted transition-[background-color,color,box-shadow] duration-120 select-none',
            size === 'sm' ? 'px-2 lg:px-3' : 'px-2 py-1 lg:px-3',
            'hover:text-fg data-[state=on]:bg-surface data-[state=on]:text-accent-text data-[state=on]:shadow-sm',
            'focus-visible:relative focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55',
          )}
        >
          {segment.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
