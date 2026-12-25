# Session handoff for Edikte 0.3.7 · 25 December 2026

## Completed

[Edikte 0.3.7](https://github.com/salexandr0s/Edikte/releases/tag/v0.3.7) was built from `04fe269`. The first import adjusts its request rate separately for each source. It still uses the shared queue, reads every index page and collects all published document links. Subsequent refreshes and document downloads keep their previous rate.

The Apple silicon build replaced 0.3.6 in Applications. Signature checks and a startup test used the installed binary with a temporary data directory. No test used the user's profile.

## Key files

- `src/main/scraper/initial-sync-pace.ts` defines the response thresholds for each site.
- `src/main/scraper/client.ts` keeps reads and downloads sequential and preserves server deadlines across cancellation. JSON decoding runs before a response counts as successful.
- `src/main/services/sync/sync-service.ts` limits the faster rate to the first import from a source or a cancelled first attempt. Changing the region or forcing a full refresh does not reset successful import history.
- `tests/scraper/client.test.ts`, `tests/scraper/initial-sync-pace.test.ts` and `tests/services/sync/sync-service.test.ts` cover rate changes, invalid JSON, cancellation, downloads and refreshes.
- `CLAUDE.md`, `README.md` and `docs/releases/v0.3.7.md` describe the updated request limits.

## Verification

- On this Mac the live Vienna comparison took 391.5 seconds with the 0.3.6 reader and 106.8 seconds in the signed 0.3.7 app. All 303 notices were searchable within 9.2 seconds. A repeat full sync took 24.4 seconds.
- Both versions made 392 requests. The comparison matched all 91 court notices, 212 insolvency offers and 983 document links. It checked the listing content, prices, areas, report types, URLs, titles, filenames and published sizes. Two live PDFs passed download, SHA-256 and extraction checks. The court report had 31 pages and the insolvency report had 17.
- An offline replay with HTTP 429 on one site and HTTP 503 on the other returned the same records and reports after two retries.
- 871 automated tests and three Electron workflows passed. Two opt-in tests were excluded from the automated run. The separate live check used temporary profiles. Type checks, lint, formatting, dependency audit, [CI](https://github.com/salexandr0s/Edikte/actions/runs/51818690791) and [release builds](https://github.com/salexandr0s/Edikte/actions/runs/51818690951) passed.
- Apple notarized both app bundles and both disk images. Gatekeeper accepted all four Mac downloads. The five packages and checksum file were accessible without authentication, and all digests matched.

## Remaining considerations

- Both sources share one queue. The ceiling of four requests per second applies only while a site responds promptly. The app slows down for slow responses, errors and server requests to wait. Timings depend on the selection, network and age of region checks. Downloading PDFs remains a separate action.
- The Intel binary passed signature and architecture checks but could not run on this Apple silicon Mac. The unsigned Windows installer passed installation and startup checks in Windows CI.
- GitHub Actions creates an unsigned draft. Before publishing, replace the Mac assets with locally signed and notarized packages, keep the workflow Windows installer and refresh the checksums and release notes. The prior handoff in `v0.3.6` has the command sequence.
- Historical handoffs also list separate CLI, branding and roadmap work. The three existing side worktrees were left intact.

## Resume commands

```sh
git status -sb
git log -5 --oneline
gh release view v0.3.7
npm run typecheck && npm run lint && npm run format:check && npm test
npm run test:e2e
```

## Decisions

The previous full import needed nearly one second per page, including short responses. The initial import now starts at the usual rate, reaches two requests per second after two quick responses and four after five. A response taking at least 500 ms resets the streak. A failed request disables acceleration on that site for the rest of the import. The existing regional checks and notice selection logic are unchanged.
