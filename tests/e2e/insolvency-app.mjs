// An Electron test entry point. Supply deterministic public-site responses
// before main creates its HTTP client. No request leaves this process.
import { readFileSync } from 'node:fs'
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

globalThis.fetch = async (input) => {
  const url = input instanceof Request ? input.url : String(input)
  if (url === base + '?page=1&pageSize=100&sort=DATE_DESC') {
    return Response.json({
      page: 1,
      pageSize: 100,
      total: 3,
      incompleteResult: false,
      edikte: [
        { id: 21, type: 'ST' },
        { id: 22, type: 'MV', ediktSubType: 'Unternehmen(steile)' },
        { id: 990001, type: 'MV', ediktSubType: 'Liegenschaft', publishedAt: '2026-11-02' },
      ],
    })
  }
  if (url === base + '/990001') return Response.json(detail)
  if (url === 'https://justizonline.gv.at/jop/' + report.fileUrl) {
    return new Response(readFileSync(join(folder, 'sample.pdf')), {
      headers: { 'content-type': 'application/pdf' },
    })
  }
  return new Response(null, { status: 403 })
}

await import('../../out/main/index.js')
