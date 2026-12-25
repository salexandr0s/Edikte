import { Collapsible as RadixCollapsible } from 'radix-ui'
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { AppErrorCode } from '@shared/errors'
import { Button } from '../../components/ui/button'
import { Collapsible, CollapsibleContent } from '../../components/ui/collapsible'
import { Textarea } from '../../components/ui/field'
import { CheckIcon, ChevronUpIcon, PencilIcon } from '../../components/ui/icons'
import { useToast } from '../../components/ui/toast'
import { errorCode, invoke } from '../../lib/bridge'
import { cx } from '../../lib/cx'
import { useFormat } from '../../lib/format'
import { createSaveQueue } from '../../lib/save-queue'

/** The limit of userState:update. */
const MAX_NOTES = 10_000

type SaveState =
  { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'failed'; code: AppErrorCode }

interface NotesDockProps {
  /** The dock's element id, for the `aria-controls` of other buttons that open it. */
  id: string
  caseKey: string
  /** Notes as loaded. Later reloads do not replace what the user is typing. */
  initialNotes: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Personal notes for the case, in a bar that stays at the bottom of the screen
 * and opens upwards. The closed bar shows the first line. Notes are saved on
 * blur, with the Save button, with Escape and when the screen closes. Saves
 * run one at a time and end with the latest text.
 */
export function NotesDock({ id, caseKey, initialNotes, open, onOpenChange }: NotesDockProps) {
  const { t } = useTranslation()
  const toast = useToast()
  const format = useFormat()
  const [draft, setDraft] = useState(initialNotes)
  const [saved, setSaved] = useState(initialNotes)
  const [save, setSave] = useState<SaveState>({ kind: 'idle' })
  // The queue outlives the dock, so a save still runs after the user goes Back.
  const [queue] = useState(() =>
    createSaveQueue({
      send: (notes: string) => invoke('userState:update', { caseKey, notes }),
      onSaved: (state) => {
        setSaved(state.notes)
        setSave({ kind: 'saved' })
      },
      onFailed: (error) => {
        const code = errorCode(error)
        setSave({ kind: 'failed', code })
        // The screen may be closed by now, so a toast reports the failure as well.
        toast({
          kind: 'error',
          title: t('detail.notes.saveFailed'),
          description: t(`errors.${code}`),
        })
      },
    }),
  )
  const dirty = draft !== saved
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  // The button that opened the dock: its own bar or the one in the header.
  const openerRef = useRef<HTMLElement | null>(null)

  function store() {
    // During a save the queue decides whether the text needs another one.
    if (!dirty && save.kind !== 'saving') return
    setSave({ kind: 'saving' })
    queue(draft)
  }

  // Leaving the screen without a blur, or during a save, still stores the last text.
  const storeOnClose = useEffectEvent(store)
  useEffect(() => () => storeOnClose(), [])

  // Opening puts the cursor in the field. The page does not scroll: the dock is in view.
  useEffect(() => {
    const field = fieldRef.current
    // StrictMode runs this twice; the second time the field already has the focus.
    if (!open || field === null || document.activeElement === field) return
    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
  }, [open])

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return
    store()
    onOpenChange(false)
    // Back to the button that opened the dock, unless the user has scrolled it away.
    const opener = openerRef.current
    const target = opener !== null && isOnScreen(opener) ? opener : toggleRef.current
    target?.focus({ preventScroll: true })
  }

  const firstLine = draft.split('\n').find((line) => line.trim() !== '')
  const titleId = `${id}-title`
  const previewId = `${id}-preview`
  const helpId = `${id}-help`
  const statusId = `${id}-status`

  return (
    <div className="sticky bottom-0 z-(--edk-z-sticky) mx-auto w-full max-w-7xl px-4 sm:px-6 xl:px-8">
      <Collapsible asChild open={open} onOpenChange={onOpenChange}>
        <section
          id={id}
          aria-labelledby={titleId}
          className="rounded-t-lg border border-b-0 border-border bg-surface-elevated shadow-md"
          onKeyDown={closeOnEscape}
        >
          <div className="relative flex h-12 min-w-0 items-center gap-3 rounded-t-lg px-5 text-sm transition-colors duration-120 hover:bg-surface-hover">
            <h2 className="shrink-0">
              <RadixCollapsible.Trigger
                ref={toggleRef}
                aria-describedby={open ? undefined : previewId}
                className="flex items-center gap-3 rounded-sm font-semibold after:absolute after:inset-0"
              >
                <PencilIcon className="text-accent-text" />
                <span id={titleId}>{t('detail.notes.title')}</span>
              </RadixCollapsible.Trigger>
            </h2>
            {!open && (
              <span id={previewId} className="min-w-0 truncate text-fg-muted">
                {firstLine?.trim() ?? t('detail.notes.empty')}
              </span>
            )}
            {/* Screen readers get the status from the live region below. */}
            <span
              aria-hidden="true"
              className={cx(
                'ml-auto flex shrink-0 items-center gap-1.5 text-xs',
                save.kind === 'failed' ? 'text-danger-text' : 'text-fg-muted',
              )}
            >
              <SaveStatus state={save} dirty={dirty} brief />
            </span>
            <ChevronUpIcon
              className={cx(
                'shrink-0 text-fg-muted transition-transform duration-160 ease-standard',
                open && 'rotate-180',
              )}
            />
          </div>
          <CollapsibleContent>
            <div className="flex flex-col gap-2 px-5 pb-4">
              <label htmlFor={`${id}-field`} className="sr-only">
                {t('detail.notes.label')}
              </label>
              <Textarea
                ref={fieldRef}
                id={`${id}-field`}
                rows={5}
                value={draft}
                maxLength={MAX_NOTES}
                aria-describedby={`${helpId} ${statusId}`}
                className="resize-none"
                onChange={(event) => setDraft(event.target.value)}
                onBlur={store}
              />
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p id={helpId} className="text-xs text-fg-muted">
                  {t('detail.notes.help')}
                </p>
                <div className="ml-auto flex items-center gap-3">
                  <span className="text-xs text-fg-muted tabular-nums">
                    {t('detail.notes.length', {
                      used: format.number(draft.length),
                      max: format.number(MAX_NOTES),
                    })}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!dirty}
                    loading={save.kind === 'saving'}
                    onClick={store}
                  >
                    {t('common.save')}
                  </Button>
                </div>
              </div>
            </div>
          </CollapsibleContent>
          <p id={statusId} aria-live="polite" className="sr-only">
            <SaveStatus state={save} dirty={dirty} />
          </p>
        </section>
      </Collapsible>
    </div>
  )
}

/** Whether the element can be seen: not scrolled out of view and not covered. */
function isOnScreen(element: HTMLElement): boolean {
  if (!element.isConnected) return false
  const { left, top, width, height } = element.getBoundingClientRect()
  const hit = document.elementFromPoint(left + width / 2, top + height / 2)
  return hit !== null && element.contains(hit)
}

interface SaveStatusProps {
  state: SaveState
  dirty: boolean
  /** Leaves the error's detail out; the bar has no room for it. */
  brief?: boolean
}

function SaveStatus({ state, dirty, brief = false }: SaveStatusProps) {
  const { t } = useTranslation()
  switch (state.kind) {
    case 'saving':
      return t('detail.notes.saving')
    case 'failed':
      return brief
        ? t('detail.notes.saveFailed')
        : `${t('detail.notes.saveFailed')} ${t(`errors.${state.code}`)}`
    case 'saved':
    case 'idle':
      if (dirty) return t('detail.notes.unsaved')
      if (state.kind === 'idle') return null
      return (
        <>
          <CheckIcon className="text-success-text" />
          {t('detail.notes.saved')}
        </>
      )
  }
}
