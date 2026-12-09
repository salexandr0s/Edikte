# Session Handoff — 2026-12-09

## Completed

A roadmap for the releases after v0.3.0 was written and approved, and its first package (W0) is committed on `feat/w0-groundwork`. Nothing is pushed.

- `fd3fa35 fix(alerts)`: stored alert-rule queries are parsed with `ListingQuerySchema` before they are compared or used for matching. Before, a query schema that gained a defaulted field made every rule look edited, which raised its revision and discarded its pending matches.
- `7c81901 feat(main)`: the main window reopens at its last size and position (`window-state.json` in the data folder). Log lines also go to `logs/edikte.log`, set aside at 1 MB, three files kept.
- `5d9e099 fix(ui)`: an open collapsible no longer stays at the height measured when it opened, so content that loads or expands later is not cut off.
- `1c6d02f feat(dashboard)`: channel `sync:history` and a "Sync history" list in the dashboard's data freshness card.

## Key Files Changed

- Alerts: `src/main/db/notification-store.ts`, `tests/db/notification-store.test.ts`
- Window and log: `src/main/window-state.ts`, `src/main/log.ts`, `src/main/paths.ts`, `src/main/index.ts`, `tests/main/window-state.test.ts`, `tests/main/log.test.ts`
- Sync history contract and main: `src/shared/domain.ts` (`SyncRunDetailSchema`), `src/shared/ipc.ts`, `src/shared/ipc-channels.ts`, `src/main/db/sync-store.ts` (`listSyncRuns`), `src/main/ipc/register.ts`
- Sync history renderer: `src/renderer/src/features/dashboard/sync-history.tsx`, `use-sync-history.ts`, `source-health.tsx`, `i18n/de.json`, `i18n/en.json`, `src/renderer/src/features/listings/sync-badge.ts`, `sync-bar.tsx`, `src/renderer/src/dev/mock-bridge.ts`
- Styles: `src/renderer/src/styles/app.css` (`--animate-collapse-down`)

## Verification State

- `npm run typecheck`, `npm run lint` and `npm run format:check` pass on `1c6d02f`.
- `npm run test:e2e` passes (one Playwright Electron journey).
- `npm test`: every suite passes except, in some runs, `tests/ai/cli/process.test.ts` ("on Windows, stops the tree with taskkill") and `tests/ai/cli/node-script.test.ts`. Both spawn real processes. They failed in one of two full runs on the untouched `81d232d` tree and pass when `npx vitest run tests/ai/cli` runs alone.
- The alert upgrade test fails without the fix and passes with it.
- Built app against a temporary `EDIKTE_USER_DATA_DIR`: a saved position was restored, a changed position was saved on close, an off-screen position fell back to the centred default, and `logs/edikte.log` was written.
- Renderer preview with the mock bridge: sync history checked in German and English, light and dark, at 960 px and 1280 px, with no console errors and no horizontal scrolling. The existing collapsible on the detail screen still opens to full height and closes.
- A read-only reviewer found no important defects. Its five small findings and one accessibility note are fixed in the commits above.
- Not verified: window restore on Windows and on a second display (logic covered by unit tests only); log rotation on Windows while another program holds an older file.

## Remaining / Known Gaps

- The branch is local. Pushing and opening a pull request wait for the user.
- Every later package needs its own review and approval before coding. Next is W1: a timeline per listing, migration `0008_case_changes`, `src/main/db/change-store.ts`, channel `listings:timeline`.
- Found, not fixed: the shared strings `errors.site_unavailable`, `errors.site_changed` and `errors.rate_limited` name edikte.justiz.gv.at, although JustizOnline, Nominatim and the ChatGPT connection raise the same codes. The sync history therefore shows the run's technical note and no translated failure line.
- Found, not fixed: the two timing-dependent tests in `tests/ai/cli` named above.
- The sync history shows the ten newest runs and has no paging.

## Resume Commands

```sh
git switch feat/w0-groundwork && git log --oneline -5
npm run typecheck && npm run lint && npm run format:check
npm test
npx vitest run tests/ai/cli   # when the full run fails there
npm run test:e2e
npm run dev:renderer          # then open the URL from: portless get edikte
```

The approved roadmap is outside the repository: `~/.claude/plans/do-a-full-functionality-glimmering-salamander-of-88418961-4ec5-46f0-82bb-901b1f22b500.md`.

## Decisions Made

- User choices for the roadmap: all four feature groups (watch for changes, decide on a property, report research, location and price context), public data services opt-in per service, macOS builds signed and notarised on this Mac.
- Every new field on `ListingRowSchema` and `ListingQuerySchema` needs `.default(...)`, because rows and queries are stored as JSON in `listing_discoveries.snapshot`, `alert_matches.snapshot` and `filter_alerts.query`. `ROW_0_3_0` in `tests/db/notification-store.test.ts` is frozen for that reason.
- Window state lives in a JSON file, not in Settings: the renderer never needs it, and it must be readable before the window exists.
- `SyncRunDetailSchema` adds only `errors` to the run summary. `scope` and `failureCode` were left out because the list does not show them.
- The saved window position is used only when at least 120 px by 16 px of the title bar lies on a connected screen.
- The log file follows an error's `cause` up to three levels. Callers still must not pass tokens, keys, prompts or document text.
