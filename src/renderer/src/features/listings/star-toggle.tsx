import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/button'
import { StarIcon } from '../../components/ui/icons'
import { useToast } from '../../components/ui/toast'
import { errorCode, invoke } from '../../lib/bridge'
import { cx } from '../../lib/cx'

interface StarToggleProps {
  caseKey: string
  starred: boolean
  /** Cards name the property in the icon button's accessible label. */
  listingTitle?: string
}

/** Stars the case. Shows the new state at once and reverts it when saving fails. */
export function StarToggle({ caseKey, starred, listingTitle }: StarToggleProps) {
  const { t } = useTranslation()
  const toast = useToast()
  const [optimistic, setOptimistic] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  // A refresh can come from another card for the same property. Once the
  // saved value has arrived, follow the server again.
  if (!saving && optimistic === starred) setOptimistic(null)
  const shown = optimistic ?? starred
  const label =
    listingTitle === undefined ? undefined : t('listings.row.star', { title: listingTitle })

  async function toggle() {
    if (saving) return
    const next = !shown
    setOptimistic(next)
    setSaving(true)
    try {
      const state = await invoke('userState:update', { caseKey, starred: next })
      setOptimistic(state.starred)
    } catch (error) {
      setOptimistic(null)
      toast({
        kind: 'error',
        title: t('detail.starFailed'),
        description: t(`errors.${errorCode(error)}`),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Button
      variant={label === undefined ? 'outline' : 'ghost'}
      size={label === undefined ? 'sm' : 'icon-sm'}
      aria-label={label}
      title={label}
      aria-pressed={shown}
      className={cx(
        label !== undefined && 'z-1 hover:bg-surface',
        shown && label === undefined && 'border-warning-subtle bg-warning-subtle/40',
      )}
      onClick={() => void toggle()}
    >
      <StarIcon filled={shown} className={shown ? 'text-warning-text' : 'text-fg-muted'} />
      {label === undefined && t('detail.star')}
    </Button>
  )
}
