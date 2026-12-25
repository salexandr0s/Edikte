import { BundeslandSchema } from '@shared/enums'
import type { JsonSource } from '../../../src/main/scraper/client'
import {
  createInsolvencySite,
  readPublicIndex,
  type RegionHint,
} from '../../../src/main/scraper/insolvency/site'
import type { SiteRun } from '../../../src/main/scraper/sync-site'

/** Release maintenance. Request every property regardless of prior region
 * checks. Never include a record number, address, price or report in a build. */
export async function collectVerifiedRegions(source: JsonSource, checkedAt: Date) {
  const regions = new Map<string, RegionHint>()
  const site = createInsolvencySite(source, regions)
  const run: SiteRun = {
    scope: [...BundeslandSchema.options],
    startedAt: checkedAt.toISOString(),
    kind: 'full',
    now: () => checkedAt,
    signal: undefined,
    state: { known: new Map(), lastOkFullRunStartedAt: null, lastOkRunStartedAt: null },
    errors: [],
    report: () => undefined,
    attempt: async (_label, read) => ({ ok: true, value: await read() }),
  }
  const index = await readPublicIndex(run, source)
  if (index.incomplete || index.rows.size === 0) throw Error('Incomplete property index')
  const groups: Record<string, string[]> = {}
  for (const row of index.rows.values()) {
    await site.readPage(run, row)
    const hint = regions.get(row.id)
    if (!hint) throw Error('Property had no region')
    if (!hint.fingerprint) continue
    const keys = (groups[hint.bundesland] ??= [])
    keys.push(hint.fingerprint)
  }
  for (const keys of Object.values(groups)) keys.sort()
  return { checkedAt: run.startedAt, regions: groups }
}
