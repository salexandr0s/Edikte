// An Electron test entry point. Supply deterministic public-site responses
// before main creates its HTTP client. No request leaves this process.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const folder = process.env.EDIKTE_USER_DATA_DIR
if (!folder || process.env.EDIKTE_OFFLINE !== '1') throw new Error('Expected a scratch profile')

const base = 'https://justizonline.gv.at/jop/service/edi/v1/edikte'
const detail = JSON.parse(
  readFileSync(
    new URL('../scraper/insolvency/fixtures/detail-rich.json', import.meta.url),
    'utf8',
  ).replaceAll('Niederösterreich', 'Wien'),
)
const report = detail.edikt.sections
  .flatMap((section) => section.elements)
  .find((element) => element.type === 'FILE_LIST').items[0]

// Make the offer the test opens the last one in the queue. The simulated
// region checks reflect the release's pre-verified index fingerprints.
const rows = Array.from({ length: 15 }, (_, index) => {
  const id = 990015 - index
  return {
    id,
    type: 'MV',
    ediktSubType: 'Liegenschaft',
    publishedAt: '2026-11-02',
    primaryInfos: {
      values: [
        { info: id === 990001 ? 'Mietshaus mit sechs Wohnungen' : 'Wohnung ' + id },
        { info: 'Beispielgasse ' + id + ', 1030 Wien, Österreich' },
      ],
    },
  }
})
const checkedAt = new Date().toISOString()
writeFileSync(
  join(folder, 'insolvency-regions.json'),
  JSON.stringify(
    Object.fromEntries(
      rows.map((row) => {
        const fingerprint = createHash('sha256')
          .update(
            JSON.stringify([
              row.id,
              row.publishedAt,
              null,
              ...row.primaryInfos.values.map((v) => v.info),
            ]),
          )
          .digest('base64url')
        return [
          'mv-' + row.id,
          {
            checkedAt,
            bundesland: 'wien',
            publishedAt: row.publishedAt,
            updatedAt: null,
            fingerprint,
          },
        ]
      }),
    ),
  ),
)

globalThis.fetch = async (input) => {
  const url = input instanceof Request ? input.url : String(input)
  if (url === base + '?page=1&pageSize=100&sort=DATE_DESC') {
    return Response.json({
      page: 1,
      pageSize: 100,
      total: rows.length + 2,
      incompleteResult: false,
      edikte: [
        { id: 21, type: 'ST' },
        { id: 22, type: 'MV', ediktSubType: 'Unternehmen(steile)' },
        ...rows,
      ],
    })
  }
  if (url === base + '/990001') return Response.json(detail)
  const sample = rows.find((row) => url === base + '/' + row.id)
  // Search also matches the category once details have loaded. Only the
  // final offer should match "Mietshaus", independent of sync timing.
  if (sample)
    return Response.json(
      JSON.parse(
        JSON.stringify(detail)
          .replaceAll('990001', String(sample.id))
          .replaceAll('Mietshaus mit sechs Wohnungen', 'Wohnung ' + sample.id)
          .replaceAll('Mietshaus, Gemischt genutztes Haus, Luftschloss', 'Eigentumswohnung'),
      ),
    )
  if (url === 'https://justizonline.gv.at/jop/' + report.fileUrl) {
    return new Response(readFileSync(join(folder, 'sample.pdf')), {
      headers: { 'content-type': 'application/pdf' },
    })
  }
  return new Response(null, { status: 403 })
}

await import('../../out/main/index.js')
