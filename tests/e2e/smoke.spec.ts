import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from '../../src/main/db/schema'
import { insertEdict } from '../db/listing-fixtures'
import { buildPdf, TWO_PAGES } from '../documents/pdf-fixture'
import type { EdikteBridge } from '../../src/shared/ipc'

const projectRoot = path.resolve(import.meta.dirname, '../..')

/** The caller's environment without Electron switches, plus a scratch data folder. */
function launchEnv(userDataDir: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !key.startsWith('ELECTRON_')) env[key] = value
  }
  env.EDIKTE_USER_DATA_DIR = userDataDir
  // No sync on launch and no CLI detection: the test must not reach the site or run `claude`.
  env.EDIKTE_OFFLINE = '1'
  env.EDIKTE_DISABLE_DESKTOP_NOTIFICATIONS = '1'
  return env
}

test('opens the dashboard, saves an alert and navigates between result screens', async () => {
  const userDataDir = await mkdtemp(path.join(tmpdir(), 'edikte-e2e-'))
  const app = await electron.launch({ args: [projectRoot], env: launchEnv(userDataDir) })
  try {
    const window = await app.firstWindow()
    const consoleErrors: string[] = []
    window.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })

    await expect(window).toHaveTitle('Edikte')
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setSize(960, 600)
    })

    // A new data folder opens on the first-run screen. Every step moves on with
    // the same button; the last one saves the settings and opens the dashboard.
    const dashboardHeading = window.getByRole('heading', {
      level: 1,
      name: /^(Übersicht|Dashboard)$/,
    })
    const next = window.getByRole('button', { name: /^(Weiter|Continue)$/ })
    for (let step = 0; step < 3; step++) {
      await expect(next).toBeInViewport({ ratio: 1 })
      if (step === 2) {
        await expect(window.getByRole('switch')).toBeInViewport({ ratio: 1 })
        const vienna = window.getByRole('checkbox', { name: /^(Wien|Vienna)$/ })
        await vienna.click()
        await expect(next).toBeDisabled()
        await vienna.press('Space')
      }
      await next.click()
    }
    await expect(dashboardHeading).toBeVisible()

    // Once setup is done the language is chosen in Settings; a radio saves on click.
    const nav = window.getByRole('navigation')
    await nav.getByRole('button', { name: /^(Einstellungen|Settings)$/ }).click()
    const heading = window.getByRole('heading', { level: 1 })
    await window.getByRole('radio', { name: 'Deutsch', exact: true }).click()
    await expect(heading.filter({ visible: true })).toHaveText('Einstellungen')
    await expect(window.locator('html')).toHaveAttribute('lang', 'de')
    await window.getByRole('radio', { name: 'English', exact: true }).click()
    await expect(heading.filter({ visible: true })).toHaveText('Settings')
    await expect(window.locator('html')).toHaveAttribute('lang', 'en')
    const appearance = nav.getByRole('button', { name: 'Appearance' })
    await appearance.press('Enter')
    await expect(appearance).toHaveAttribute('aria-current', 'location')
    await expect(window.getByRole('heading', { name: 'Appearance' })).toBeInViewport()
    const dark = window.getByRole('radio', { name: 'Dark', exact: true })
    await dark.click()
    await expect(dark).toBeChecked()
    await window.getByRole('radio', { name: 'Same as system', exact: true }).click()
    await expect(dark).not.toBeChecked()
    // Version and data folder come from app:getInfo through the preload bridge.
    const main = window.getByRole('main')
    await expect(main).toContainText(/Version \d+\.\d+\.\d+/)
    await expect(main).toContainText(userDataDir)
    await nav.getByRole('button', { name: 'Dashboard', exact: true }).click()
    await expect(dashboardHeading).toBeVisible()

    await window.getByRole('button', { name: 'Set up alert', exact: true }).click()
    const alert = window.getByRole('dialog', { name: 'Set up alert' })
    const enabled = alert.getByRole('switch', { name: 'Notify me about new listings', exact: true })
    await expect(enabled).toHaveAttribute('aria-checked', 'false')
    await expect(alert.getByLabel('Delivery time', { exact: true })).toBeHidden()
    await enabled.click()
    await alert.getByRole('radio', { name: 'After each sync' }).click()
    await expect(alert.getByLabel('Delivery time', { exact: true })).toBeHidden()
    await alert.getByRole('radio', { name: 'Daily digest' }).click()
    await expect(alert.getByRole('combobox', { name: 'Day of the week' })).toBeHidden()
    await alert.getByLabel('Delivery time', { exact: true }).fill('10:15')
    await alert.getByRole('radio', { name: 'Weekly digest' }).click()
    await expect(alert.getByLabel('Delivery time', { exact: true })).toHaveValue('10:15')
    await alert.getByRole('combobox', { name: 'Day of the week', exact: true }).click()
    await window.getByRole('option', { name: 'Thursday', exact: true }).click()
    await alert.getByRole('switch', { name: 'Show desktop notifications', exact: true }).click()
    await alert.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(alert).not.toBeVisible()

    const rule = await window.evaluate(async () => {
      const bridge = (globalThis as unknown as { edikte: EdikteBridge }).edikte
      const filters = await bridge.invoke('filters:list')
      if (!filters.ok || filters.data[0] === undefined) throw new Error('Missing saved search')
      return bridge.invoke('alerts:get', { filterId: filters.data[0].id })
    })
    expect(rule).toMatchObject({
      ok: true,
      data: {
        enabled: true,
        cadence: 'weekly',
        time: '10:15',
        weekday: 4,
        desktopEnabled: false,
      },
    })

    await window.getByRole('button', { name: 'Notifications', exact: true }).click()
    await expect(window.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible()
    await expect(window.getByText('No notifications yet', { exact: true })).toBeVisible()
    await expect(
      window.getByRole('button', { name: 'Send test notification', exact: true }),
    ).toBeDisabled()
    await expect(
      window.getByText('Desktop notifications are unavailable on this system.', { exact: true }),
    ).toBeVisible()
    await window.getByRole('button', { name: 'Dashboard', exact: true }).click()
    await expect(dashboardHeading).toBeVisible()

    await window.getByRole('button', { name: /Matching properties/ }).click()
    await expect(
      window.getByRole('heading', { level: 1, name: 'Matching properties' }),
    ).toBeVisible()
    await window.getByRole('button', { name: 'Back to Dashboard', exact: true }).click()
    await expect(dashboardHeading).toBeVisible()

    await window.getByRole('button', { name: 'Listings', exact: true }).click()
    await expect(window.getByRole('heading', { level: 1, name: 'Listings' })).toBeVisible()
    const showStars = window.getByRole('button', { name: 'Starred only', exact: true })
    await showStars.click()
    await expect(showStars).toHaveAttribute('aria-pressed', 'true')
    await showStars.click()
    await expect(showStars).toHaveAttribute('aria-pressed', 'false')
    const openFilters = window.getByRole('button', { name: 'Filters', exact: true })
    await openFilters.click()
    const filters = window.getByRole('dialog', { name: 'Filters' })
    await expect(filters.getByRole('searchbox')).toBeFocused()
    const location = filters.getByRole('button', { name: 'Location', exact: true })
    await location.press('Enter')
    await expect(location).toHaveAttribute('aria-current', 'location')
    await expect(filters.getByRole('region', { name: 'Location' })).toBeFocused()
    await filters.getByRole('button', { name: 'Vienna', exact: true }).click()
    await expect(location).toHaveAttribute('aria-description', /1/)
    await filters.getByRole('button', { name: 'Reset filters', exact: true }).click()
    await expect(location).not.toHaveAttribute('aria-description', /1/)
    await filters.getByRole('button', { name: 'Stars and hidden' }).press('Enter')
    await expect(filters.getByRole('heading', { name: 'Filters' })).toBeInViewport()
    await expect(filters.getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
    await expect(filters.getByRole('switch', { name: 'Show hidden listings' })).toBeInViewport()
    await window.keyboard.press('Escape')
    await expect(openFilters).toBeFocused()
    await window.getByRole('button', { name: 'Dashboard', exact: true }).click()
    await expect(dashboardHeading).toBeVisible()

    expect(consoleErrors).toEqual([])
  } finally {
    await app.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
})

test('syncs and searches an insolvency offer, downloads its report and extracts both pages', async () => {
  const userDataDir = await mkdtemp(path.join(tmpdir(), 'edikte-insolvency-e2e-'))
  const pdf = buildPdf(TWO_PAGES)
  await writeFile(path.join(userDataDir, 'sample.pdf'), pdf)
  const app = await electron.launch({
    args: [path.join(import.meta.dirname, 'insolvency-app.mjs')],
    env: launchEnv(userDataDir),
  })
  try {
    const window = await app.firstWindow()
    const button = (name: string) => window.getByRole('button', { name, exact: true })
    await window.getByRole('radio', { name: 'English', exact: true }).click()
    await button('Continue').click()
    await button('Continue').click()
    await window.getByRole('checkbox', { name: 'Auctions', exact: true }).click()
    await button('Continue').click()
    await button('Sync now').click()
    await expect(window.getByText('You can browse listings now')).toBeVisible()
    await button('Browse listings').first().click()
    await expect(window.getByRole('table').locator('tbody tr')).toHaveCount(15)
    const search = window.getByRole('searchbox')
    await search.fill('AbsentXYZ')
    await expect(window.getByText('No listings match these filters', { exact: true })).toBeVisible()
    await search.fill('Mietshaus')
    const title = 'Mietshaus mit sechs Wohnungen'
    await expect(button(title)).toBeVisible()
    await expect(window.getByRole('table').locator('tbody tr')).toHaveCount(1)
    await button(title).click()
    const report = window.getByRole('listitem').filter({ hasText: 'Full report' })
    await report.getByRole('button', { name: 'Download', exact: true }).click()
    await expect(report).toContainText('Downloaded', { timeout: 20000 })
    await expect(report).toContainText('2 pages')
    const status = await window.evaluate(async () => {
      const bridge = (globalThis as unknown as { edikte: EdikteBridge }).edikte
      return bridge.invoke('sync:status')
    })
    expect(status).toMatchObject({ ok: true, data: { state: 'running', browsing: true } })

    const client = new Database(path.join(userDataDir, 'edikte.sqlite'), { readonly: true })
    try {
      const db = drizzle({ client, schema })
      const files = db
        .select()
        .from(schema.documents)
        .all()
        .filter((doc) => doc.localPath !== null)
      expect(files).toHaveLength(1)
      const file = files[0]
      expect(file).toMatchObject({
        edictId: 'mv-990001',
        pageCount: 2,
        extractError: null,
        bytes: pdf.byteLength,
      })
      const downloaded = await readFile(path.join(userDataDir, 'documents', file?.localPath ?? ''))
      expect(downloaded.equals(pdf)).toBe(true)
    } finally {
      client.close()
    }
  } finally {
    await app.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
})

test('keeps stars, notes and focus across cards, comparison and filtered listings', async () => {
  const userDataDir = await mkdtemp(path.join(tmpdir(), 'edikte-listings-e2e-'))
  const app = await electron.launch({ args: [projectRoot], env: launchEnv(userDataDir) })
  try {
    const window = await app.firstWindow()
    const errors: string[] = []
    window.on('pageerror', (err) => errors.push(err.message))
    window.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    const button = (name: string | RegExp) => window.getByRole('button', { name, exact: true })
    await window.getByRole('radio', { name: 'English', exact: true }).click()
    // The app has migrated its scratch database. Seed two matching cases,
    // then use only the regular UI and the production IPC path.
    const client = new Database(path.join(userDataDir, 'edikte.sqlite'), { fileMustExist: true })
    try {
      const db = drizzle({ client, schema })
      insertEdict(db, 1, { objektgroesseSqm: 50 })
      insertEdict(db, 2, { objektgroesseSqm: 80 })
    } finally {
      client.close()
    }

    for (let i = 0; i < 3; i++) await button('Continue').click()
    await button(/Matching properties/).click()
    const title = 'Wohnung Top 1'
    await button('Star ' + title).click()
    await expect(button('Star ' + title)).toHaveAttribute('aria-pressed', 'true')
    await window.getByRole('radio', { name: 'Compare' }).click()
    const table = window.getByRole('table')
    await expect(table.locator('tbody tr')).toHaveCount(2)
    const row = table.getByRole('row').filter({ has: button(title) })
    await expect(row).toContainText('€4,000/m²')
    await expect(row).toContainText('€2,000/m²')
    await expect(button('Star ' + title)).toHaveAttribute('aria-pressed', 'true')
    await button(title).click()
    await expect(button('Star')).toHaveAttribute('aria-pressed', 'true')
    await button('AI analysis').press('Enter')
    await expect(window.getByRole('region', { name: 'AI analysis', exact: true })).toBeFocused()
    const notesButton = button('Notes').first()
    await notesButton.click()
    const notes = window.locator('textarea')
    await notes.fill('Viewing at 10')
    await notes.press('Escape')
    await button('Back').click()
    await expect(button(title)).toBeFocused()
    await expect(table).toBeVisible()
    await button('Listings').click()
    await button('Starred only').click()
    await expect(table.locator('tbody tr')).toHaveCount(1)
    await button(title).click()
    await notesButton.click()
    await expect(notes).toHaveValue('Viewing at 10')
    await notes.press('Escape')
    await button('Back').click()
    await button('Star ' + title).click()
    await expect(window.getByText('No listings match these filters', { exact: true })).toBeVisible()
    await button('Starred only').click()
    await expect(table.locator('tbody tr')).toHaveCount(2)
    await expect(button('Star ' + title)).toHaveAttribute('aria-pressed', 'false')
    expect(errors).toEqual([])
  } finally {
    await app.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
})
