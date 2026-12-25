import { describe, expect, it } from 'vitest'
import { insolvencySearchUrl } from '../../../src/main/scraper/insolvency/api'
import { parseInsolvencySearchPage } from '../../../src/main/scraper/insolvency/search'
import { errorOf } from '../read-fixture'
import { readJsonFixture } from './read-json-fixture'

describe('insolvencySearchUrl', () => {
  it('uses the public index without filters or keywords and starts at page 1', () => {
    expect(insolvencySearchUrl(1)).toBe(
      'https://justizonline.gv.at/jop/service/edi/v1/edikte?page=1&pageSize=100&sort=DATE_DESC',
    )
    expect(new URL(insolvencySearchUrl(3)).searchParams.get('page')).toBe('3')
    expect(() => insolvencySearchUrl(0)).toThrow()
    expect(() => insolvencySearchUrl(1.5)).toThrow()
  })
})

describe('parseInsolvencySearchPage', () => {
  const page = parseInsolvencySearchPage(readJsonFixture('search-page.json'))

  it('counts the national index before selecting only real estate in MV', () => {
    const result = parseInsolvencySearchPage({
      page: 1,
      total: 5,
      pageSize: 100,
      incompleteResult: false,
      edikte: [
        { id: 1, type: 'ZX', ediktSubType: 'Liegenschaft' },
        { id: 2, type: 'MV', ediktSubType: 'Unternehmen(steile)' },
        { id: 3, type: 'MV', ediktSubType: 'Anlage- und Umlaufvermögen' },
        { id: 4, type: 'ST' },
        { id: 5, type: 'MV', ediktSubType: 'Liegenschaft', publishedAt: '2026-03-01' },
      ],
    })
    expect(result.entryIds).toEqual([1, 2, 3, 4, 5])
    expect(result.skipped).toEqual([])
    expect(result.rows.map((row) => row.id)).toEqual(['mv-5'])
  })

  it('flags missing or changed classification fields without copying source text', () => {
    const result = parseInsolvencySearchPage({
      page: 1,
      total: 3,
      pageSize: 100,
      incompleteResult: false,
      edikte: [
        { id: 1, type: 'MV' },
        { id: 2, type: 'MV', ediktSubType: 'unexpected wording' },
        { id: 3, ediktSubType: 'Liegenschaft' },
      ],
    })
    expect(result.rows).toHaveLength(0)
    expect(result.skipped).toHaveLength(3)
    expect(result.skipped.join(' ')).not.toContain('unexpected wording')
  })

  // Catches a wrong ID or date, an absent updatedAt read as a date, and paging taken from the row count.
  it('reads IDs, dates and paging, and leaves an absent updatedAt null', () => {
    expect(page).toMatchObject({ page: 2, pageSize: 100, total: 104, incomplete: false })
    expect(page.rows).toEqual([
      {
        recordNumber: 990001,
        summary: null,
        id: 'mv-990001',
        publishedAt: '2026-11-02',
        updatedAt: '2026-11-05',
        caseNumber: '099 4 S 12/26 x',
        court: 'HG Musterstadt',
      },
      {
        recordNumber: 990002,
        summary: null,
        id: 'mv-990002',
        publishedAt: '2026-10-20',
        updatedAt: null,
        caseNumber: '099 5 S 34/26 y',
        court: 'HG Musterstadt',
      },
      {
        recordNumber: 990003,
        summary: null,
        id: 'mv-990003',
        publishedAt: '2026-09-14',
        updatedAt: '2026-09-30',
        caseNumber: '098 7 S 56/25 z',
        court: 'LG Beispielstadt',
      },
    ])
  })

  // Catches one unreadable row failing the page, and such a row dropped without a trace.
  it('counts a row it cannot read as skipped', () => {
    expect(page.skipped).toHaveLength(1)
    expect(page.skipped[0]).toContain('row 4')
  })

  // Catches a cut-off list taken for a complete one.
  it('passes on the incomplete flag of the API', () => {
    const body = { page: 1, pageSize: 100, total: 0, incompleteResult: true, edikte: [] }
    expect(parseInsolvencySearchPage(body).incomplete).toBe(true)
  })

  // Catches an error page or a changed answer read as an empty list.
  it('reports a body that is not a search page as site_changed', () => {
    const bodies = [
      null,
      [],
      {},
      { page: 1, pageSize: 100, total: 0, incompleteResult: false },
      { page: 1, pageSize: 100, total: 0, edikte: [] },
    ]
    for (const body of bodies) {
      expect(errorOf(() => parseInsolvencySearchPage(body))).toMatchObject({ code: 'site_changed' })
    }
  })
})
