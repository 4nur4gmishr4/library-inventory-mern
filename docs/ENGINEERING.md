# Engineering notes

## Architecture

```mermaid
flowchart LR
    UI[Browser workspace] --> D[Domain operations and validation]
    D --> S[IndexedDB transaction]
    S --> DB[(Local library state)]
    DB --> UI
    UI --> B[JSON export and validated restore]
```

- `src/domain.ts`: typed books, members, loans; duplicate/reference validation; stock and circulation rules; actual metrics.
- `src/storage.ts`: single-record IndexedDB transaction. Reads and validates the latest stored state before applying a mutation. Concurrent tabs serialize writes rather than overselling a copy.
- `src/main.ts`: accessible navigation, views, forms and confirmation flows; broadcasts a change notification to other tabs.
- `src/style.css`: responsive light/dark system with reduced-motion support.
- `src/offline.ts` and `src/worker-template.ts`: verify service worker cache readiness and provide an offline production shell. Vite hashes emitted asset bytes, public icons/manifest and worker code to version the shell.

## Invariants

Every saved state and imported backup is validated. IDs are unique; ISBN and member email are unique when provided, after normalization. Copies are positive integers. Loan references exist; due dates cannot precede issue, return dates cannot precede issue or be future-dated. Active loans cannot exceed copies. Returning a loan twice is rejected. Books/members with loan history cannot be deleted, avoiding orphaned history. Backup replacement is one atomic transaction.

The default loan duration is 14 days. A loan is overdue strictly after its due date using the device's local calendar. Browser clocks can be changed; this is not an authoritative multi-user timestamp.

## Data and privacy

There are no network API calls, accounts, tracking SDKs or external fonts. Application assets are downloaded from the static host; all records remain in IndexedDB. Backups may contain borrower contact details and should be handled privately. Browser storage is not encrypted by the application and may be removed by browser cleanup. Export regular backups. An imported JSON file is capped at 10 MB, and state collection sizes are bounded. Input is rendered as escaped text, not interpreted as HTML.

## Offline application shell

The service worker precaches only the versioned same-origin static shell beneath its own registration scope. It does not intercept external requests, application records, downloaded backups or arbitrary resources. The manifest provides install icons, a start URL and standalone display. Initial use requires HTTPS (or localhost), internet and working browser storage. Offline updates activate after existing clients close, so no mixed build is forced into an open tab. On-device records stay in IndexedDB and are not erased when service worker caches are replaced. Browser install support varies; no install prompt is fabricated.

## Test coverage

Domain unit tests cover availability, duplicates, validation, returns, delete/history protection, metrics, date boundaries and backup round trip. Storage tests verify persistence, atomic failure rollback, concurrent checkout and replacement. Playwright exercises the actual production UI and mobile viewport, persistence, backup/restore and theme. The offline browser test disables network, reloads a cached build, edits a persisted book and verifies the result after reconnecting; it also verifies backup files are not cached and no external requests are made. Tests use only fictional records and isolated browser contexts.

## Deployment

The GitHub Pages workflow can be manually started; it builds and uploads only `dist/`. Enable Pages with **GitHub Actions** as the source in the repository settings before running. Vite's relative base keeps assets working at `/<repository>/`. No environment secrets or backend are required. Deployment is not part of local testing; verify the published URL and reload/persistence after deployment.

## Verified release checks

25 December 2026, isolated local Chromium and Node 24.24.0. Synthetic records only.

| Check                              | Result                                                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Domain and IndexedDB tests         | 18/18 passed                                                                                          |
| TypeScript + Vite production build | Passed                                                                                                |
| Playwright production UI           | 4/4 scenarios passed: circulation, mobile/theme, validation/pagination, offline reload/edit/reconnect |
| Mobile layout                      | 320 px and 390 px original layout checks; 390 px offline repository-prefix smoke, no body overflow    |
| npm dependency audit               | Zero reported advisories                                                                              |
| Production bundle                  | JS 26.94 kB (10.14 kB gzip); CSS 12.46 kB (3.43 kB gzip); HTML 1.12 kB; service worker 2.32 kB        |

Concurrent checkout was verified with the test IndexedDB implementation. The browser suite uses Chromium; physical mobile devices, actual browser installation prompts and alternative browser engines remain unverified. This is a local-first learning project, not a production multi-user service.
