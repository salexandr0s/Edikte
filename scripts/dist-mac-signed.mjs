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
 *   npm run dist:mac:signed -- [arm64] [x64] [--no-notarize]
 *
 * Without an architecture it builds arm64 and x64. EDIKTE_MAC_TEAM_ID, when
 * set, must be the team of every signature. --no-notarize only signs, for a
 * trial run; Gatekeeper rejects such a build on other Macs.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const DIST = path.join(ROOT, 'dist')
const ARCHES = /** @type {const} */ (['arm64', 'x64'])
/** What `lipo -archs` prints for each build. */
const LIPO = { arm64: 'arm64', x64: 'x86_64' }

/** @param {string} message @returns {never} */
function fail(message) {
  console.error(`\n✖ ${message}`)
  process.exit(1)
}

/**
 * Runs a command and returns what it printed. The output is also shown, so a
 * failure leaves its reason in the terminal; `quiet` shows it only then.
 * @param {string} command
 * @param {string[]} args
 * @param {{ env?: NodeJS.ProcessEnv, allowFailure?: boolean, quiet?: boolean }} [options]
 */
function run(command, args, options = {}) {
  console.log(`\n$ ${command} ${args.join(' ')}`)
  const result = spawnSync(command, args, {
    cwd: ROOT,
    env: options.env ?? process.env,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  if (output.trim() !== '' && (options.quiet !== true || result.status !== 0)) {
    console.log(output.trimEnd())
  }
  if (result.error) fail(`${command} could not start: ${result.error.message}`)
  if (result.status !== 0 && options.allowFailure !== true) {
    fail(`${command} ${args[0] ?? ''} exited with code ${result.status}`)
  }
  return { output, ok: result.status === 0 }
}

/** @param {string} file */
function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

const flags = process.argv.slice(2).filter((arg) => arg.startsWith('--'))
const names = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const unknown = [
  ...flags.filter((flag) => flag !== '--no-notarize'),
  ...names.filter((name) => !ARCHES.some((arch) => arch === name)),
]
if (unknown.length > 0) fail(`Unknown argument: ${unknown.join(' ')}`)
const notarize = !flags.includes('--no-notarize')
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
const teamId = process.env.EDIKTE_MAC_TEAM_ID ?? ''
if (teamId !== '' && !/^[A-Z0-9]{10}$/.test(teamId)) fail('EDIKTE_MAC_TEAM_ID is not a team ID.')

const certificate = run('security', ['find-identity', '-v', '-p', 'codesigning'])
  .output.split('\n')
  .find((line) => line.includes(identity) && line.includes('Developer ID Application:'))
if (certificate === undefined) {
  fail('The keychain holds no valid Developer ID Application certificate with that fingerprint.')
}

// Asked before the build, because a missing sign-in would otherwise stop the
// run only after the app is built and signed. The answer lists earlier
// uploads, so it is not shown.
if (notarize) {
  const signIn = run(
    'xcrun',
    ['notarytool', 'history', '--keychain-profile', profile, '--output-format', 'json'],
    { allowFailure: true, quiet: true },
  )
  if (!signIn.ok) {
    fail(
      `notarytool cannot sign in with the profile ${profile}. ` +
        'The Keychain entry cannot be read while the screen of this Mac is locked.',
    )
  }
}

/** @type {{ version: string, productName?: string }} */
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const version = manifest.version
const requirement =
  teamId === ''
    ? []
    : ['-R', `=anchor apple generic and certificate leaf[subject.OU] = "${teamId}"`]

/** Signature, hardened runtime and architecture of an app bundle. @param {string} app @param {'arm64' | 'x64'} arch */
function checkApp(app, arch) {
  run('codesign', ['--verify', '--deep', '--strict', '--verbose=2', ...requirement, app])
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
  if (!notarize) return
  // Gatekeeper's own verdict, as on a Mac that downloaded the app.
  const verdict = run('spctl', ['--assess', '--type', 'execute', '-vv', app]).output
  if (!verdict.includes('source=Notarized Developer ID')) {
    fail(`Gatekeeper does not see ${app} as a notarised Developer ID app.`)
  }
  run('xcrun', ['stapler', 'validate', app])
}

/** Whether this Mac can start a build for `arch`. @param {'arm64' | 'x64'} arch */
function canRun(arch) {
  if (arch === process.arch) return true
  if (arch === 'arm64') return false
  return spawnSync('arch', ['-x86_64', '/usr/bin/true']).status === 0
}

run('npm', ['run', 'build'])

// Signing and notarisation use only what this script names, whatever the shell exports.
/** @type {NodeJS.ProcessEnv} */
const builderEnv = {}
for (const [key, value] of Object.entries(process.env)) {
  if (!/^(CSC_|APPLE_|WIN_CSC_)/.test(key)) builderEnv[key] = value
}
if (notarize) builderEnv.APPLE_KEYCHAIN_PROFILE = profile

/** @type {string[]} */
const packages = []
/** @type {string[]} */
const notStarted = []

for (const arch of arches) {
  const base = path.join(DIST, `Edikte-${version}-mac-${arch}`)
  const dmg = `${base}.dmg`
  const zip = `${base}.zip`
  for (const stale of [dmg, zip]) rmSync(stale, { force: true })

  // Signs the app with the hardened runtime, has Apple notarise it, staples the
  // ticket to it and then packs the disk image and the zip archive.
  run(
    process.execPath,
    [
      path.join(ROOT, 'node_modules', 'electron-builder', 'cli.js'),
      '--mac',
      `--${arch}`,
      '--config',
      'electron-builder.signed.yml',
      `-c.mac.identity=${identity}`,
      ...(notarize ? [] : ['-c.mac.notarize=false']),
      '--publish',
      'never',
    ],
    { env: builderEnv },
  )
  for (const file of [dmg, zip]) if (!existsSync(file)) fail(`${file} was not built.`)

  // The disk image gets its own signature and ticket, so Gatekeeper accepts it
  // before the app inside is ever opened.
  run('codesign', ['--force', '--timestamp', '--sign', identity, dmg])
  if (notarize) {
    const submission = run('xcrun', [
      'notarytool',
      'submit',
      dmg,
      '--keychain-profile',
      profile,
      '--wait',
    ]).output
    if (!/status: Accepted/.test(submission)) fail(`Apple did not accept ${dmg}.`)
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

  const scratch = mkdtempSync(path.join(tmpdir(), 'edikte-signed-'))
  const mountPoint = path.join(scratch, 'dmg')
  run('hdiutil', ['attach', dmg, '-nobrowse', '-readonly', '-mountpoint', mountPoint])
  try {
    const app = path.join(mountPoint, 'Edikte.app')
    checkApp(app, arch)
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
  run('ditto', ['-x', '-k', zip, unpacked])
  checkApp(path.join(unpacked, 'Edikte.app'), arch)
  rmSync(scratch, { recursive: true, force: true })
  packages.push(dmg, zip)
}

console.log(
  `\n✔ ${notarize ? 'Signed and notarised' : 'Signed, not notarised'}: ${certificate.trim()}`,
)
for (const file of packages) console.log(`${sha256(file)}  ${path.basename(file)}`)
if (notStarted.length > 0) {
  console.log(
    `\nNot started here, because this Mac cannot run it: ${notStarted.join(', ')}. ` +
      'Its signature, ticket and architecture were checked.',
  )
}
