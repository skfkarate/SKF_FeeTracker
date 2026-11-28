# DESIGN.md: Restored Liquid Glass

This file is the only visual contract for SKF FeeTrack. Every screen, sheet, modal, navigation surface and state follows it.

Source: the long-lived dark Liquid Glass theme used from 18 Feb 2026 through 18 Nov 2026. Aurora Glass v1.0, its fixed glow and the Night/Day and Full/Lite switchers are retired. Current page alignment, layout classes and all non-theme fixes are preserved.

This is a theme-only restoration. Status calculation, money rules, labels, routes, access and workflows are unchanged.

## Vibe

A quiet black ledger with frosted glass surfaces. Black base, zinc text, subtle white hairlines and restrained status color. Calm, premium and fast — never decorative, neon or game-like.

The reference screenshot and preview are theme references only. FeeTrack keeps its own information architecture, labels, workflows and alignment system.

## Non-negotiables

1. One bold moment per screen. On the dashboard it is the collected-money ring.
2. Numbers are the heroes: amounts and totals are the largest, clearest text.
3. Emerald, amber, indigo and red are **payment-status colors only**. White and zinc carry neutral UI and actions.
4. Every status has a word. Color is never the only signal.
5. Overdue is clear but calm: no flashing, no walls of red, no shaming words.
6. Glass is for large surfaces only — cards, menus, sheets and toasts. Never glass inside glass, rows, buttons or pills.
7. Mobile first at 320px. 200% text zoom must not clip or scroll sideways. Every target is at least 44 × 44px.
8. The app is a single fixed dark theme. There is no appearance switcher and no day palette.
9. Reduce-effects falls back to solid cards and removes blur without changing content.

## Color tokens

One dark theme only.

| Role | Token | Value | Use |
|---|---|---|---|
| Page | `--bg-base` / `--bg-deep` | `#000000` | App background |
| Solid surface | `--surface-base` / `--surface-elevated` | `#0a0a0a` / `#111111` | Wells and solid panels |
| Glass | `--surface-glass` | `rgba(12,12,12,.7)` | Cards, menus, sheets and toasts |
| Strong glass | `--glass-strong` | `rgba(17,17,17,.92)` | Menus and dialogs |
| Hairline | `--border-subtle` / `--border-strong` | `rgba(255,255,255,.1)` / `rgba(255,255,255,.2)` | Outlines and hover borders |
| Primary text | `--text-primary` | `#ffffff` | Headings, amounts and body copy |
| Secondary text | `--text-secondary` / `--text-muted` | `#a1a1aa` / `#71717a` | Labels and hints |
| Action | `--color-accent` / `--btn-primary-bg` | `#ffffff` | Primary buttons, focus and selected controls |
| Action ink | `--btn-primary-fg` / `--color-accent-ink` | `#000000` | Text on primary actions |
| Header | `--header-bg` | `var(--surface-glass)` | Sticky header and navigation |

### Status colors

Status text, fill, outline and solid tokens are reserved for these meanings:

| Status | Word | Text | Solid |
|---|---|---|---|
| Paid | Paid | `#6ee7b7` | `#10b981` |
| Pending | Due / Pending / Installment | `#fcd34d` | `#f59e0b` |
| Partial | Partial | `#a5b4fc` | `#6366f1` |
| Overdue / Rejected | Overdue / Rejected | `#fca5a5` | `#ef4444` |
| Neutral | Other non-payment labels | `#a1a1aa` | `#71717a` |
| Legacy restored | Break / Stopped | indigo / red | indigo / red |

`StatusPill` always renders a word. Payment statuses are announced as payment status; non-payment statuses are announced simply as status. Rows are solid and never status-tinted.

Pending and overdue totals use their status text color. Collected totals use a white-to-zinc gradient. Row amounts and IDs keep tabular figures; display amounts and stat values use Space Grotesk.

### Avatar tints

Avatars use four non-status zinc tints selected by a stable hash of the name: violet, sky, rose and slate. They never use green, amber, red or indigo status colors.

### Charts

Current period uses a diagonal white-to-zinc gradient (`--chart-current`). Past periods use `--chart-past`; empty tracks use `--chart-track`. Status segments use the status solid token.

## Typography

Two fonts are loaded through `next/font`:

| Job | Font | Size / line height | Weight |
|---|---|---|---|
| Display and big numbers | Space Grotesk | 52/56px, 40/44px on phone | 600, 700 |
| Everything else | Manrope | 15/24px body; 12/16px captions | 400, 500, 600 |

- `font-display` and `.display-number` map to Space Grotesk.
- Body copy and labels map to Manrope.
- `font-mono` uses JetBrains Mono when available and falls back to system monospace with tabular figures. `.numeric`, `.money` and `.display-number` keep tabular figures in Space Grotesk.
- Dense ledger micro-labels and the restored theme's uppercase status badges may be 10px; money words, stat labels and visible status words remain at least 12px.
- Every amount uses `formatINR` or `formatIndianNumber` from `src/lib/money.ts`, so large values keep Indian grouping (`₹12,34,567`) in every surface, including receipts and reminders.
- Each route has one H1 from the shared HUD; page sections use H2 and H3.
- Emphasis uses weight, not italics.

## Layout, spacing and shape

- Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
- Card gap: 20px. Card padding: 24–28px. Section gap: 20–28px.
- Content width: `min(100%, 1216px)`.
- Side padding: 16px ≤480px, 24px from 481px, 32px from 1101px.
- Cards, rows, sheets and menus use the current aligned radius tokens (`--radius-card`, `--radius-row`, `--radius-sheet`, `--radius-menu`).
- Buttons and pills use `--radius-pill`. Chips use `--radius-chip`. Checkboxes use `--radius-checkbox`.
- Borders are 1px hairlines; focus is the only 2px outline.
- Rows are 64px by default; compact density may be 48px.
- Keep one alignment axis: header → section title → card/row content → amount.

## Glass, glow and depth

There is no aurora artwork, theme switcher or fixed background image. The only page-level depth is the retained faint top-center white wash; page wrappers stay transparent over the black base, and the sticky header, desktop rail and bottom navigation use translucent `--header-bg` glass.

Depth levels:

| Level | Surface | Treatment |
|---|---|---|
| 0 | Page | `--bg-base` on black |
| 1 | Cards | solid `--surface-elevated`, 1px `--border-subtle` |
| 2 | Header / bottom nav | frosted `--header-bg` (`--surface-glass`) |
| 3 | Menus / popovers | `--glass-strong`, stronger blur, `--shadow-3` |
| 4 | Sheets / dialogs | solid `--surface-elevated`, `--shadow-3` |

This is the restored long-lived Liquid Glass contract: glass is reserved for sticky chrome and menus; ledger cards and dialogs are solid zinc-on-black. Legacy muted/tertiary zinc tokens are kept verbatim for restored captions. `prefers-reduced-motion` shortens all motion.

## Motion

- Sheets and fades use the existing motion tokens.
- Row stagger is subtle and never delays a money action.
- No money count-up.
- Never animate blur. Only movement and fading may animate.

## Notifications

Toasts are dismissible and type-specific: success 5s, info 6s, error 8s. Errors use `role="alert"` and `aria-live="assertive"`; confirmations and notes use `role="status"` and `aria-live="polite"`. Repeating the same message within 1.2s is suppressed, and at most three toasts are visible.

## Accessibility

- 44px minimum targets with 8px between neighbors.
- Visible 2px focus ring using `--color-accent-text`, offset 3px, restored even where a component suppresses outlines. Modal surfaces trap Tab and return focus to the opener on close.
- 4.5:1 text contrast for primary/secondary text and controls; 3:1 control outlines. Restored legacy tertiary zinc tokens are retained verbatim for low-emphasis captions.
- Screen reader labels on icon-only buttons and status pills.
- 320px and 200% text zoom are release blockers if they clip.
- Status always includes a word.

## Navigation contract

- Phone: five fixed destinations plus **More**; desktop: the same items in a 72px rail.
- More sheet is the only place for Events, Media, Shop, Insights, Settings and Custom Ops.
- Legacy/public routes stay live where unique write workflows still live, but use `PageShell`.
- Internal `/design-preview/*` showcases remain available but are marked with a visible banner and `robots: noindex, nofollow`; they are not product navigation.
- No role-based tab hiding and no duplicate dashboard shortcuts.
- The More sheet and compact account control are independent. There are no appearance controls.

## Empty and error states

Never “No items found.” Empty surfaces share one calm composition: a specific sentence, an optional action, and no status color. Generic errors use neutral glass and words/icons, not red. Red is reserved for overdue/rejected payments.

## Website intelligence

The Insights destination answers the whole funnel, not just traffic:

- Visits, unique visitors, page views and returning visitors.
- Portal logins: attempts, successes and failures.
- Lead submissions and failures.
- Sources, devices, pages and visitor journeys.
- Unified signal feed and Home Practice completion signals.

Every metric must be readable on a phone without horizontal scrolling. Tables may scroll inside their own panel only when data genuinely cannot wrap.
