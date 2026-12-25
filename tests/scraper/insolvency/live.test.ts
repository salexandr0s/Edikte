import { version } from '../../../package.json'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { and, eq, isNull } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { ListingQuerySchema, SyncStatusSchema } from '@shared/domain'
import { isAppError } from '@shared/errors'
import { openDatabase } from '../../../src/main/db/client'
import { queryListings } from '../../../src/main/db/listing-store'
import { documents, edicts } from '../../../src/main/db/schema'
import { downloadDocument } from '../../../src/main/documents/download'
import { EdikteClient } from '../../../src/main/scraper/client'
import { createSyncService, type SyncService } from '../../../src/main/services/sync'
import { readRegionCache } from '../../../src/main/services/sync/region-cache'

interface RequestMetric {
  source: 'court_auction' | 'insolvency_sale'
  kind: 'page' | 'document'
  headersMs: number
  status: number | null
  aborted: boolean
}

function report(label: string, serialized: string | undefined): void {
  process.stdout.write(`${label} ${serialized ?? ''}\n`)
}

function aggregate(metrics: RequestMetric[]) {
  const times = metrics.map((metric) => metric.headersMs).toSorted((a, b) => a - b)
  return {
    requests: metrics.length,
    aborted: metrics.filter((metric) => metric.aborted).length,
    httpErrors: metrics.filter((metric) => metric.status !== null && metric.status >= 400).length,
    medianHeadersMs: times[Math.floor(times.length / 2)] ?? 0,
    p95HeadersMs: times[Math.floor(times.length * 0.95)] ?? 0,
    maxHeadersMs: times.at(-1) ?? 0,
  }
}

// Reads the public sites only when explicitly enabled. All fetched records
// and files are confined to this test's temporary directory and then removed.
describe.skipIf(process.env.EDIKTE_LIVE !== '1')(
  'live Vienna sync and JustizOnline downloads',
  () => {
    it(
      'syncs both sources with the shared default client and downloads three small reports',
      async () => {
        const directory = await mkdtemp(join(tmpdir(), 'edikte-live-vienna-'))
        const db = openDatabase(join(directory, 'edikte.sqlite'))
        const regionCacheFile = join(directory, 'insolvency-regions.json')
        const metrics: RequestMetric[] = []
        const startedAt = Date.now()
        const nativeFetch = globalThis.fetch
        const measuredFetch: typeof globalThis.fetch = async (input, init) => {
          const url = new URL(input instanceof Request ? input.url : String(input))
          const started = Date.now()
          const metric: RequestMetric = {
            source: url.hostname === 'justizonline.gv.at' ? 'insolvency_sale' : 'court_auction',
            kind: url.pathname.includes('/resources/') ? 'document' : 'page',
            headersMs: 0,
            status: null,
            aborted: false,
          }
          try {
            const response = await nativeFetch(input, init)
            metric.status = response.status
            return response
          } catch (error) {
            metric.aborted = init?.signal?.aborted === true
            throw error
          } finally {
            metric.headersMs = Date.now() - started
            metrics.push(metric)
          }
        }
        const client = new EdikteClient({ appVersion: version, fetch: measuredFetch })
        let service: SyncService | null = null
        let lastProgressAt = 0
        let progressEvents = 0
        let idleEvents = 0
        const downloads: Array<{ outcome: string; bytes: number; durationMs: number }> = []
        try {
          service = createSyncService({
            db,
            regionCacheFile,
            source: client,
            offline: true,
            readSettings: () => ({
              syncBundeslaender: ['wien'],
              syncSources: ['court_auction', 'insolvency_sale'],
              autoSync: false,
              firstRunCompletedAt: new Date().toISOString(),
            }),
            emit: (event, payload) => {
              if (event !== 'sync:progress') return
              const progress = SyncStatusSchema.parse(payload)
              progressEvents += 1
              if (progress.state === 'idle') idleEvents += 1
              if (Date.now() - lastProgressAt < 30_000 && progress.state !== 'idle') return
              lastProgressAt = Date.now()
              report(
                'live-sync-progress',
                JSON.stringify({
                  elapsedSeconds: Math.round((Date.now() - startedAt) / 1000),
                  state: progress.state,
                  source: progress.current?.source ?? null,
                  phase: progress.phase,
                  done: progress.done,
                  total: progress.total,
                  requests: client.requestCount,
                }),
              )
            },
          })
          service.start({ full: true })
          while (service.status().state !== 'idle') {
            if (Date.now() - startedAt > 45 * 60_000)
              throw new Error('Live sync exceeded 45 minutes')
            await new Promise<void>((resolve) => setTimeout(resolve, 1000))
          }
          const summaries = service.status().lastRuns
          const regions = await readRegionCache(regionCacheFile)
          const viennaOffers = [...regions.values()].filter((entry) => entry.bundesland === 'wien')
          report(
            'live-region-counts',
            JSON.stringify({
              properties: regions.size,
              abroad: [...regions.values()].filter((entry) => entry.bundesland === 'abroad').length,
              vienna: viennaOffers.length,
              regions: new Set(
                [...regions.values()]
                  .map((entry) => entry.bundesland)
                  .filter((region) => region !== 'abroad'),
              ).size,
            }),
          )
          report(
            'live-sync-summary',
            JSON.stringify({
              durationSeconds: Math.round((Date.now() - startedAt) / 1000),
              progressEvents,
              idleEvents,
              sources: summaries.map(
                ({ source, status, listed, fetched, changed, removed, requests }) => ({
                  source,
                  status,
                  listed,
                  fetched,
                  changed,
                  removed,
                  requests,
                }),
              ),
            }),
          )
          const stored = db
            .select({
              id: edicts.id,
              source: edicts.source,
              bundesland: edicts.bundesland,
              publishedAt: edicts.publishedAt,
              schaetzwertEur: edicts.schaetzwertEur,
              geringstesGebotEur: edicts.geringstesGebotEur,
            })
            .from(edicts)
            .where(isNull(edicts.removedAt))
            .all()
          for (const summary of summaries) {
            const records = stored.filter((record) => record.source === summary.source)
            const visible = queryListings(
              db,
              ListingQuerySchema.parse({ sources: [summary.source] }),
            ).rows
            const dates = records.flatMap((record) => record.publishedAt ?? []).toSorted()
            const visibleDates = visible.flatMap((row) => row.publishedAt ?? []).toSorted()
            report(
              'live-listing-completeness',
              JSON.stringify({
                source: summary.source,
                discovered: summary.listed,
                stored: records.length,
                defaultVisible: visible.length,
                oldestPublishedAt: dates[0] ?? null,
                oldestVisiblePublishedAt: visibleDates[0] ?? null,
                visibleWithPrice: visible.filter(
                  (row) => row.schaetzwertEur !== null || row.geringstesGebotEur !== null,
                ).length,
                visibleWithoutPrice: visible.filter(
                  (row) => row.schaetzwertEur === null && row.geringstesGebotEur === null,
                ).length,
              }),
            )
            expect(records).toHaveLength(summary.listed)
            if (summary.source === 'insolvency_sale') {
              expect(records.every((record) => record.bundesland === 'wien')).toBe(true)
              expect(records.length).toBe(viennaOffers.length)
              expect(visible).toHaveLength(records.length)
              expect(visibleDates[0]).toBe(dates[0])
            }
            const storedRecords = new Map(records.map((record) => [record.id, record]))
            for (const row of visible) {
              expect(row.schaetzwertEur).toBe(storedRecords.get(row.id)?.schaetzwertEur)
              expect(row.geringstesGebotEur).toBe(storedRecords.get(row.id)?.geringstesGebotEur)
            }
          }
          const candidates = db
            .select({
              edictId: documents.edictId,
              url: documents.url,
              sizeKb: documents.statedSizeKb,
            })
            .from(documents)
            .innerJoin(edicts, eq(edicts.id, documents.edictId))
            .where(
              and(
                eq(edicts.source, 'insolvency_sale'),
                eq(documents.kind, 'langgutachten'),
                isNull(documents.removedAt),
                isNull(edicts.removedAt),
              ),
            )
            .all()
            .toSorted(
              (a, b) =>
                (a.sizeKb ?? Number.MAX_SAFE_INTEGER) - (b.sizeKb ?? Number.MAX_SAFE_INTEGER),
            )
            .slice(0, 3)
          for (const [index, document] of candidates.entries()) {
            const started = Date.now()
            try {
              const downloaded = await downloadDocument({
                url: document.url,
                edictId: document.edictId,
                fileName: `sample-${index + 1}.pdf`,
                documentsDir: join(directory, 'documents'),
                fetch: client.limitedFetch,
                signal: AbortSignal.timeout(2 * 60_000),
              })
              const bytes = await readFile(downloaded.absolutePath)
              expect(bytes.byteLength).toBe(downloaded.bytes)
              expect(bytes.subarray(0, 1024).includes('%PDF-')).toBe(true)
              expect(createHash('sha256').update(bytes).digest('hex')).toBe(downloaded.sha256)
              downloads.push({
                outcome: 'ok',
                bytes: downloaded.bytes,
                durationMs: Date.now() - started,
              })
            } catch (error) {
              downloads.push({
                outcome: isAppError(error) ? error.code : 'unexpected',
                bytes: 0,
                durationMs: Date.now() - started,
              })
            }
            report('live-download-result', JSON.stringify(downloads.at(-1)))
          }
          report(
            'live-request-metrics',
            JSON.stringify({
              courtAuction: aggregate(
                metrics.filter((metric) => metric.source === 'court_auction'),
              ),
              insolvencyApi: aggregate(
                metrics.filter(
                  (metric) => metric.source === 'insolvency_sale' && metric.kind === 'page',
                ),
              ),
              insolvencyDocuments: aggregate(
                metrics.filter((metric) => metric.kind === 'document'),
              ),
            }),
          )
          expect(summaries.map((run) => run.source)).toEqual(['court_auction', 'insolvency_sale'])
          expect(summaries.map((run) => run.status)).toEqual(['ok', 'ok'])
          expect(summaries.find((run) => run.source === 'insolvency_sale')?.note).toBeNull()
          expect(idleEvents).toBe(1)
          expect(downloads).toHaveLength(3)
          expect(
            downloads.every((download) => download.outcome === 'ok' && download.bytes > 0),
          ).toBe(true)
        } finally {
          await service?.dispose()
          db.$client.close()
          await rm(directory, { recursive: true, force: true })
        }
      },
      55 * 60_000,
    )
  },
)
