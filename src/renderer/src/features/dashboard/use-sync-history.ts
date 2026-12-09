import { useEffect, useState } from 'react'
import type { SyncRunDetail } from '@shared/domain'
import type { AppErrorCode } from '@shared/errors'
import { errorCode, invoke } from '../../lib/bridge'
import { useBridgeEvent } from '../../lib/use-bridge-event'

/** Runs shown at once. A pass over both sources makes two. */
const HISTORY_LIMIT = 10

/** The newest sync runs, newest first. Loads while `active` and again when a sync ends. */
export function useSyncHistory(active: boolean) {
  const [runs, setRuns] = useState<SyncRunDetail[] | null>(null)
  const [error, setError] = useState<AppErrorCode | null>(null)
  const [refreshes, setRefreshes] = useState(0)
  const reload = () => setRefreshes((value) => value + 1)

  useEffect(() => {
    if (!active) return
    let ignore = false
    invoke('sync:history', { limit: HISTORY_LIMIT }).then(
      (data) => {
        if (ignore) return
        setRuns(data)
        setError(null)
      },
      (failure: unknown) => {
        if (!ignore) setError(errorCode(failure))
      },
    )
    return () => {
      ignore = true
    }
  }, [active, refreshes])

  useBridgeEvent(
    'sync:progress',
    (status) => {
      if (status.state === 'idle') reload()
    },
    active,
  )

  return { runs, error, reload }
}
