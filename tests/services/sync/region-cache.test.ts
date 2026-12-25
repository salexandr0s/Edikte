import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bundesland } from '@shared/enums'
import { openDatabase } from '../../../src/main/db/client'
import { createSyncService } from '../../../src/main/services/sync'
import { readRegionCache, writeRegionCache } from '../../../src/main/services/sync/region-cache'
import { FakeSite } from './fake-site'

const hint = {
  bundesland: 'wien',
  publishedAt: '2026-11-02',
  updatedAt: null,
  checkedAt: '2026-11-05T08:00:00.000Z',
} as const

describe('JustizOnline region cache', () => {
  let directory: string
  let file: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'edikte-regions-'))
    file = join(directory, 'insolvency-regions.json')
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('only persists public IDs, regions and dates', async () => {
    const regions = new Map([['mv-990001', { ...hint, address: 'Example' }]])
    await writeRegionCache(file, regions)
    expect(await readdir(directory)).toEqual(['insolvency-regions.json'])
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ 'mv-990001': hint })
    expect(await readRegionCache(file)).toEqual(new Map([['mv-990001', hint]]))
  })

  it('ignores a missing, truncated or invalid cache', async () => {
    expect((await readRegionCache(file)).size).toBe(0)
    for (const invalid of [
      '{',
      JSON.stringify({ 'mv-0': hint }),
      JSON.stringify({ 'mv-12': { ...hint, bundesland: 'unknown' } }),
      JSON.stringify({ 'mv-12': { ...hint, checkedAt: 'yesterday' } }),
    ]) {
      await writeFile(file, invalid)
      expect((await readRegionCache(file)).size).toBe(0)
    }
  })

  it('remembers a property outside Austria without recording its country', async () => {
    const abroad = { ...hint, bundesland: 'abroad' } as const
    await writeRegionCache(file, new Map([['mv-990002', abroad]]))
    expect((await readRegionCache(file)).get('mv-990002')).toEqual(abroad)
  })

  it('saves requests after a restart and downloads the record when its region is chosen', async () => {
    const db = openDatabase(':memory:')
    const sync = async (region: Bundesland) => {
      const source = new FakeSite()
      source.sales = [990001]
      const service = createSyncService({
        db,
        source,
        regionCacheFile: file,
        emit: () => undefined,
        readSettings: () => ({
          syncBundeslaender: [region],
          syncSources: ['insolvency_sale'],
          autoSync: false,
          firstRunCompletedAt: null,
        }),
        now: () => new Date(hint.checkedAt),
      })
      try {
        service.start({ full: true })
        await vi.waitFor(() => expect(service.status().state).toBe('idle'))
        return service.status().lastRuns[0]
      } finally {
        await service.dispose()
      }
    }
    try {
      expect(await sync('tirol')).toMatchObject({ status: 'ok', listed: 0, requests: 2 })
      expect(await sync('tirol')).toMatchObject({ status: 'ok', listed: 0, requests: 1 })
      expect(await sync('wien')).toMatchObject({ status: 'ok', listed: 1, requests: 2, changed: 1 })
      expect(await sync('wien')).toMatchObject({ status: 'ok', listed: 1, requests: 1, changed: 0 })
    } finally {
      db.$client.close()
    }
  })
})
