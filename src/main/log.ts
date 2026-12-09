import fs from 'node:fs'
import path from 'node:path'
import { inspect } from 'node:util'

/**
 * Minimal scoped logger. Never pass tokens, API keys, prompts or document
 * text: log codes, counts, IDs and durations instead. Lines go to the console
 * and, once `configureLogFile` has run, to a file in the app's data folder.
 */
type Level = 'info' | 'warn' | 'error'

const LOG_FILE = 'edikte.log'
const MAX_FILE_BYTES = 1_000_000
/** The current file and two older ones: edikte.log, edikte.1.log, edikte.2.log. */
const KEPT_FILES = 3

let target: { dir: string; maxBytes: number; bytes: number } | null = null

function fileName(index: number): string {
  return index === 0 ? LOG_FILE : `edikte.${index}.log`
}

/** Shifts every file one place back. The oldest is overwritten. */
function rotate(dir: string): void {
  for (let index = KEPT_FILES - 1; index >= 1; index -= 1) {
    const from = path.join(dir, fileName(index - 1))
    if (fs.existsSync(from)) fs.renameSync(from, path.join(dir, fileName(index)))
  }
}

/** How many causes of an error are followed into the file. */
const MAX_CAUSES = 3

function describe(details: unknown, causesLeft = MAX_CAUSES): string {
  if (!(details instanceof Error)) {
    return inspect(details, { depth: 3, breakLength: Infinity, maxStringLength: 500 })
  }
  const code = 'code' in details && typeof details.code === 'string' ? ` [${details.code}]` : ''
  const cause =
    details.cause === undefined || causesLeft === 0
      ? ''
      : `\nCaused by: ${describe(details.cause, causesLeft - 1)}`
  return `${details.stack ?? `${details.name}: ${details.message}`}${code}${cause}`
}

function append(line: string): void {
  if (target === null) return
  try {
    const bytes = Buffer.byteLength(line)
    if (target.bytes > 0 && target.bytes + bytes > target.maxBytes) {
      try {
        rotate(target.dir)
        target.bytes = 0
      } catch {
        // Another program may hold an older file open. Keep writing; the next line tries again.
      }
    }
    fs.appendFileSync(path.join(target.dir, LOG_FILE), line)
    target.bytes += bytes
  } catch {
    // A full or read-only disk must not stop the app. The console still gets every line.
    target = null
  }
}

function write(level: Level, scope: string, message: string, details?: unknown): void {
  const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${scope}: ${message}`
  const sink = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info
  if (details === undefined) sink(line)
  else sink(line, details)
  append(details === undefined ? `${line}\n` : `${line} ${describe(details)}\n`)
}

/**
 * Starts writing log lines to `edikte.log` in `dir`, or stops with null. At
 * `maxBytes` the file is set aside and a new one begins, so the folder holds
 * three files at most.
 */
export function configureLogFile(dir: string | null, maxBytes = MAX_FILE_BYTES): void {
  target = null
  if (dir === null) return
  try {
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, LOG_FILE)
    target = { dir, maxBytes, bytes: fs.existsSync(file) ? fs.statSync(file).size : 0 }
  } catch (error) {
    write('warn', 'log', 'The log file could not be opened', error)
  }
}

export const log = {
  info: (scope: string, message: string, details?: unknown) =>
    write('info', scope, message, details),
  warn: (scope: string, message: string, details?: unknown) =>
    write('warn', scope, message, details),
  error: (scope: string, message: string, details?: unknown) =>
    write('error', scope, message, details),
}
