import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { INSOLVENCY_EDICT_ID_PATTERN } from '@shared/edict-id'
import { BundeslandSchema } from '@shared/enums'
import { log } from '../../log'
import type { RegionHint } from '../../scraper/insolvency/site'

// Keep only the public record ID, version fingerprint, region and dates. A missing or unreadable
// cache costs extra lookups but never prevents a sync.
const RegionCacheSchema = z.record(
  z.string().regex(INSOLVENCY_EDICT_ID_PATTERN),
  z.object({
    bundesland: BundeslandSchema.or(z.literal('abroad')),
    checkedAt: z.iso.datetime(),
    publishedAt: z.iso.date(),
    updatedAt: z.iso.date().nullable(),
    fingerprint: z
      .string()
      .regex(/^[A-Za-z0-9_-]{43}$/)
      .optional(),
  }),
)

export async function readRegionCache(file: string): Promise<Map<string, RegionHint>> {
  try {
    const data = RegionCacheSchema.parse(JSON.parse(await readFile(file, 'utf8')))
    return new Map(Object.entries(data))
  } catch {
    return new Map()
  }
}

export async function writeRegionCache(
  file: string,
  regions: Map<string, RegionHint>,
): Promise<void> {
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    const data = RegionCacheSchema.parse(Object.fromEntries(regions))
    await writeFile(tmp, JSON.stringify(data), { flag: 'wx', mode: 0o600 })
    await rename(tmp, file)
  } catch {
    await rm(tmp, { force: true }).catch(() => undefined)
    log.warn('sync', 'Could not save the JustizOnline region cache')
  }
}
