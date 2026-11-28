# Testing

100% test coverage is the key to great vibe coding. Tests let you move fast, trust your instincts, and ship with confidence — without them, vibe coding is just yolo coding. With tests, it's a superpower.

## Framework

- Vitest 5 with `@testing-library/react` in jsdom
- Vite native TypeScript path resolution (`resolve.tsconfigPaths: true`)

## Running tests

```bash
npm test          # one-shot CI run
npm run test:watch # watch mode during development
```

## Test layers

- **Unit tests** — pure helpers and API/cache behavior in `tests/lib/`.
- **Component tests** — accessible UI behavior in `tests/components/`.
- **Integration tests** — not configured yet; use `npm run build` plus the production smoke scripts for release checks.
- **E2E tests** — not configured yet; browser QA should be added when a stable preview URL is available.

## Conventions

- Test files use `*.test.ts` or `*.test.tsx` under `tests/`.
- Import application modules through the `@/` alias; Vitest resolves it from `tsconfig.json`.
- Use explicit Vitest imports (`describe`, `it`, `expect`, `vi`) rather than globals.
- Reset global stubs and DOM cleanup through `tests/setup.ts`; API tests call `invalidateCache()` between cases.
- Prefer behavior assertions (returned values, accessible roles, emitted callbacks, fetch payloads) over existence checks.
