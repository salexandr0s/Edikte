import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cx } from '../../lib/cx'

interface SectionIndexProps {
  label: string
  sections: readonly {
    id: string
    label: string
    icon: ReactNode
    indicator?: { count: number; description: string }
  }[]
  className?: string
}

/** In-page links for a long form. Keep every field mounted, including unsaved edits. */
export function SectionIndex({ label, sections, className }: SectionIndexProps) {
  const ref = useRef<HTMLElement>(null)
  const [active, setActive] = useState(sections[0]?.id)
  const selected = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const viewport = ref.current?.closest<HTMLElement>('[data-scroll-viewport]')
    if (!viewport) return
    const targets = sections.flatMap(({ id }) => document.getElementById(id) ?? [])
    function update() {
      if (!viewport) return
      const top = viewport.getBoundingClientRect().top
      const end = viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 1
      // More than one short section can share the last viewport. Keep a section
      // explicitly chosen there active until the user scrolls away.
      if (end && selected.current && selected.current.getBoundingClientRect().top >= top) return
      selected.current = null
      const current =
        end && viewport.scrollTop > 0
          ? targets.at(-1)
          : targets.findLast((node) => node.getBoundingClientRect().top <= top + 48)
      setActive((current ?? targets[0])?.id)
    }
    const observer = new ResizeObserver(update)
    observer.observe(viewport)
    for (const target of targets) observer.observe(target)
    viewport.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      viewport.removeEventListener('scroll', update)
    }
  }, [sections])

  function jump(id: string) {
    const target = document.getElementById(id)
    if (!target) return
    selected.current = target
    setActive(id)
    target.focus({ preventScroll: true })
    // Limit the jump to this form, including when it sits inside a modal.
    const viewport = ref.current?.closest<HTMLElement>('[data-scroll-viewport]')
    if (!viewport) return
    const margin = parseFloat(getComputedStyle(target).scrollMarginTop)
    viewport.scrollBy({
      top: target.getBoundingClientRect().top - viewport.getBoundingClientRect().top - margin,
    })
  }

  return (
    <nav
      ref={ref}
      aria-label={label}
      className={cx(
        'flex flex-wrap gap-1 self-start md:sticky md:flex-col md:flex-nowrap',
        className,
      )}
    >
      {sections.map(({ id, label, icon, indicator }) => (
        <button
          key={id}
          type="button"
          aria-controls={id}
          aria-description={indicator?.description}
          aria-current={active === id ? 'location' : undefined}
          onClick={() => jump(id)}
          className="flex min-h-10 shrink-0 items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-fg-muted transition-colors hover:bg-fill-muted hover:text-fg active:bg-fill-muted-hover aria-[current=location]:bg-accent-soft aria-[current=location]:text-accent-text"
        >
          {icon}
          <span className="min-w-0 wrap-anywhere">{label}</span>
          {indicator && (
            <span
              aria-hidden
              className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent-subtle px-1 text-xs font-semibold text-accent-subtle-fg tabular-nums"
            >
              {indicator.count}
            </span>
          )}
        </button>
      ))}
    </nav>
  )
}
