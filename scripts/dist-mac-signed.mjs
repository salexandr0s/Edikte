// @ts-check
/**
 * Builds the macOS packages signed with a Developer ID certificate and
 * notarised by Apple, then checks them. It runs on the Mac whose keychain
 * holds the certificate and the notarytool profile. CI builds the unsigned
 * packages from electron-builder.yml.
 *
 * Usage:
 *   EDIKTE_MAC_IDENTITY=<SHA-1 of the Developer ID Application certificate> \
 *   EDIKTE_NOTARY_PROFILE=<notarytool keychain profile> \
 *   npm run dist:mac:signed -- [arm64] [x64] [--wait-for-unlock] [--no-notarize]
 *
 * Without an architecture it builds arm64 and x64. The steps:
 *   1. build and sign each app with the hardened runtime, check its contents
 *   2. have Apple notarise the apps, staple the tickets
 *   3. pack each app into a disk image and a zip archive, sign the image
 *   4. have Apple notarise the images, staple the tickets
 *   5. check every package the way a Mac that downloaded it would
 *
 * Signing works while the screen is locked. Apple's sign-in does not: macOS
 * locks the Keychain entry of the profile together with the screen. With
 * --wait-for-unlock the run pauses before steps 2 and 4 until the Mac is
 * unlocked; without it the run stops there. --no-notarize leaves out steps 2
 * and 4, for a trial run; Gatekeeper rejects such a build on other Macs.
 */
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  closeSync,
  existsSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

import { unexpectedEntries } from './app-contents.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const DIST = path.join(ROOT, 'dist')
const BUILDER = path.join(ROOT, 'node_modules', 'electron-builder', 'cli.js')
const ARCHES = /** @type {const} */ (['arm64', 'x64'])
/** What `lipo -archs` prints for each build. */
const LIPO = { arm64: 'arm64', x64: 'x86_64' }
/** The folder in dist/ where electron-builder leaves the unpacked app. */
const APP_FOLDER = { arm64: 'mac-arm64', x64: 'mac' }
/** The first four bytes of a Mach-O file, thin or universal, in either byte order. */
const MACH_O = ['feedface', 'feedfacf', 'cefaedfe', 'cffaedfe', 'cafebabe', 'bebafeca']
/** What notarytool prints when it cannot read the profile from the Keychain. */
const NO_KEYCHAIN_ENTRY = 'No Keychain password item found'
const UNLOCK_WAIT_MS = 12 * 60 * 60 * 1000

/** @typedef {(typeof ARCHES)[number]} Arch */
/** @typedef {{ env?: NodeJS.ProcessEnv, allowFailure?: boolean, quiet?: boolean }} RunOptions */

/** @param {string} message @returns {never} */
function fail(message) {
  console.error(`\n✖ ${message}`)
  process.exit(1)
}

/**
 * Shows what a finished command printed, so a failure leaves its reason in the
 * terminal; `quiet` shows it only then.
 * @param {string} command
 * @param {string[]} args
 * @param {string} output
 * @param {number | null} status
 * @param {number} startedAt
 * @param {RunOptions} options
 */
function settle(command, args, output, status, startedAt, options) {
  if (output.trim() !== '' && (options.quiet !== true || status !== 0)) {
    console.log(output.trimEnd())
  }
  const seconds = Math.round((Date.now() - startedAt) / 1000)
  if (seconds >= 10) console.log(`(${seconds} s)`)
  if (status !== 0 && options.allowFailure !== true) {
    fail(`${command} ${args[0] ?? ''} exited with code ${status}`)
  }
  return { output, ok: status === 0 }
}

/**
 * Runs a command to its end and returns what it printed.
 * @param {string} command
 * @param {string[]} args
 * @param {RunOptions} [options]
 */
function run(command, args, options = {}) {
  console.log(`\n$ ${command} ${args.join(' ')}`)
  const startedAt = Date.now()
  const result = spawnSync(command, args, {
    cwd: ROOT,
    env: options.env ?? process.env,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (result.error) fail(`${command} could not start: ${result.error.message}`)
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  return settle(command, args, output, result.status, startedAt, options)
}

/**
 * Like `run`, but other commands can run next to it. Its output appears when
 * it ends, under the command line, so two uploads do not mix their lines.
 * @param {string} command
 * @param {string[]} args
 * @param {RunOptions} [options]
 * @returns {Promise<{ output: string, ok: boolean }>}
 */
function runAsync(command, args, options = {}) {
  const startedAt = Date.now()
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: ROOT, env: options.env ?? process.env })
    let output = ''
    child.stdout.on('data', (chunk) => (output += chunk))
    child.stderr.on('data', (chunk) => (output += chunk))
    child.on('error', (error) => fail(`${command} could not start: ${error.message}`))
    child.on('close', (status) => {
      console.log(`\n$ ${command} ${args.join(' ')}`)
      resolve(settle(command, args, output, status, startedAt, options))
    })
  })
}

/** @param {string} file */
function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

const FLAGS = ['--no-notarize', '--wait-for-unlock']
const flags = process.argv.slice(2).filter((arg) => arg.startsWith('--'))
const names = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const unknown = [
  ...flags.filter((flag) => !FLAGS.includes(flag)),
  ...names.filter((name) => !ARCHES.some((arch) => arch === name)),
]
if (unknown.length > 0) fail(`Unknown argument: ${unknown.join(' ')}`)
const notarize = !flags.includes('--no-notarize')
const waitForUnlock = flags.includes('--wait-for-unlock')
const arches = ARCHES.filter((arch) => names.length === 0 || names.includes(arch))

if (process.platform !== 'darwin') fail('The signed build runs on macOS only.')
const identity = (process.env.EDIKTE_MAC_IDENTITY ?? '').toUpperCase()
// The fingerprint and not the name: a keychain can hold certificates of several teams.
if (!/^[0-9A-F]{40}$/.test(identity)) {
  fail(
    'Set EDIKTE_MAC_IDENTITY to the SHA-1 fingerprint of the Developer ID Application certificate.',
  )
}
const profile = process.env.EDIKTE_NOTARY_PROFILE ?? ''
if (notarize && !/^[\w.-]+$/.test(profile)) {
  fail('Set EDIKTE_NOTARY_PROFILE to the notarytool keychain profile, or pass --no-notarize.')
}

const certificate = run('security', ['find-identity', '-v', '-p', 'codesigning'])
  .output.split('\n')
  .find((line) => line.includes(identity) && line.includes('Developer ID Application:'))
if (certificate === undefined) {
  fail('The keychain holds no valid Developer ID Application certificate with that fingerprint.')
}

function screenLocked() {
  const session = spawnSync('ioreg', ['-n', 'Root', '-d1', '-a'], { encoding: 'utf8' }).stdout
  return /<key>CGSSessionScreenIsLocked<\/key>\s*<true\/>/.test(session ?? '')
}

/** Whether notarytool reaches Apple with the profile. Its answer lists earlier uploads, so it is not shown. */
function signedIn() {
  const args = ['notarytool', 'history', '--keychain-profile', profile, '--output-format', 'json']
  return spawnSync('xcrun', args, { encoding: 'utf8' }).status === 0
}

const SIGN_IN_FAILED = `notarytool cannot sign in with the profile ${profile}. To see why, run: xcrun notarytool history --keychain-profile ${profile}`
const SCREEN_LOCKED = `The screen of this Mac is locked, and macOS locks the Keychain entry of the profile ${profile} with it. Unlock the Mac and run again, or pass --wait-for-unlock.`

/** @type {Promise<void> | null} */
let unlocking = null

/** Returns once notarytool can sign in, after waiting for an unlock if the run may wait. */
function untilSignedIn() {
  unlocking ??= (async () => {
    if (signedIn()) return
    if (!screenLocked()) fail(SIGN_IN_FAILED)
    if (!waitForUnlock) fail(SCREEN_LOCKED)
    console.log('\nWaiting for this Mac to be unlocked, so that notarytool can sign in to Apple.')
    const deadline = Date.now() + UNLOCK_WAIT_MS
    while (screenLocked()) {
      if (Date.now() > deadline) fail('The Mac stayed locked for 12 hours.')
      await sleep(10_000)
    }
    await sleep(3_000)
    if (!signedIn()) fail(SIGN_IN_FAILED)
    console.log('Unlocked.')
  })().finally(() => (unlocking = null))
  return unlocking
}

/** Uploads a file to Apple's notary service and returns once Apple accepted it. @param {string} file */
async function notarise(file) {
  for (;;) {
    await untilSignedIn()
    const args = ['notarytool', 'submit', file, '--keychain-profile', profile, '--wait']
    const { output } = await runAsync('xcrun', args, { allowFailure: true })
    if (/status: Accepted/.test(output)) return
    // The screen can lock between the sign-in check and the upload.
    if (output.includes(NO_KEYCHAIN_ENTRY) && waitForUnlock && screenLocked()) continue
    const id = /\bid: ([0-9a-f-]{36})/.exec(output)?.[1]
    fail(
      `Apple did not accept ${path.basename(file)}.` +
        (id === undefined
          ? ''
          : ` Its reasons: xcrun notarytool log ${id} --keychain-profile ${profile}`),
    )
  }
}

// Every signature has to come from this certificate, not only from its team.
const requirement = `=anchor apple generic and certificate leaf = H"${identity}"`

/** Signature, hardened runtime and architecture of an app bundle. @param {string} app @param {Arch} arch */
function checkSignature(app, arch) {
  run('codesign', ['--verify', '--deep', '--strict', '--verbose=2', '-R', requirement, app], {
    quiet: true,
  })
  const details = run('codesign', ['--display', '--verbose=2', app]).output
  if (!/flags=0x[0-9a-f]+\([^)]*runtime[^)]*\)/.test(details)) {
    fail(`${app} is not signed with the hardened runtime.`)
  }
  for (const binary of [
    'Contents/MacOS/Edikte',
    'Contents/Frameworks/Electron Framework.framework/Electron Framework',
  ]) {
    const found = run('lipo', ['-archs', path.join(app, binary)]).output.trim()
    if (found !== LIPO[arch]) fail(`${binary} is built for ${found}, expected ${LIPO[arch]}.`)
  }
}

/**
 * Every executable file in the bundle carries its own signature from the
 * certificate. `codesign --deep` does not look at code that lies among the
 * resources, such as the SQLite addon, and electron-builder.signed.yml keeps
 * some file types from being signed, so this is where a gap would show.
 * @param {string} app
 */
function checkEveryExecutable(app) {
  const header = Buffer.alloc(4)
  let count = 0
  for (const entry of readdirSync(app, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue
    const file = path.join(entry.parentPath, entry.name)
    const fd = openSync(file, 'r')
    const read = readSync(fd, header, 0, 4, 0)
    closeSync(fd)
    if (read < 4 || !MACH_O.includes(header.toString('hex'))) continue
    const result = spawnSync('codesign', ['--verify', '--strict', '-R', requirement, file], {
      encoding: 'utf8',
    })
    if (result.status !== 0) fail(`${file} is not signed with the certificate: ${result.stderr}`)
    count += 1
  }
  if (count === 0) fail(`No executable was found in ${app}.`)
  console.log(`\n${count} executables in ${path.basename(app)} carry the certificate's signature.`)
}

/**
 * The app carries the built files and nothing else from this folder. Checked
 * before the app goes to Apple. @param {string} app
 */
function checkContents(app) {
  const archive = path.join(app, 'Contents', 'Resources', 'app.asar')
  const unexpected = unexpectedEntries(archive)
  if (unexpected.length > 0) {
    fail(`${archive} carries files that do not belong in the app: ${unexpected.join(', ')}`)
  }
  console.log(`\n${path.basename(app)} carries only the built app and its dependencies.`)
}

/** Gatekeeper's own verdict on an app, and its stapled ticket. @param {string} app */
function checkNotarised(app) {
  const verdict = run('spctl', ['--assess', '--type', 'execute', '-vv', app]).output
  if (!verdict.includes('source=Notarized Developer ID')) {
    fail(`Gatekeeper does not see ${app} as a notarised Developer ID app.`)
  }
  run('xcrun', ['stapler', 'validate', app])
}

/** Whether this Mac can start a build for `arch`. @param {Arch} arch */
function canRun(arch) {
  if (arch === process.arch) return true
  if (arch === 'arm64') return false
  return spawnSync('arch', ['-x86_64', '/usr/bin/true']).status === 0
}

/** @param {Arch} arch */
const appOf = (arch) => path.join(DIST, APP_FOLDER[arch], 'Edikte.app')

/** @type {{ version: string }} */
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
/** @param {Arch} arch @param {'dmg' | 'zip'} kind */
const packageOf = (arch, kind) => path.join(DIST, `Edikte-${manifest.version}-mac-${arch}.${kind}`)

if (notarize && !signedIn()) {
  if (!screenLocked()) fail(SIGN_IN_FAILED)
  if (!waitForUnlock) fail(SCREEN_LOCKED)
  console.log(
    '\nThe screen is locked. The apps are signed now; the run waits for the unlock before it asks Apple.',
  )
}

// electron-builder signs with the certificate this script names and with
// nothing a shell variable points it to.
/** @type {NodeJS.ProcessEnv} */
const builderEnv = {}
for (const [key, value] of Object.entries(process.env)) {
  if (!/^(CSC_|APPLE_|WIN_CSC_)/.test(key)) builderEnv[key] = value
}
const builderArgs = [
  '--config',
  'electron-builder.signed.yml',
  `-c.mac.identity=${identity}`,
  '--publish',
  'never',
]

// 1. Build and sign.
run('npm', ['run', 'build'])
for (const arch of arches) {
  rmSync(path.dirname(appOf(arch)), { recursive: true, force: true })
  run(process.execPath, [BUILDER, '--mac', 'dir', `--${arch}`, ...builderArgs], {
    env: builderEnv,
  })
  checkContents(appOf(arch))
  checkSignature(appOf(arch), arch)
  checkEveryExecutable(appOf(arch))
}

// 2. Notarise the apps. The ticket is stapled to each app before it is packed,
// so the app also opens on a Mac that cannot reach Apple.
if (notarize) {
  const uploads = mkdtempSync(path.join(tmpdir(), 'edikte-notary-'))
  await Promise.all(
    arches.map(async (arch) => {
      const upload = path.join(uploads, `Edikte-${arch}.zip`)
      run('ditto', ['-c', '-k', '--keepParent', appOf(arch), upload])
      await notarise(upload)
    }),
  )
  rmSync(uploads, { recursive: true, force: true })
  for (const arch of arches) run('xcrun', ['stapler', 'staple', appOf(arch)])
}

// 3. Pack. The disk image gets its own signature, so Gatekeeper accepts it
// before the app inside is ever opened.
for (const arch of arches) {
  const dmg = packageOf(arch, 'dmg')
  const zip = packageOf(arch, 'zip')
  for (const stale of [dmg, zip]) rmSync(stale, { force: true })
  run(
    process.execPath,
    [BUILDER, '--mac', 'dmg', 'zip', `--${arch}`, '--prepackaged', appOf(arch), ...builderArgs],
    { env: builderEnv },
  )
  for (const file of [dmg, zip]) if (!existsSync(file)) fail(`${file} was not built.`)
  run('codesign', ['--force', '--timestamp', '--sign', identity, dmg])
}

// 4. Notarise the disk images.
if (notarize) {
  await Promise.all(arches.map((arch) => notarise(packageOf(arch, 'dmg'))))
  for (const arch of arches) {
    const dmg = packageOf(arch, 'dmg')
    run('xcrun', ['stapler', 'staple', dmg])
    run('xcrun', ['stapler', 'validate', dmg])
    const verdict = run('spctl', [
      '--assess',
      '--type',
      'open',
      '--context',
      'context:primary-signature',
      '-vv',
      dmg,
    ]).output
    if (!verdict.includes('source=Notarized Developer ID')) {
      fail(`Gatekeeper does not see ${dmg} as notarised.`)
    }
  }
}

// 5. Check what the packages contain.
/** @type {Arch[]} */
const notStarted = []
for (const arch of arches) {
  const scratch = mkdtempSync(path.join(tmpdir(), 'edikte-signed-'))
  const mountPoint = path.join(scratch, 'dmg')
  run('hdiutil', [
    'attach',
    packageOf(arch, 'dmg'),
    '-nobrowse',
    '-readonly',
    '-mountpoint',
    mountPoint,
  ])
  try {
    const app = path.join(mountPoint, 'Edikte.app')
    checkSignature(app, arch)
    if (notarize) checkNotarised(app)
    if (canRun(arch)) {
      run(process.execPath, [
        path.join(ROOT, 'scripts', 'run-self-check.mjs'),
        path.join(app, 'Contents', 'MacOS', 'Edikte'),
      ])
    } else {
      notStarted.push(arch)
    }
  } finally {
    run('hdiutil', ['detach', mountPoint, '-force'], { allowFailure: true })
  }
  const unpacked = path.join(scratch, 'zip')
  run('ditto', ['-x', '-k', packageOf(arch, 'zip'), unpacked])
  checkSignature(path.join(unpacked, 'Edikte.app'), arch)
  if (notarize) checkNotarised(path.join(unpacked, 'Edikte.app'))
  rmSync(scratch, { recursive: true, force: true })
}

console.log(
  `\n✔ ${notarize ? 'Signed and notarised' : 'Signed, not notarised'}: ${certificate.trim()}`,
)
for (const arch of arches) {
  for (const kind of /** @type {const} */ (['dmg', 'zip'])) {
    const file = packageOf(arch, kind)
    console.log(`${sha256(file)}  ${path.basename(file)}`)
  }
}
if (notStarted.length > 0) {
  console.log(
    `\nNot started here, because this Mac cannot run it: ${notStarted.join(', ')}. ` +
      'Its signature, ticket and architecture were checked.',
  )
}
