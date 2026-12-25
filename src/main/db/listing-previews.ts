import type { Bundesland, EdictSource } from '@shared/enums'
import type { AppDatabase } from './client'
import type { ListingEdict } from './records'

export interface ListingPreview {
  listing: ListingEdict
  open: () => Promise<string>
}

// A search index is enough to browse, but is never a durable edict. Only the
// views in this window use it. It cannot affect alerts or sync history.
const active = new WeakMap<AppDatabase, Map<string, ListingPreview>>()

export function startPreviews(db: AppDatabase) {
  const entries = new Map<string, ListingPreview>()
  active.set(db, entries)
  return entries
}

export function endPreviews(db: AppDatabase): void {
  active.delete(db)
}

export function visiblePreviews(
  db: AppDatabase,
  scope: readonly Bundesland[],
  sources: readonly EdictSource[],
) {
  return Array.from(active.get(db)?.values() ?? [], ({ listing }) => listing).filter(
    (row) =>
      row.bundesland !== null && scope.includes(row.bundesland) && sources.includes(row.source),
  )
}

export async function resolvePreview(db: AppDatabase, id: string): Promise<void> {
  const entry = active.get(db)?.get(id)
  if (entry) await entry.open()
}

export async function resolveCaseKey(db: AppDatabase, caseKey: string): Promise<string> {
  const entries = active.get(db)
  if (entries)
    for (const entry of entries.values()) {
      if (entry.listing.caseKey === caseKey) return entry.open()
    }
  return caseKey
}
