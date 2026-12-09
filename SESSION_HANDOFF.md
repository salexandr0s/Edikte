# Session Handoff — 2026-12-09

## Completed

`main` holds everything up to `0d3caf9` and is pushed to `origin`. CI on `main` for `0d3caf9` passed.

- W0 of the roadmap (`fd3fa35`, `7c81901`, `5d9e099`, `1c6d02f`): alert rules survive query-schema changes, the window remembers its size and position, a log file, and a sync history in the dashboard.
- Two fix branches merged (`0a24040`, `34c2833`): shared site error texts no longer name edikte.justiz.gv.at, a CLI is killed before a Windows run ends, and the npm-script detection test has 20 s.
- `0f7a88d feat(ai)`: the Claude CLI model list gains Fable. The Codex CLI list comes from `codex debug models --bundled`, read once per CLI version, with the fixed list as fallback.
- `0e6b3c1 feat(settings)`: Appearance setting (same as system, light, dark). Main sets `nativeTheme.themeSource`; the CSS is unchanged.
- `36fcb71 feat(settings)`: each provider card shows the OpenAI, Claude or Anthropic mark. About and the README state that Edikte is not affiliated with either company.
- `4001598`, `0d3caf9`: settings screenshots refreshed; Prettier ignores `.claude/worktrees/`.

On `feat/mac-signing`, not merged and not pushed:

- `760ea76 feat(build)`: `npm run dist:mac:signed` (`scripts/dist-mac-signed.mjs`, `electron-builder.signed.yml`, `build/entitlements.mac.plist`).

## Key Files Changed

- Signing: `scripts/dist-mac-signed.mjs`, `electron-builder.signed.yml`, `build/entitlements.mac.plist`, `package.json` (script `dist:mac:signed`), `README.md` and `CLAUDE.md` (how to run it)
- Models: `src/main/ai/cli/claude-protocol.ts`, `codex-protocol.ts`, `codex-provider.ts`, `cli-provider.ts`, `cli-runtime.ts`, `tests/ai/cli/codex-protocol.test.ts`, `codex-provider.test.ts`, `fake-cli-harness.ts`, `fixtures/fake-cli.mjs`
- Appearance: `src/shared/domain.ts` (`ThemeSettingSchema`, `Settings.theme`), `src/main/index.ts` (`applyTheme`), `src/renderer/src/features/settings/appearance-card.tsx`, `settings-screen.tsx`, `i18n/de.json`, `i18n/en.json`, `src/renderer/src/components/ui/icons.tsx`
- Logos: `src/renderer/src/features/settings/providers/provider-logo.tsx`, `provider-heading.tsx`, `about-card.tsx`
- Mock data: `src/renderer/src/dev/mock-providers.ts`

## Verification State

- On `760ea76`: `npm run typecheck`, `npm run lint`, `npm run format:check` pass; `npm test` passes (81 files, 826 tests, 2 skipped); `npm run test:e2e` passes.
- Signed trial build, arm64, without notarisation (`npm run dist:mac:signed -- arm64 --no-notarize`): exit 0. The app in the disk image and in the zip is signed by the expected Developer ID certificate with the hardened runtime, `codesign --verify --deep --strict` passes with the team requirement, the only entitlement on the app and its helpers is `allow-jit`, the SQLite addon carries the same team's signature, the fuses read as configured, and the self-check passes on the app from the disk image.
- Notarisation has not run. The first full run stopped at Apple's notary sign-in: `notarytool` could not read the profile because the Mac's screen was locked (`IOConsoleLocked` was true; the same preflight had passed earlier with the screen unlocked). The script now checks the sign-in before it builds.
- Appearance: checked in the built app (system, light, dark, kept after restart). Logos and model lists: checked in the renderer preview in German and English, light and dark, at 960 px.
- Not verified: the x64 build cannot be started on this Mac (no Rosetta); the script checks its signature, ticket and architecture only. Windows window restore and log rotation as before.

## Remaining / Known Gaps

- Run the notarised build with the Mac unlocked (command below), then merge `feat/mac-signing` into `main` and push. Expect four uploads to Apple (app and disk image for each architecture).
- Version and release are the user's decision. `package.json` still says 0.3.0, so packages built now are named 0.3.0 although the code is newer than the published v0.3.0. A release needs a new version and tag; the tag starts `.github/workflows/release.yml`, which creates a draft release with unsigned packages. The signed Mac files then replace the unsigned ones and `SHA256SUMS.txt` is regenerated. The README sections "Nicht signierte App öffnen" / "Opening the unsigned app", the release text in `release.yml` and a new `docs/releases/v<version>.md` need updating with that release.
- First signed install over an unsigned 0.3.0: the Keychain may ask once for "Edikte Safe Storage" because the signature changed. Not tested.
- OpenAI's and Anthropic's brand rules limit use of their logos in other products. The user chose the official marks; written permission has not been requested.
- Windows builds stay unsigned; no Windows signing account exists.
- Two side-session worktrees remain: `.claude/worktrees/unruffled-jones-c31d7b` and `.claude/worktrees/modest-burnell-80226c`. Their branches are merged.
- Roadmap: W1 (timeline per listing) is next and needs its own review and approval. The light/dark override from W4 is done.

## Resume Commands

```sh
git switch feat/mac-signing && git log --oneline -3

# Preflight (`signing-check apple`, `signing-check notary`), fingerprint, profile and team:
# the local signing guide named in the user's global Claude instructions.
# The notary check fails while the screen is locked.
EDIKTE_MAC_IDENTITY=<fingerprint> EDIKTE_NOTARY_PROFILE=<profile> EDIKTE_MAC_TEAM_ID=<team> npm run dist:mac:signed

npm run typecheck && npm run lint && npm run format:check && npm test
```

The approved roadmap is outside the repository: `~/.claude/plans/do-a-full-functionality-glimmering-salamander-of-88418961-4ec5-46f0-82bb-901b1f22b500.md`.

## Decisions Made

- Signing runs on this Mac, not on GitHub runners: the certificate and the notary profile stay in its Keychain. The fingerprint and profile name are passed through the environment and are not in the repository.
- The certificate is selected by SHA-1 fingerprint, because the Keychain also holds certificates of another team.
- `allow-jit` is the only entitlement. Library validation stays on; it works because electron-builder signs the SQLite addon with the same certificate.
- `electron-builder.signed.yml` extends the unsigned config and switches `resetAdHocDarwinSignature` off, since the Developer ID signature is made after the fuses are set.
- The script signs and notarises the disk image itself (with a timestamp), in addition to the app that electron-builder notarises and staples, so Gatekeeper accepts the image before the app inside is opened.
- `APPLE_KEYCHAIN` stays unset: the notary profile is found only through the default Keychain lookup.
- Theme: `nativeTheme.themeSource` in main instead of a CSS class, so the existing `prefers-color-scheme` styles and the map styles follow without changes.
- Codex models come from the CLI's bundled catalogue, not from the network refresh, so listing models starts no request.
