# Session handoff for Edikte 0.3.8 · 25 December 2026

## Completed

[Edikte 0.3.8](https://github.com/salexandr0s/Edikte/releases/tag/v0.3.8) was released from `81b6f06`. The first import adjusts its speed to response times on each site. All requests still run one at a time through the same queue. Notice selection, regional verification, parsing, report handling and the database schema stayed the same.

The signed Apple silicon app replaced 0.3.7 in Applications. The installed binary passed its startup check with a temporary profile. I also reopened the temporary listings and checked provider detection in the installed app. The previous application and 0.3.7 installers went to the Trash. The user's profile stayed closed.

## Key files

- `src/main/scraper/initial-sync-pace.ts` defines the limits for each site.
- `tests/scraper/initial-sync-pace.test.ts` covers the thresholds, slower responses and recovery. `tests/scraper/client.test.ts` checks a 392-request import, the one-second gaps around a download, malformed JSON and cancellation during a server pause.
- `README.md`, `CLAUDE.md` and `docs/releases/v0.3.8.md` describe the new limits. Both package manifests specify 0.3.8.

## Verification

- With Vienna and both sources selected, the 0.3.7 reader took 104.7 seconds. Two first imports with the signed 0.3.8 app took 62.2 and 57.2 seconds. In the final ZIP, the first results appeared after 1.1 seconds and all 303 notices were searchable after 7.4 seconds. A full refresh after restarting took 24.3 seconds and retained both downloaded PDFs.
- Both clean profiles matched all 91 court notices, 212 insolvency offers, 64 short appraisals and 983 file links. One court page listed the same attachments in a different order. The 23 JustizOnline index pages contained 2,209 distinct entries, including 645 real estate offers. All 212 Vienna offers had fresh detail pages. The other regions used 432 verified fingerprints and one further detail check.
- The captured responses replayed in 56.9 seconds. All 392 requests matched the original order. A replay with a 429 and a 503 respected both server pauses and kept every record and file link. Two live PDF checks verified 31 court pages and 17 insolvency pages. The upgrade test preserved settings, filters, notes, stars, hidden status, listings and report links.
- 873 standard tests and three desktop workflows passed. The private HTML regression test passed separately. Two opt-in live tests were excluded. Type checks, lint, formatting, dependency audits, [CI](https://github.com/salexandr0s/Edikte/actions/runs/51827031224) and [release builds](https://github.com/salexandr0s/Edikte/actions/runs/51827031644) passed.
- Apple notarized both applications and both disk images. Gatekeeper accepted all four Mac downloads. The Windows installer passed installation and startup checks in CI. The five packages and checksum file were public and all digests matched.

## Remaining considerations

- A minute is a target for the default Vienna first sync. A larger selection, expired seven-day region checks, network delays and server pauses can extend the run. PDFs remain on demand.
- When the private corpus test was also applied to the live Vienna sample, one of 43 auctions lacked a Schätzwert, above that test's 2% threshold. That notice supplied only an Ausrufpreis and a minimum bid. Both are retained. The app keeps opening prices separate from appraisals.
- The signed Intel app passed architecture and signature checks but could not run locally. The Windows installer is unsigned.
- GitHub Actions creates an unsigned draft. Package the Mac apps locally with the normal build umask of 022. Keep QA captures private in a separate directory. Replace the Mac packages and checksum file in the draft and retain the Windows installer before publishing. See the handoff in `v0.3.6` for the release commands.
- The three side worktrees and unrelated roadmap items remain unchanged.

## Resume commands

```sh
git status -sb
git log -5 --oneline
gh release view v0.3.8
npm run typecheck && npm run lint && npm run format:check && npm test
npm run test:e2e
```

## Decisions

Only a first import can advance from one request per second to two, four, eight and finally nine. The shortest interval is 112 ms. It requires ten successes including four consecutive replies under 125 ms. A response taking at least 125, 250 or 500 ms limits the pace to eight, four or one request per second respectively. A request failure disables acceleration on that host for the remainder of the import. Refreshes and downloads retain one-second spacing.
