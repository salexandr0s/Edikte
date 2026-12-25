import { writeFile } from 'node:fs/promises'
import { describe, it, expect } from 'vitest'
import { version } from '../../../package.json'
import { EdikteClient } from '../../../src/main/scraper/client'
import { parseInsolvencySearchPage } from '../../../src/main/scraper/insolvency/search'
import { verifiedRegion } from '../../../src/main/scraper/insolvency/region-snapshot'
import snapshot from '../../../src/main/scraper/insolvency/region-snapshot.json'
import { collectVerifiedRegions } from './region-snapshot'

describe('release region lookup', () => {
  it('only contains version digests and regions', () => {
    const seen = new Set<string>()
    for (const [region, keys] of Object.entries<string[]>(snapshot.regions)) {
      for (const key of keys) {
        expect(key).toMatch(/^[a-zA-Z0-9_-]{43}$/)
        expect(seen.has(key)).toBe(false)
        seen.add(key)
        expect(verifiedRegion(key)).toEqual({ bundesland: region, checkedAt: snapshot.checkedAt })
      }
    }
    expect(seen.size).toBeGreaterThan(0)
    expect(verifiedRegion('unknown')).toBeUndefined()
  })

  it('invalidates an entry on changes to its ID, date, category or property address', () => {
    const versionOf = (
      id = 42,
      date = '2026-10-10',
      type = 'Haus',
      place = '1030 Wien, Österreich',
    ) =>
      parseInsolvencySearchPage({
        page: 1,
        pageSize: 100,
        total: 1,
        incompleteResult: false,
        edikte: [
          {
            id,
            type: 'MV',
            ediktSubType: 'Liegenschaft',
            publishedAt: '2026-09-10',
            updatedAt: date,
            primaryInfos: { values: [{ info: type }, { info: place }] },
          },
        ],
      }).rows[0]?.summary?.fingerprint
    const versions = [
      versionOf(),
      versionOf(43),
      versionOf(42, '2026-10-15'),
      versionOf(42, undefined, 'Wohnung'),
      versionOf(42, undefined, undefined, '8010 Graz, Österreich'),
    ]
    expect(versions).not.toContain(undefined)
    expect(new Set(versions).size).toBe(5)
  })
})

// Explicit release task only. The regular live test never modifies the source tree.
it.skipIf(process.env.EDIKTE_LIVE !== '1' || process.env.EDIKTE_REFRESH_REGIONS !== '1')(
  'refreshes the release lookup from a complete, unfiltered sweep',
  async () => {
    const data = await collectVerifiedRegions(new EdikteClient({ appVersion: version }), new Date())
    expect(Object.keys(data.regions)).toHaveLength(10)
    await writeFile(
      new URL('../../../src/main/scraper/insolvency/region-snapshot.json', import.meta.url),
      JSON.stringify(data, null, 2) + '\n',
    )
  },
  45 * 60_000,
)
