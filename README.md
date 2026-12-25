# Stacks — Library Inventory

A local-first library workspace for catalog, borrower records and daily circulation. No account, backend or subscription.

**Maintainer:** Anurag Mishra

This release rebuilds the original MERN assignment as a self-contained, static library workspace. The earlier source remains available in Git history.

## Run locally

Requires Node.js 22 or newer and npm.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Data is stored in IndexedDB in the current browser profile. Offline caching is enabled only in the production build.

## Use the library

1. **Catalog:** Add titles, authors, optional ISBN/category and total copies. Search, filter, edit or delete unused books.
2. **Members:** Add a borrower with an optional email. Existing circulation history prevents deletion of related records.
3. **Circulation:** Select an available title, a member and a due date. Return a loan once to release the copy. Due dates before today are rejected for new checkouts.
4. **Overview:** See actual stock, active loans and overdue records. Sample records are optional and only load after confirmation into an empty library.
5. **Settings:** Change theme, export JSON, restore a validated backup or clear the local library. Restore and clear explicitly ask for confirmation.

## Checks

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

The browser suite runs the production build via Vite preview. Set `CHROMIUM_PATH` to an existing Chromium executable when necessary.

## Implementation

TypeScript, Vite, native CSS, IndexedDB, Node test runner and Playwright. Relative build paths work on repository-based GitHub Pages. See [design and test notes](docs/ENGINEERING.md) for architecture, invariants, deployment and privacy.

On a production HTTPS site, open Stacks online once and wait for **Offline ready**. It can then reopen without a connection, and compatible browsers can install it from their own menu. An update becomes active after all Stacks tabs close. Browser storage eviction or clearing data can remove the app cache and records; keep a backup.

This application is a single-device, browser-local project, not a shared school library service. It does not authenticate staff or synchronise records between devices.
