# Session Handoff — 2026-12-10 (Edikte 0.3.3)

## Completed

Edikte 0.3.3 is released: https://github.com/salexandr0s/Edikte/releases/tag/v0.3.3. The tag `v0.3.3` is at `9e24060`; `main` is one commit ahead with this handoff.

- `41d0be9 fix(cli)`: the Claude CLI analysis works again. Symptom in the installed 0.3.2 app: "Die Antwort des KI-Modells hatte nicht das erwartete Format." (`provider_invalid_output`); the failed analysis row in the real database (`analyses.id = 3`, read read-only) stored "The CLI loaded plugins". Cause: Claude Code 2.1.336 lists four plugins in its `system/init` line, each as `{ name, path: "builtin", source: "<name>@builtin" }` (`cc-plugin-agents-md`, `cc-plugin-privacy`, `cc-plugin-plugin-authoring`, `cc-plugin-verbs`), and its `--help` says `--safe-mode` keeps built-in plugins on. `ClaudeStreamParser.readInit` rejected any plugin; it was written against 2.1.226, which listed none. Now `isBuiltInPlugin` accepts a plugin only when `path` is `"builtin"` and `source` is `"<name>@builtin"`. Plugins from disk still fail the run, as do tools other than `StructuredOutput`, MCP servers and skills.
- `c2c93b4 docs(handoff)`: the handoff for the fix alone, replaced by this file.
- `a82788d chore(lint)`: `eslint.config.mjs` ignores `.claude/`. Before, `npm run lint` in the main checkout also linted `.claude/worktrees/detail-layout/` and failed with 3,896 errors from that checkout.
- `9e24060 chore(release)`: version 0.3.3 and `docs/releases/v0.3.3.md`. The README needed no change.
- The four Mac packages on the release are signed with the Block Consult GmbH Developer ID and notarised by Apple. The Windows installer comes from the release workflow and is unsigned.
- The fix branch `fix/claude-builtin-plugins` is merged into `main` (fast-forward) and exists only locally.

## Key Files Changed

- Fix: `src/main/ai/cli/claude-protocol.ts` (`BuiltInPluginSchema`, `isBuiltInPlugin`, the loaded-list check in `readInit`, the comment on `CLAUDE_ISOLATION_ARGS`), `tests/ai/cli/claude-protocol.test.ts` (one test accepting the four plugins as 2.1.336 reports them, two rejection cases: a disk path with an `@builtin` source, and a `builtin` path with another plugin's source)
- Lint: `eslint.config.mjs`
- Release: `package.json`, `package-lock.json`, `docs/releases/v0.3.3.md`

## Verification State

- Reproduced with the user's Claude CLI 2.1.336 and the app's isolation flags, in a temp folder with the app's environment whitelist: two short Haiku runs. The init line lists the four built-in plugins; with `--json-schema` the tools are `["StructuredOutput"]`, MCP servers and skills are empty, and the result carries `structured_output`. The recorded run passes the fixed parser (throwaway Vitest file, deleted; the recording is not in the repo).
- On `9e24060`: `npm run typecheck`, `npm run lint`, `npm run format:check` pass; `npm test` passes (81 files, 829 tests, 2 skipped); `npm run test:e2e` passes. CI on `main` and the Release workflow (checks, macOS arm64 and x64, Windows x64, draft) passed for `9e24060`.
- Signed build (`npm run dist:mac:signed -- --wait-for-unlock` from the tree of `9e24060`): both apps carry only the built app and its dependencies; 29 executables in each carry the certificate's signature; Apple accepted all four uploads (two apps, two disk images); the tickets are stapled; Gatekeeper reports "Notarized Developer ID" for both disk images and for the apps from the disk images and the zips. The self-check passed on the arm64 app from the disk image.
- Release: the signed Mac packages are within 0.2 MB of the workflow's unsigned ones. After the upload, GitHub's SHA-256 digests of all five packages equal the local sums and `SHA256SUMS.txt` (four Mac lines from the signed files, the Windows line from the workflow). The published notes equal `docs/releases/v0.3.3.md`. All six files answer HTTP 200 without sign-in (HEAD requests; the files were not downloaded again). GitHub lists v0.3.3 as the latest release.
- Not verified: an analysis in the app with the fix. The installed app is still 0.3.2. The x64 app cannot run on this Mac (no Rosetta); its signature, ticket and architecture are checked. The Windows installer is checked only by the workflow's self-check.

## Remaining / Known Gaps

- `/Applications/Edikte.app` is still 0.3.2 and still fails Claude CLI analyses. Installing 0.3.3 (from `dist/Edikte-0.3.3-mac-arm64.dmg` or the release) fixes it; then "Erneut versuchen" on the failed analysis runs it again. Whether the Keychain asked for "Edikte Safe Storage" on the 0.3.2 start is unknown.
- The error text "nicht das erwartete Format" does not say that the CLI loaded something unexpected. A clearer code for isolation failures would help the next time a CLI release changes its init line.
- Claude CLI versions between 2.1.226 and 2.1.336 were not checked; the release notes say "recent versions, such as 2.1.336".
- `.github/workflows/release.yml` still writes "unsigned builds" into the draft's notes and builds unsigned Mac packages; the notes and Mac files are replaced by hand.
- Written permission for the OpenAI and Anthropic logos has not been requested. Windows builds stay unsigned; no Windows signing account exists.
- Three side-session worktrees remain: `.claude/worktrees/unruffled-jones-c31d7b`, `modest-burnell-80226c` and `detail-layout`. Their branches are merged. The signed 0.3.2 packages are in `detail-layout/dist/`; the signed 0.3.3 packages are in `dist/` of the main checkout.
- From the 0.3.2 handoff: the README detail screenshot ends above the AI analysis; the insolvency "Notice details" card leaves blank space at 960 px; roadmap W1 (timeline per listing) is next and needs its own approval.

## Resume Commands

```sh
git switch main && git pull && git log --oneline -5
gh release view v0.3.3
npm run typecheck && npm run lint && npm run format:check && npm test
```

A signed release, in this order:

```sh
# 1. Bump the version, write docs/releases/v<version>.md, update the README if needed.
npm version <version> --no-git-tag-version

# 2. Run the checks (with test:e2e), commit "chore(release): prepare Edikte <version>".

# 3. Build, sign and notarise. Fingerprint and profile: the local signing guide named in the
#    user's global Claude instructions; run its `signing-check apple` and `signing-check notary` first.
EDIKTE_MAC_IDENTITY=<fingerprint> EDIKTE_NOTARY_PROFILE=<profile> npm run dist:mac:signed -- --wait-for-unlock

# 4. Tag and push. The tag starts the Release workflow, which creates a draft.
git tag -a v<version> -m "Edikte v<version>" && git push origin main v<version>

# 5. Compare sizes and digests with the draft (gh release view --json assets gives both),
#    write SHA256SUMS.txt from the four signed Mac files plus the Windows line, then:
gh release upload v<version> dist/Edikte-<version>-mac-*.dmg dist/Edikte-<version>-mac-*.zip <dir>/SHA256SUMS.txt --clobber
gh release edit v<version> --notes-file docs/releases/v<version>.md --draft=false --latest
```

## Decisions Made

- Accept built-in plugins instead of switching them off. `--safe-mode` keeps them on by design, and `--bare` signs in only with an API key, which would break Claude subscription use. Built-in plugins ship inside the binary the user already runs, like its built-in tools.
- Match on `path === "builtin"` and `source === "<name>@builtin"` together, so a plugin loaded from disk cannot pass by name or source alone.
- No new fixture file: the recorded 2.1.336 run contains a local path, a session ID and socket paths. A focused init-line test covers the regression.
- Ignore `.claude/` in ESLint rather than remove the worktrees: they belong to other sessions, and `detail-layout` holds the signed 0.3.2 packages.
- The Windows line of `SHA256SUMS.txt` came from GitHub's asset digest instead of downloading the workflow's checksum file.
- 0.3.3, not 0.4.0: a fix release; the roadmap reserves 0.4 for "watch for changes".
