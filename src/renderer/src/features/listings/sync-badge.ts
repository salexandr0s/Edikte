import type { SyncRunSummary } from '@shared/domain'
import type { BadgeVariant } from '../../components/ui/badge'

/** The badge colour of each run status, shared by the sync bar and the sync history. */
export const RUN_VARIANT: Readonly<Record<SyncRunSummary['status'], BadgeVariant>> = {
  running: 'primary',
  ok: 'success',
  degraded: 'warning',
  failed: 'danger',
  cancelled: 'default',
}
