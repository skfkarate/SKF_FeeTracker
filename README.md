# Team SKF

Team SKF is SKF Karate's staff workspace for students, fees, finance, events and academy operations. It uses Next.js 16 and Tailwind CSS 4. The repository retains its existing GitHub name, `skfkarate/SKF_FeeTracker`; the local application folder is `Team-SKF` and the npm package is `team-skf`.

## Design and navigation

[DESIGN.md](./DESIGN.md) describes the current light SUMI interface. Home, Students, Finance, Events and Academy are the primary destinations, with bottom navigation on phones and a sidebar on desktop. The current application name is **Team SKF**, including the sign-in page, browser title and installed PWA.

[Release reconciliation](./docs/releases/2026-12-14-team-skf.md) records the branch audit and deployment repair. [The status document](./SKF-FeeTrack-STATUS.md) retains earlier implementation history.

## Development

```bash
npm ci
npm run dev
```

Open `http://localhost:3000`. Configure the backend URL, integration API key and independent session signing secret in `.env.local`. Never commit secrets. Existing `FEETRACK_*` variables, API routes and cookie names remain compatibility contracts for the backend.

## Production checks

```bash
npm test
npm run lint
npx tsc --noEmit
npm run audit:production
npm run build
git diff --check
npm run smoke:production
```

Use Node.js 24 to match production and CI. `npm run build` also verifies that compiled HTML links the current responsive styles. The check supports standard Next.js output and Vercel adapter output, including prerender fallback files.

To serve a build locally, run `PORT=3200 npm run start`. Production is deployed by Vercel from `main` at `https://fees.skfkarate.org`.

## Fee workflows

- Fee years begin at 2026 and include the next selectable year. Month arrows move in calendar order across year boundaries.
- Student links preserve the selected month and year. Monthly fee edits apply only to that student's selected period; paid and pending-verification rows remain locked.
- Settled payment states require a fresh backend read, and receipts require a verified receipt ID.
- Keep money rules unchanged: stored charged amounts are authoritative.

Commit only after the production checks pass. Keep backend-dependent work separate until its matching backend release is ready.
