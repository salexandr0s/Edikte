import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { configureLogFile, log } from '../../src/main/log'

const dirs: string[] = []
afterEach(() => {
  configureLogFile(null)
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

it('keeps the log folder at three files of limited size', () => {
  vi.spyOn(console, 'info').mockImplementation(() => undefined)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edikte-log-'))
  dirs.push(dir)
  const maxBytes = 2000
  configureLogFile(dir, maxBytes)
  for (let n = 0; n < 200; n += 1) log.info('test', `line ${n} ${'x'.repeat(80)}`)

  expect(fs.readdirSync(dir).sort()).toEqual(['edikte.1.log', 'edikte.2.log', 'edikte.log'])
  for (const file of fs.readdirSync(dir)) {
    expect(fs.statSync(path.join(dir, file)).size).toBeLessThanOrEqual(maxBytes)
  }
  expect(fs.readFileSync(path.join(dir, 'edikte.log'), 'utf8')).toContain('line 199')

  // A restart continues the current file instead of starting over.
  configureLogFile(dir, maxBytes)
  log.info('test', 'after restart')
  const current = fs.readFileSync(path.join(dir, 'edikte.log'), 'utf8')
  expect(current).toContain('line 199')
  expect(current).toContain('after restart')
})
