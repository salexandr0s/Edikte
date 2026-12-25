import { BundeslandSchema } from '@shared/enums'
import snapshot from './region-snapshot.json'
import type { RegionHint } from './site'

// Only opaque fingerprints of index entries, grouped by the region verified on
// the corresponding notice. They cannot add an entry to today's live index.
// A new or edited entry always falls back to the notice itself.
const regions = new Map<string, RegionHint['bundesland']>()
for (const [region, keys] of Object.entries<string[]>(snapshot.regions)) {
  const name = region === 'abroad' ? region : BundeslandSchema.parse(region)
  for (const key of keys) {
    if (regions.has(key)) throw new Error('Duplicate JustizOnline region fingerprint')
    regions.set(key, name)
  }
}

export function verifiedRegion(fingerprint: string) {
  const bundesland = regions.get(fingerprint)
  return bundesland === undefined ? undefined : { bundesland, checkedAt: snapshot.checkedAt }
}
