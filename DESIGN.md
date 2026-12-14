# Team SKF design contract

Team SKF uses the light SUMI workspace implemented in `src/app/sumi.css`. This stylesheet loads after `globals.css` and supplies the current visual tokens and responsive shell. [The November Liquid Glass document](./docs/history/liquid-glass-2026-11.md) is historical.

## Appearance

- Warm off-white page (`#f5f4f0`), white cards, green-black primary text (`#202723`) and restrained green actions.
- Locally hosted Inter, tabular money values, clear headings and visible text for payment states.
- Solid surfaces, fine borders and quiet spacing. No theme switcher.
- Payment labels and totals reflect authoritative backend records. Styling must not change charged amounts, fee periods, receipt eligibility or access checks.

## Navigation and interaction

- The five primary destinations are Home, Students, Finance, Events and Academy.
- Phones use fixed bottom navigation; desktop uses the fixed sidebar. Contextual screens remain within their parent workspace.
- Shared shell rules include `.app-frame`, `.app-main`, `.app-topbar`, `.content-shell`, `.surface-card`, `.list-row` and `.summary-strip`.
- Keep keyboard focus visible, dialogs contained with focus restoration, and icon controls labelled.
- Use at least 44px touch targets, wrap long names and labels, and support narrow screens and enlarged text without page overflow.
- Loading, empty, error and permission states explain the next available action.

## Release verification

`npm run build` runs `scripts/check-production-css.mjs` after compilation. The verifier reads the CSS linked by sign-in and workspace HTML, including Vercel adapter prerender fallbacks. It checks core selectors and mobile/desktop navigation declarations. Missing HTML, linked styles or shell rules fail the release.

A release also needs tests, lint, TypeScript, the production dependency audit, and production health checks. Verify rendered pages at phone and desktop widths before considering a UI release complete.
