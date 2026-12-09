# Session Handoff — 2026-12-09 (Claude CLI analysis fix)

## Completed

- `41d0be9 fix(cli): accept the plugins built into the Claude CLI`, on the local branch `fix/claude-builtin-plugins` (based on `origin/main` at `7d44c98`). Not pushed, not merged.
- Symptom: in the installed signed 0.3.2 app, an analysis with "Claude (CLI) · opus" failed with "Die Antwort des KI-Modells hatte nicht das erwartete Format." (`provider_invalid_output`). The analysis row in the real database (`analyses.id = 3`, read read-only) stored the message "The CLI loaded plugins".
- Cause: Claude Code 2.1.336 lists four plugins in its `system/init` line, each as `{ name, path: "builtin", source: "<name>@builtin" }` (`cc-plugin-agents-md`, `cc-plugin-privacy`, `cc-plugin-plugin-authoring`, `cc-plugin-verbs`). Its `--help` says `--safe-mode` keeps built-in plugins on. `ClaudeStreamParser.readInit` in `src/main/ai/cli/claude-protocol.ts` rejected any non-empty plugin list; it was written against 2.1.226, which listed none.
- Fix: `isBuiltInPlugin` accepts a plugin only when `path` is `"builtin"` and `source` is `"<name>@builtin"`. Plugins from disk still fail the run, as do tools other than `StructuredOutput`, MCP servers and skills.
- `SESSION_HANDOFF.md`: this file, replacing the 0.3.2 release handoff. That one is in git history at `7d44c98`.

## Key Files Changed

- `src/main/ai/cli/claude-protocol.ts`: `BuiltInPluginSchema`, `isBuiltInPlugin`, the loaded-list check in `readInit`, the comment on `CLAUDE_ISOLATION_ARGS`
- `tests/ai/cli/claude-protocol.test.ts`: one test accepting the four built-in plugins as 2.1.336 reports them; two rejection cases (a disk path with an `@builtin` source, and a `builtin` path with another plugin's source)

## Verification State

- Reproduced with the user's CLI (`~/.local/bin/claude`, 2.1.336) and the app's isolation flags, in a temp folder with the app's environment whitelist: two short Haiku runs. The init line lists the four built-in plugins; tools are `["StructuredOutput"]` with `--json-schema`, MCP servers and skills are empty, and the result carries `structured_output`.
- The recorded 2.1.336 structured-output run passes the fixed parser (throwaway Vitest file, deleted afterwards; the recording stayed in the session scratchpad and is not in the repo).
- On `41d0be9`'s tree: `npm run typecheck` passes; `npm run format:check` passes; `npm test` passes (81 files, 829 tests, 2 skipped); `npx eslint src tests` passes.
- `npm run lint` fails with 3,896 errors, all in `.claude/worktrees/detail-layout/`: ESLint scans the side-session worktree. None are in the changed files, which lint clean.
- Not run: `npm run test:e2e` (only main-process parser code changed; no preload, build config or app shell changes). Not checked: a real analysis in the app with the fix, which needs a new build.

## Remaining / Known Gaps

- The installed app in `/Applications` is the released 0.3.2 and still has the bug. The fix reaches it only through a new build (a 0.3.3 release, or a local build). After that, "Erneut versuchen" on the failed analysis retries it.
- `fix/claude-builtin-plugins` needs a push and a merge into `main` (or a PR). The user has not been asked yet.
- `globalIgnores` in `eslint.config.mjs` does not list `.claude/`, so `npm run lint` in the main checkout fails while a side-session worktree exists. Adding the folder to the ignores, or removing the merged worktrees, would fix it.
- The error text the user saw ("nicht das erwartete Format") does not say that the CLI loaded something unexpected. A clearer code for isolation failures would help the next time a CLI release changes its init line.
- The installed 0.3.2 app has now been started with the real data folder (its log shows "Edikte 0.3.2 started" at 2026-12-09T21:52Z, and `migration-backups` changed at the same time). Whether the Keychain asked for "Edikte Safe Storage" is unknown.
- Carried over from the 0.3.2 handoff, still open: `.github/workflows/release.yml` writes "unsigned builds" into the draft's notes; written permission for the OpenAI and Anthropic logos has not been requested; Windows builds stay unsigned; three side-session worktrees remain (`unruffled-jones-c31d7b`, `modest-burnell-80226c`, `detail-layout`, branches merged; the signed 0.3.2 packages are in `detail-layout/dist/`); the README detail screenshot ends above the AI analysis; the insolvency "Notice details" card leaves blank space at 960 px; roadmap W1 (timeline per listing) is next and needs its own approval.

## Resume Commands

```sh
git switch fix/claude-builtin-plugins && git log --oneline -3
npx vitest run tests/ai/cli/claude-protocol.test.ts
npm run typecheck && npx eslint src tests && npm run format:check && npm test
```

Merge into `main` after review:

```sh
git switch main && git pull --ff-only && git merge --ff-only fix/claude-builtin-plugins && git push origin main
```

A signed release follows the steps in the 0.3.2 handoff (`git show 7d44c98:SESSION_HANDOFF.md`, section "Resume Commands") and the signing guide named in the user's global Claude instructions.

## Decisions Made

- Accept built-in plugins instead of switching them off. `--safe-mode` keeps them on by design, and `--bare` signs in only with an API key, which would break Claude subscription use. Built-in plugins ship inside the binary the user already runs, like the built-in tools the parser already reasons about.
- Match on `path === "builtin"` and `source === "<name>@builtin"` together, so a plugin loaded from disk cannot pass by name or source alone.
- No new fixture file: the recorded 2.1.336 run contains a local path, a session ID and socket paths. A focused init-line test covers the regression.
- The fix branch starts from `origin/main` (0.3.2), not from the stale local `main`. Local `main` was fast-forwarded to `origin/main` first.
