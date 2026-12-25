import { describe, expect, it } from 'vitest'
import { estimateArea } from '../../src/main/documents/estimate'
import { extractPages } from '../../src/main/documents/extract'
import { buildPdf, TWO_PAGES } from './pdf-fixture'

describe('extractPages', () => {
  it('reads page text, the printed label and image-only pages', async () => {
    const document = await extractPages(buildPdf(TWO_PAGES))
    expect(document.pageCount).toBe(2)
    const [textPage, imagePage] = document.pages
    expect(textPage).toMatchObject({ pageNumber: 1, hasText: true, printedLabel: 'Seite 1 von 2' })
    expect(textPage?.text).toContain('Nutzfläche Wohnung Top 5: 72,40 m²')
    expect(imagePage).toEqual({ pageNumber: 2, text: '', hasText: false, printedLabel: null })
    expect(estimateArea(document.pages, 'apartment')).toMatchObject({ sqm: 72.4, page: 1 })
  })

  it('rejects bytes that are not a PDF', async () => {
    await expect(extractPages(new TextEncoder().encode('not a pdf'))).rejects.toMatchObject({
      code: 'document_unreadable',
    })
  })

  it('rejects a PDF that needs a password', async () => {
    const encryption = `<< /Filter /Standard /V 2 /R 3 /Length 128 /P -3904 /O <${'ab'.repeat(32)}> /U <${'cd'.repeat(32)}> >>`
    const fileId = `<${'01'.repeat(16)}>`
    const locked = buildPdf([...TWO_PAGES, encryption], `/Encrypt 9 0 R /ID [${fileId} ${fileId}] `)
    await expect(extractPages(locked)).rejects.toMatchObject({
      code: 'document_unreadable',
      message: 'The PDF is protected with a password',
    })
  })
})
