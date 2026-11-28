# SKF Karate FeeTrack

FeeTrack is the staff-facing fee, admission and operations ledger for SKF Karate. It runs on Next.js 16 with the App Router and Tailwind CSS 4.

## Design contract

- [`DESIGN.md`](./DESIGN.md) is the only visual contract: **Aurora Glass v1.0**, from sections 1–7 of the supplied theme plan.
- [`SKF-FeeTrack-STATUS.md`](./SKF-FeeTrack-STATUS.md) records scope, decisions, verification and current git state.
- Navigation is a bottom bar on phones, a slim rail on desktop, the More sheet for the full destination list, and a compact top-right account control. There is no hamburger or full drawer.
- Mint and cyan are for the ring, highlighted bars, links, focus and selected tabs. Green, amber, red and blue are reserved for payment statuses, including blue for Partial.
- The account control includes Night/Day and Full/Lite appearance choices; both persist locally and change visuals only.
- The UI is mobile-first at 320px and verified at 200% text zoom without horizontal overflow or sub-44px controls.

## Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The app expects its FeeTrack backend through the configured API proxy; copy the required environment values into `.env.local` locally. Never commit secrets.

## Production checks

```bash
npm test
npx tsc --noEmit
npm run lint
NODE_OPTIONS=--max-old-space-size=4096 npx next build
git diff --check
```

To serve a production build locally:

```bash
PORT=3200 npm run start
```

Additional operational scripts are available:

```bash
npm run audit:production
npm run smoke:production
```

## Fee workflows

- Fee screens offer the next year as well as the current and previous years. `?month` and `?year` must be propagated when opening a student profile, otherwise the editor is locked rather than silently writing to the current month.
- Payment actions only show a settled state after a forced backend re-fetch verifies it. Proofs awaiting verification stay pending; receipt links open only with a verified receipt ID.
- Monthly fee edits are scoped to one student, month and year. Paid rows and rows pending verification are locked; a successful manual edit stores `manualFeeEdit` metadata and overrides the temporary 2026 black-belt installment override for that row.

## Working rules

- Commit only after tests, type-check, lint and build pass.
- Keep money rules unchanged: stored charged amounts win; no new formula variants.
- Do not change backend logic, database state, roles or access while doing UI work.
- Direct pushes to `origin/main` are used for this repo; no PR or deploy is created by this workflow.
