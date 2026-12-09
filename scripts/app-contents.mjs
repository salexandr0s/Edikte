// @ts-check
/**
 * What a packaged Edikte build may carry in its app.asar: the built app
 * (out/), package.json and the runtime dependencies. A file list that
 * electron-builder reads as "everything" packs the whole project folder, and
 * on a development machine that folder holds files that are not in the
 * repository. The self-check and the signed build both stop on such an app.
 */
import { closeSync, openSync, readSync } from 'node:fs'

const EXPECTED = new Set(['out', 'node_modules', 'package.json'])

/**
 * Top-level entries of an asar archive, read from its index.
 * @param {string} archive
 * @returns {string[]}
 */
function topLevelEntries(archive) {
  const fd = openSync(archive, 'r')
  try {
    // The archive starts with four 32-bit numbers; the last is the length of
    // the JSON index that follows them.
    const sizes = Buffer.alloc(16)
    if (readSync(fd, sizes, 0, 16, 0) < 16) throw new Error(`${archive} is not an asar archive`)
    const json = Buffer.alloc(sizes.readUInt32LE(12))
    if (readSync(fd, json, 0, json.length, 16) < json.length) {
      throw new Error(`${archive} ends inside its index`)
    }
    /** @type {unknown} */
    const index = JSON.parse(json.toString('utf8'))
    if (typeof index !== 'object' || index === null || !('files' in index)) {
      throw new Error(`${archive} has no file index`)
    }
    const { files } = index
    if (typeof files !== 'object' || files === null) throw new Error(`${archive} has no file index`)
    return Object.keys(files)
  } finally {
    closeSync(fd)
  }
}

/**
 * Top-level entries that do not belong in the app. Empty for a correct build.
 * @param {string} archive path of an app.asar
 * @returns {string[]}
 */
export function unexpectedEntries(archive) {
  const entries = topLevelEntries(archive)
  if (!entries.includes('out')) throw new Error(`${archive} does not contain the built app (out/)`)
  return entries.filter((name) => !EXPECTED.has(name))
}
