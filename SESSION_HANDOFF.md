# Session Handoff — 2026-12-09

## Completed

Edikte 0.3.2 is released: https://github.com/salexandr0s/Edikte/releases/tag/v0.3.2. The tag `v0.3.2` is at `feb2efa`; `main` is one commit ahead with this handoff.

- `83a5227 feat(detail)`: the listing detail screen is a stack of bands. Auction details sit next to the documents at the top, everything else runs at full width below, and no scroll position has an empty column. Notes moved from a card into a dock at the window's bottom edge (`notes-dock.tsx`, renamed from `notes-card.tsx`), opened from its bar or from the Notes button in the title row.
- `1a78a46 feat(detail)`: the analysis card uses the full width: summary next to the edict checks, risks as a card grid, the other sections in two or three columns.
- `a395995 feat(detail)`: the insolvency, short report, related edicts and edict labels cards are laid out in columns.
- `8d93679 docs(readme)`: the two detail screenshots and their captions.
- `feb2efa chore(release)`: version 0.3.2 and `docs/releases/v0.3.2.md`.
- The four Mac packages on the release are signed and notarised like those of 0.3.1. The Windows installer comes from the release workflow and is unsigned.

Edikte 0.3.1 was released earlier the same day: https://github.com/salexandr0s/Edikte/releases/tag/v0.3.1, with the tag `v0.3.1` at `6720175`.

- The four Mac packages on the release are signed with a Developer ID certificate of Block Consult GmbH and notarised by Apple. The Windows installer comes from the release workflow and is unsigned.
- `760ea76`, `199a167`: `npm run dist:mac:signed` (`scripts/dist-mac-signed.mjs`, `electron-builder.signed.yml`, `build/entitlements.mac.plist`).
- `6daeeaa chore(release)`: version 0.3.1, `docs/releases/v0.3.1.md`, and the README sections "Erster Start" / "First start".
- `6720175 fix(build)`: packages contain only `out/`, `package.json` and the runtime dependencies. See "Packaging bug" below.

Also part of 0.3.1, from earlier the same day:

- W0 of the roadmap (`fd3fa35`, `7c81901`, `5d9e099`, `1c6d02f`): alert rules survive query-schema changes, the window remembers its size and position, a log file, and a sync history in the dashboard.
- Two fix branches (`0a24040`, `34c2833`): shared site error texts no longer name edikte.justiz.gv.at, a CLI is killed before a Windows run ends, and the npm-script detection test has 20 s.
- `0f7a88d feat(ai)`: the Claude CLI model list gains Fable. The Codex CLI list comes from `codex debug models --bundled`, read once per CLI version, with the fixed list as fallback.
- `0e6b3c1 feat(settings)`: Appearance setting (same as system, light, dark). Main sets `nativeTheme.themeSource`; the CSS is unchanged.
- `36fcb71 feat(settings)`: each provider card shows the OpenAI, Claude or Anthropic mark. About and the README state that Edikte is not affiliated with either company.

## Packaging bug

`mac.files` and `win.files` in `electron-builder.yml` held only an exclusion. electron-builder keeps a platform's patterns in a list of their own and adds `**/*` to a list without an include. Every package since 0.1.0 therefore carried the whole project folder.

- Packages from CI for 0.1.0 to 0.3.0 contain the repository's tracked files next to the app: source, tests, docs. The repository is public, so nothing private is in them. Those releases were left as they are.
- The first signed 0.3.1 build was made on the development Mac and contained ignored local files as well: `.claude/worktrees/`, `SESSION_HANDOFF.md`, `test-results/` and the two appraisal reports in `corpus/gutachten/`. Those four packages were uploaded to Apple's notary service and then deleted locally. They were never put on GitHub. The difference showed as 27 MB more than the CI packages.
- The tag `v0.3.1` first pointed at `6daeeaa`, which does not have the fix. With the user's confirmation the unpublished draft and the tag were deleted and the tag was created again on `6720175`, so the published release has the fix on all three platforms.
- Fix: each platform section has the complete file list. `scripts/app-contents.mjs` reads the archive's index; `scripts/run-self-check.mjs` (used by CI for all three packages) and `scripts/dist-mac-signed.mjs` (before anything goes to Apple) stop when the app carries anything else.

## Key Files Changed

- Detail screen (0.3.2): in `src/renderer/src/features/detail/` the files `detail-screen.tsx`, `detail-header.tsx`, `notes-dock.tsx`, `documents-card.tsx`, `auction-facts.tsx`, `fact-list.tsx`, `insolvency-card.tsx`, `kurzgutachten-card.tsx`, `related-card.tsx`, `edict-labels-card.tsx`, eight files in `analysis/`, `i18n/de.json` and `i18n/en.json`; `src/renderer/src/components/ui/icons.tsx` (`PencilIcon`); `docs/screenshots/detail-*-light.png`; `README.md`
- Release 0.3.2: `package.json`, `package-lock.json`, `docs/releases/v0.3.2.md`
- Packaging: `electron-builder.yml`, `scripts/app-contents.mjs`, `scripts/run-self-check.mjs`
- Signing: `scripts/dist-mac-signed.mjs`, `electron-builder.signed.yml`, `build/entitlements.mac.plist`, `package.json` (script `dist:mac:signed`), `README.md` and `CLAUDE.md` (how to run it)
- Release: `package.json`, `package-lock.json`, `docs/releases/v0.3.1.md`, `README.md`
- Models: `src/main/ai/cli/claude-protocol.ts`, `codex-protocol.ts`, `codex-provider.ts`, `cli-provider.ts`, `cli-runtime.ts`, `tests/ai/cli/codex-protocol.test.ts`, `codex-provider.test.ts`, `fake-cli-harness.ts`, `fixtures/fake-cli.mjs`
- Appearance: `src/shared/domain.ts` (`ThemeSettingSchema`, `Settings.theme`), `src/main/index.ts` (`applyTheme`), `src/renderer/src/features/settings/appearance-card.tsx`, `settings-screen.tsx`, `i18n/de.json`, `i18n/en.json`, `src/renderer/src/components/ui/icons.tsx`
- Logos: `src/renderer/src/features/settings/providers/provider-logo.tsx`, `provider-heading.tsx`, `about-card.tsx`
- Mock data: `src/renderer/src/dev/mock-providers.ts`

## Verification State

- On `feb2efa`: `npm run typecheck`, `npm run lint`, `npm run format:check` pass; `npm test` passes (80 files, 824 tests, 4 skipped: three read the local corpus, which the worktree does not have, and one is the opt-in live test); `npm run test:e2e` passes. CI on `main` and the Release workflow passed for `feb2efa`.
- Detail screen: checked in the mock renderer in German and English, light and dark, at 960 px and 1600 px, on an auction with an analysis and on an insolvency sale. A scripted run of 26 keyboard and mouse checks on the notes dock passes: the field takes the focus on open, Escape saves and closes, focus returns to the control that opened the dock, the page does not jump, and the dock covers nothing at the end of the scroll.
- Signed build from the tree of `feb2efa`, made in the `detail-layout` worktree: the same checks with the same results as for 0.3.1 below.
- Release 0.3.2: the four Mac files on GitHub have the SHA-256 sums of the local signed files. `SHA256SUMS.txt` lists them and the Windows installer's sum from the workflow. After publishing, all six files were downloaded without sign-in and match the sums. Gatekeeper reports "Notarized Developer ID" for both downloaded disk images and for both apps from the downloaded zips. The notes equal `docs/releases/v0.3.2.md`, and GitHub reports v0.3.2 as the latest release.
- On `6720175`: `npm run typecheck`, `npm run lint`, `npm run format:check` pass; `npm test` passes (81 files, 826 tests, 2 skipped); `npm run test:e2e` passes. CI on `main` and the Release workflow (with the contents check on all three packages) passed for `6720175`.
- Packaging fix: unsigned test builds for macOS arm64 and Windows x64 contain only `out/`, `package.json` and `node_modules/`, with the one SQLite binary for the target; the archive shrank from 97 MB to 45 MB. The self-check passes on the fixed Mac build and rejects the old one with the list of extra entries.
- Signed build from `6720175`: both apps pass the contents check, 29 executables in each carry the certificate's signature, Apple accepted all four uploads (two apps, two disk images), the tickets are stapled, and Gatekeeper reports "Notarized Developer ID" for both disk images and for the apps taken from the disk images and the zips. The self-check passed on the arm64 app from the disk image. Both zips were unpacked again afterwards and contain nothing unexpected.
- Release 0.3.1: the four Mac files on GitHub have the SHA-256 sums of the local signed files. `SHA256SUMS.txt` lists them and the Windows installer's sum from the workflow. The notes equal `docs/releases/v0.3.1.md`.
- Not verified, for either release: the x64 app cannot be started on this Mac (no Rosetta); its signature, ticket and architecture are checked. The Windows installer is checked only by the workflow's self-check.

## Remaining / Known Gaps

- First signed install over an unsigned 0.3.0: the Keychain may ask once for "Edikte Safe Storage" because the signature changed. Not tested; the release notes and the README say so.
- The app in `/Applications` on the development Mac was 0.2.0 with an ad hoc signature. It is now the signed 0.3.2, copied from the arm64 disk image; the old app is in the Trash. It has not been started since. Its first start migrates the real database from 0.2.0 after the snapshot in `migration-backups`, and is a case of the Keychain question above.
- `.github/workflows/release.yml` still writes "unsigned builds" into the draft's notes and builds unsigned Mac packages; the notes and Mac files are replaced by hand.
- OpenAI's and Anthropic's brand rules limit use of their logos in other products. The user chose the official marks; written permission has not been requested.
- Windows builds stay unsigned; no Windows signing account exists.
- Three side-session worktrees remain: `.claude/worktrees/unruffled-jones-c31d7b`, `.claude/worktrees/modest-burnell-80226c` and `.claude/worktrees/detail-layout`. Their branches are merged. The signed 0.3.2 packages are in `dist/` of `detail-layout`. `feat/mac-signing` and `fix/package-contents` are merged too and exist only locally.
- `main` was pushed from the `detail-layout` worktree, so the main checkout's local `main` is behind `origin/main` until `git pull`.
- README: at 1280 × 800 the detail screenshot ends above the AI analysis, so its caption names the auction details and documents. Showing the analysis again needs a second capture in `scripts/readme-screenshots.mjs`.
- Insolvency sales: the "Notice details" card has four facts and leaves blank space next to a document list of three files, most at 960 px. Moving the notice description into that card would fill it but changes the card's title.
- Roadmap: W1 (timeline per listing) is next and needs its own review and approval. From W4 the light/dark override is done; from W6 the signed build is done, the update notice is not.

## Resume Commands

```sh
git switch main && git pull && git log --oneline -5
gh release view v0.3.2
npm run typecheck && npm run lint && npm run format:check && npm test
```

A signed release, in this order:

```sh
# 1. Bump the version, write docs/releases/v<version>.md, update the README. Do not commit yet.
npm version <version> --no-git-tag-version

# 2. Build, sign and notarise from that tree. Fingerprint and profile: the local signing guide
#    named in the user's global Claude instructions. Signing works with a locked screen;
#    Apple's sign-in does not, so the script waits for an unlock.
EDIKTE_MAC_IDENTITY=<fingerprint> EDIKTE_NOTARY_PROFILE=<profile> npm run dist:mac:signed -- --wait-for-unlock

# 3. Run the checks, commit, tag, push. The tag starts the Release workflow, which creates a draft.
git tag -a v<version> -m "Edikte v<version>" && git push origin main v<version>

# 4. On the draft: compare package sizes with the workflow's, replace the four Mac files,
#    regenerate SHA256SUMS.txt (keep the Windows line), set the notes, compare the digests, publish.
gh release upload v<version> dist/Edikte-<version>-mac-*.dmg dist/Edikte-<version>-mac-*.zip SHA256SUMS.txt --clobber
gh release edit v<version> --notes-file docs/releases/v<version>.md --draft=false --latest
```

The approved roadmap is outside the repository: `~/.claude/plans/do-a-full-functionality-glimmering-salamander-of-88418961-4ec5-46f0-82bb-901b1f22b500.md`.

## Decisions Made

- Detail screen: every band is one full-width card or a pair of cards in one grid row, so a short card never leaves an empty column beside a long one. Notes are a `sticky bottom-0` dock as the last child of the screen. It is reachable at any scroll position, and at the end of the scroll it lands under the last card instead of covering it.
- Facts and analysis sections use CSS subgrid, so values line up across a row when a label wraps.
- Places for the roadmap cards, none built: D1 status in the title row, its checklist with D2 and C4 in a new pair band under the auction details, C7 under the document list, R4 under the summary in the analysis card, W1 in place of "Other edicts of this case".
- 0.3.2 and not 0.4.0: the roadmap reserves 0.4 for "watch for changes".
- Signing runs on this Mac, not on GitHub runners: the certificate and the notary profile stay in its Keychain. The fingerprint and profile name are passed through the environment and are not in the repository.
- The certificate is selected by SHA-1 fingerprint, because the Keychain also holds certificates of another team.
- `allow-jit` is the only entitlement. Library validation stays on; it works because electron-builder signs the SQLite addon with the same certificate.
- `electron-builder.signed.yml` extends the unsigned config and switches `resetAdHocDarwinSignature` off, since the Developer ID signature is made after the fuses are set.
- `signIgnore` keeps locale and data files from getting a signature each; that took 10 to 20 minutes per architecture. The script then checks every Mach-O file in the bundle against the certificate, so a skipped executable fails the build.
- The script uploads to Apple itself (`notarize: false` in the config). It signs both architectures first, uploads both in parallel, and with `--wait-for-unlock` waits when the screen is locked, because the notary profile is unreadable then.
- The disk images are signed, notarised and stapled as well, so Gatekeeper accepts an image before the app inside is opened.
- `APPLE_KEYCHAIN` stays unset: the notary profile is found only through the default Keychain lookup.
- The file list is repeated in `mac.files` and `win.files` instead of shared at the top level. A shared list plus a platform exclusion is what triggered the packaging bug, and `${platform}` in a shared pattern would name the build machine, not the target.
- The contents check is part of the self-check script, so CI needs no new step.
- Theme: `nativeTheme.themeSource` in main instead of a CSS class, so the existing `prefers-color-scheme` styles and the map styles follow without changes.
- Codex models come from the CLI's bundled catalogue, not from the network refresh, so listing models starts no request.
