# Team SKF - Current release status

**Updated:** 14 December 2026. **Application:** Team SKF. **Local folder:** `Team-SKF`.
**Repository:** `skfkarate/SKF_FeeTracker`. **Production branch:** `main`.

The current application is the light SUMI workspace shipped in the December 10-11 commits through `93fcc64`, with the December 12 source reconciliation at `b2bee8f`. The dark Liquid Glass sections below describe the historical November release and do not define the current appearance.

The December 12 production deployment compiled successfully but failed in `scripts/check-production-css.mjs`: the Vercel adapter had moved prerendered HTML into `.next/output/functions/*.prerender-fallback.html`, and the verifier still tried `.next/server/app/*.html`. The release fix validates the linked stylesheets in either output format and retains the responsive layout checks. Regression tests cover both standard and adapter builds and reject missing HTML, CSS and responsive rules.

Current design: [DESIGN.md](./DESIGN.md). Branch comparison and release validation: [release reconciliation](./docs/releases/2026-12-14-team-skf.md).

Existing uncommitted certificate work is preserved locally and is not included in this release because it depends on uncommitted SKF-Karate backend changes.

---

## Historical status - November 2026

# SKF FeeTrack — Master Status Document

**Last updated:** 28 Nov 2026  
**Repo:** `SKF-FeeTrack`  
**Current branch:** `main` (A–N UI/UX and design-system audit implementation; merged from `ui/circle-status-toasts` at `7b2f24d`, no PR or deploy)
**Purpose:** One place that records what you asked for, what we verified, what we planned, what is finished, and what remains.

---

## 0. Short version

- We verified a condensed restructuring plan against the real code in **FeeTrack** and **SKF-Karate**. No app behaviour was changed during the audit.
- The plan is: **same data, same money rules, 22 old screens → 10 destinations**, with one shared design system.
- The final design direction is the restored dark **Liquid Glass** theme used from 18 Feb 2026 through 18 Nov 2026. It uses a `#000000` base, frosted black glass, white/zinc text, subtle white hairlines, Space Grotesk numbers, Manrope body text and restrained emerald/amber/indigo/red status colors. There is no aurora artwork, theme switcher or day palette; the retained faint top-center wash is the only page-level depth. Sumi Ledger, Dojo Ledger HUD and Aurora Glass are retired.
- The restoration is **theme-only**: status calculation, totals, money rules, labels, routes, access, navigation alignment and workflows are unchanged.
- The earlier Aurora Glass theme-pass commits remain in git history, but their visuals are superseded by the restored Liquid Glass theme. They covered the shared shell, ten destinations, sheets, redirects, navigation cleanup, the simplified dashboard and the full website signal funnel; the current alignment from that work is preserved.
- The already-merged `feat/feetrack-fee-edit-2027` work added next-year fee selection, backend-verified payment states, and scoped monthly-fee edits. It introduced the `edit_monthly_fee` backend action and `manualFeeEdit` fee-row metadata, but no DB schema migration, receipt formula change, Black Belt cleanup, or proration work.
- The merged A–N batch implements the remaining UI/UX and design-system audit items on top of the Liquid Glass restoration: 44px period controls, wrapped HUD titles, visible status words, keyboard row actions, modal focus containment, typed toasts, shared INR formatting, shared empty states, global focus rings, one-H1 headings, 12px money words, and an internal/noindex marker on `/design-preview/*`. Validation passed after the final code edits (`npm run lint`, `npx tsc --noEmit`, `npm test` 50/50, production `next build`, `git diff --check`). Browser QA passed at 320/390/1440px: no horizontal overflow, no sub-44px controls, one H1 on checked routes, 12px visible status and money words, `Shift+F10` row actions with Escape focus restore, Ctrl+K search focus restore, and visible internal banner plus `noindex, nofollow` on design-preview routes. No PR or deploy has been created.
- Earlier theme-pass browser QA covered 320/375/414/768/1280px at 100% zoom plus 320/1280px at 67%/200% text zoom; all 208 cases reported zero horizontal overflow and no sub-44px controls. DS-01/DS-04 QA then passed at 320px, 390px and 1440px with visible status words, `Shift+F10` row actions, Escape focus restoration, working right-click/long-press and no three-dot buttons. The current full batch passed its final 320/390/1440px browser pass. Production-server console output had only the existing Permissions-Policy warning, CSP image blocks for external Supabase profile photos, and environment API 500s from data fetches; no application JavaScript exception appeared.

---

## 1. What you originally needed

### 1.1 The request

1. Verify a condensed FeeTrack restructuring plan against the actual code in both repos.
2. Check counts mechanically — especially "of 86 backend actions, how many have a screen today?"
3. Decide whether the plan is the **best possible** structure and layout approach.
4. Make the frontend **extremely good**, with creative pixel/arcade-style money typography — "too good to be true" — while still being a fast daily staff tool.
5. Implement the foundation, then continue step by step, committing work.

### 1.2 Constraints that were followed

- Read-only audit: no repo edits, installs, migrations, DB writes, production URLs, or git writes during the audit phase.
- Never print secrets; `.env*` and config values were masked.
- Cite file paths and line numbers.
- Distinguish **verified code reading** from **inference**.
- Use `UNKNOWN` plus exact human SQL when something could not be verified without the database.
- Outputs allowed during the audit: the report in `/home/krish/.opencode/plan/`, optional Desktop screenshots, and `/tmp` scratch.

---

## 2. What the audit found

### 2.1 Report location

Full report: `/home/krish/.opencode/plan/SKF-plan-verification.md`  
(Plan mode blocked writing to Desktop; copy with: `cp /home/krish/.opencode/plan/SKF-plan-verification.md /home/krish/Desktop/SKF-plan-verification.md`)

### 2.2 Audit score

| Section | Pass | Differs | Unknown |
|---|---:|---:|---:|
| Part 1 — claims checked | 6 | 9 | 0 |
| Part 2 — checks | 3 | 7 | 1 |
| Baselines | 4 | 0 | 0 |
| **Total** | **13** | **16** | **1** |

The "15 PASS" figure quoted earlier was the number of **claims in Part 1**, not passes. The correct total is **13 PASS / 16 DIFFERS / 1 UNKNOWN across 30 checks**.

### 2.3 Baselines (all passed)

| Repo | Command | Result |
|---|---|---|
| FeeTrack | `npx tsc --noEmit` | exit 0 |
| FeeTrack | `npm run lint` | exit 0 |
| SKF-Karate | `NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit` | exit 0 |
| SKF-Karate | `npx vitest run` | 30 files / 140 tests pass |

### 2.4 The 86-action mechanical check

Source of truth: `SKF-Karate/app/api/integrations/feetrack/route.ts` — 86 `case '<action>'` labels.

Method: map each action literal → every `@/lib/api` wrapper that sends it → every import in `src/app/**/page.tsx` and `src/components/**`. Server routes under `src/app/api/` were **not** counted as screens.

**Final settled count:**

| Bucket | Count |
|---|---:|
| Total backend actions | 86 |
| Actions with a client screen | 71 |
| Of those, Black Belt only | 2 |
| Survive after BB removal | 69 |
| Actions with no screen | 15 |

**The 2 BB-only actions:** `get_bb_candidates`, `update_bb_candidate`.

**The 15 with no screen:**

| Action | Why |
|---|---|
| `add_student` | Wrapper exists; backend deliberately throws (`route.ts:3144-3147`). |
| `allocate_exam_fee` | Dead wrapper, no caller. |
| `delete_extra_income` | Dead wrapper; `/finances` has add only. |
| `get_branch_counts` | Dead wrapper; literal only in `backend.ts` heavy-action list. |
| `get_exam_months` | Dead wrapper. |
| `get_financial_summary` | Dead wrapper; literal only in `backend.ts`; `/finances` uses command center. |
| `set_exam_month` | Dead wrapper. |
| `get_admission_application` | **Server-only, not dead** — backs `src/app/api/feetrack/admissions/[id]/profile-photo/route.ts`. |
| `finalize_event_results` | No client function anywhere. |
| `finalize_event_workflow` | No client function anywhere. |
| `generate_event_certificate_qrs` | No client function anywhere. |
| `prepare_event_certificate_qrs` | No client function anywhere. |
| `preview_whatsapp_reminder` | No client function anywhere. |
| `publish_event_workflow` | No client function anywhere. |
| `send_whatsapp_reminder` | No client function anywhere. |

**The 71 with a screen, grouped (shared actions listed once):**

- **Today (10):** `approve_payment_verification`, `get_admission_applications`*, `get_event_collections`*, `get_payment_verifications`, `get_push_config`, `get_shop_orders`*, `get_website_notifications`, `mark_website_notification_contacted`, `reject_payment_verification`, `save_push_subscription`
- **Fees (12):** `add_referral_credit`, `delete_referral_credit`, `get_referral_credits`, `get_student_credits`, `get_students`*, `mark_break`, `mark_discontinued`, `mark_non_recurring_paid`, `mark_paid`, `mark_paid_with_credit`, `resume_student`, `update_referral_credit`
- **People (4):** `get_admission_dashboard`, `reject_admission_application`, `update_admission_branch_settings`, `upsert_admission_promo_code`
- **Money (10):** `add_dev_expense`, `add_extra_income`, `add_removal`, `create_manual_student_fee`, `delete_dev_expense`, `delete_removal`, `get_custom_operations`, `get_dev_fund`, `get_finance_command_center`, `get_website_analytics`
- **Events (18):** `add_event_deposit`, `add_event_expense`, `assign_event_student`, `create_event`, `delete_event`, `generate_event_fees`, `get_event_certificates`, `get_event_gallery_photos`, `prepare_event_certificates`, `preview_event_fees`, `publish_event_certificates`, `publish_event_results`, `remove_event_student`, `save_event_results`, `search_event_athletes`, `sync_belt_exam_participants`, `update_event`, `upsert_event_fee_config`
- **Media (10):** `delete_gallery_photo`*, `delete_portal_video`, `delete_practice_folder`, `delete_practice_photo`, `get_gallery_photos`, `get_portal_videos`, `reorder_practice_content`, `upsert_gallery_photo`*, `upsert_portal_video`, `upsert_practice_folder`
- **Shop (3):** `get_shop_products`, `update_shop_order_status`, `upsert_shop_product`
- **Insights (1):** `get_home_practice_analytics`*
- **Settings (1):** `get_branch_timetables`
- **BB (2, removed):** `get_bb_candidates`, `update_bb_candidate`

`*` = also used by another destination.

### 2.5 Important discoveries

1. **`get_admission_application` must not be deleted** as "dead" — it powers the admissions photo download route. Put it in People.
2. **`sync_belt_exam_participants` must stay** — it is belt-exam related, but it is an Events screen action and Events belt-exam logic is protected.
3. **`get_portal_videos` the backend action has a screen** via `getPracticeLibraryAdmin`; only the `getPortalVideos` client wrapper is dead. Keep the action, drop the wrapper.
4. Seven backend actions have **no FeeTrack client caller at all**: `finalize_event_results`, `finalize_event_workflow`, `generate_event_certificate_qrs`, `prepare_event_certificate_qrs`, `preview_whatsapp_reminder`, `publish_event_workflow`, `send_whatsapp_reminder`.
5. BB override changed **stored money**, not just display: `fee-records.ts:229-243`, migration `038_black_belt_installment_fee_rows.sql`, migration `039_black_belt_partial_balance_rows.sql`.
6. Three finance formulas disagree: `/finances` uses `get_finance_command_center`; `/development` and `/analytics` use `get_dev_fund`; `/custom` uses `get_custom_operations`.
7. No `branch_training_schedules`, `branch_class_exceptions`, or attendance data exist. `batch` is free text. Branches are `M P Sports Club` and `Herohalli`.
8. `feetrack/data` proxy forwards any action with **no allowlist**; backend role enforcement is event-write-only.
9. PWA manifest has no `shortcuts`; service worker has no `fetch`/cache handler.
10. FeeTrack PDF recomputes receipt amounts at `src/lib/receipts/monthly.ts:140-142`, while the backend already stores the charged amount snapshot (`src/server/services/fee-receipts.service.ts:214-236`).
11. `src/app/verifications/page.tsx` already redirects to `/pending-fees`.
12. Notification bell has 9 sources, badge, 2-minute poll, localStorage keys.
13. `src/lib/navigation.ts` has duplicated tile groups and `/analytics`, `/blackbelt` links.

### 2.6 Owner decisions still open

These are DB- or owner-dependent and remain `UNKNOWN` until answered. These are the **exact five owner questions** from the audit report:

1. For the five BB candidates, should unsettled Jun–Oct 2026 ₹2000 rows be **cancelled**, **restored** to their pre-override monthly fee, or **left as-is** with the program archived?
2. Should `039` balance rows (`fee_type='other'`) be **cancelled** or **kept** as collectible dues after the program ends?
3. Which finance number is authoritative for "money in the bank": `/finances` command center, `/development` dev fund, or `/custom` actual balance?
4. Is attendance ever going to be recorded, or should proration use only the billing start date and a manually maintained branch schedule?
5. Should student creation remain **admissions-only** (recommended, since `add_student` is deliberately blocked), or is a staff-side create flow required in this release?

Additionally needed for scheduling: **training weekdays for MPSC and Herohalli**, and whether batches differ.

BB SQL must be run read-only by the owner; no DB changes were made. The exact SQL is in Appendix A.6 below.

---

## 3. The restructuring plan

### 3.1 Destination map

22 pages → 10 destinations:

```
Bottom bar (phone):  Today · Fees · People · Money · More
More opens:          Events · Media · Shop · Insights · Settings
Desktop:             left rail instead of bottom bar
```

- **Today** = what needs action now
- **Fees** = students, dues, reminders, credits
- **People** = admissions, photos, directory
- **Money** = balances, activity, fund
- **More** = everything else

### 3.2 KEEP — do not touch

- All paid rows, receipts, proofs, audit logs
- All belt/grading assets: `/grading`, `/honours`, belt constants, shop belt locks, certificates, athlete ranks, event belt-exam exclusion
- 69 surviving backend actions with screens; 15 no-screen actions stay untouched too — just no screens built
- All 16 API handlers
- Access rules and read-only banners
- Bell's 9 data sources, 2-minute refresh, localStorage keys — move into Today unchanged
- Per-device reminder template
- Import parity check, "Try new layout" toggle, toasts, loading skeletons

### 3.3 REMOVE

- Old pages/URLs, but only after **one release of redirects**
- Black Belt 2026 in both apps — only after DB check; tables renamed `bb_*` → `archived_bb_*`, dropped 30+ days later
- Drawer as main navigation
- Per-page Navbar and duplicate dashboard tiles
- Centered modals → bottom sheets (now done)
- 5-second retry and bell popover
- 8 dead client functions in `api.ts` — done; backend actions stay

### 3.4 ADD

- `DESIGN.md` (done)
- 4 new backend actions: branch schedule get/save, proration preview, practice insights
- 2 new tables: branch training schedules + class exceptions
- Shared UI kit: page shell, header, stat strip, tabs, feed, sheets, amount input, empty/loading states
- Bottom nav and one tile list instead of seven
- Redirects in `next.config.ts`

### 3.5 CHANGE

| Old | New |
|---|---|
| Per-page Navbar and auth | One page shell handles it |
| Centered pop-up modals | Bottom sheets |
| Drawer menu as main navigation | Tabs + More |
| Bell popover | Bell badge plus Today queue |
| FeeTrack recalculates receipt amounts | Stored charged amount wins |
| Three finance formulas | One named balance (owner still confirms it) |
| Random spacing/fonts/radii | One design scale |
| "No items found" empty states | Hand-written empty states |

### 3.6 Backend workstreams (not started)

- **Proration:** two new schedule tables, pure integer half-up IST date-only function, `fee_records.metadata.proration`, `fee_audit_logs`, 409 `PRORATION_CHANGED`, amount remains the charged figure, no schedule = current behaviour.
- **Admission approval** becomes the one place that creates the joining fee row. No manual add-student form; `add_student` rejects creation.
- **Receipts:** stored charged amount wins; FeeTrack stops recomputing.
- **Money:** no new formula; wait for owner to name the true bank balance.
- **BB removal order:** FeeTrack first → SKF-Karate code → DB rename → drop 30+ days later. Protected rank/certificate/grading/honours/event-guard assets stay.
- **Access:** stays as today; no role-based tab hiding; security fix not included unless requested.
- **Rollout:** Fees behind a toggle; everything else direct.

### 3.7 Original build order

Navigation → shared kit → BB cleanup → proration → Fees → Today → People → Money → Events/Media/Shop/Settings → Insights → final cleanup.

**Actual order so far:** shared kit first, `/custom` adoption, all ten destinations, then the Aurora Glass theme pass and browser-QA alignment fixes. Hamburger/full-drawer navigation was removed in favour of bottom tabs, a desktop rail, the More sheet, and a compact top-right account control.

---

## 4. Design decision — how we got here

### 4.1 Initial design review

The structure plan scored **5/10** as a design plan: strong IA (8/10), but weak visual hierarchy, states, accessibility, and system specificity. The conclusion: keep the structure, add one named visual direction.

### 4.2 Directions considered

| Direction | Verdict |
|---|---|
| Generic SaaS dashboard | Rejected — looks like every admin tool. |
| Gamified, playful, heavy color | Rejected — wrong for thousands of money rows. |
| Marketing-style hero pages | Rejected — beautiful first, slow forever. |
| Ledger Flow | Good base, but not creative enough for your ask. |
| Dojo Ledger HUD | Retired — game chrome and pixel type rejected. |
| Sumi Ledger | Superseded — quiet ink ledger with one vermillion seal. |
| Aurora Glass v1.0 | Superseded — night/day tokens, fixed aurora glow, Inter body text and blue Partial. |
| **Restored Liquid Glass** | **Chosen and authoritative.** Black base, frosted black glass, white/zinc text, Space Grotesk + Manrope, indigo Partial, hashed zinc avatar tints and no appearance switcher. |

### 4.3 Retired themes (historical record)

> Historical only. The current contract is `DESIGN.md` → Restored Liquid Glass. Dojo Ledger HUD, Sumi Ledger and Aurora Glass remain here only as decision history; their tokens are no longer active.

**Vibe:** black dojo console. Hairline panels. Tabular money. Progress rings. Streak chips. Belt rank chips. Receipts feel like a stamp.

**Five rules:**

1. Density over cards. Rows with a left status spine, not boxes. Cards only for real objects.
2. Numbers are the hero. Money right-aligned, biggest text on screen.
3. Three state colors only: amber = needs action, teal = settled, red = overdue.
4. One accent: SKF red `#ff3333`, used only for primary action, brand mark, active tab.
5. Sheets, not dialogs. Game chrome never hides or delays a money action.

### 4.4 Locked tokens (current — Restored Liquid Glass)

One fixed dark theme; there is no day palette or appearance switcher.

| Token | Value | Use |
|---|---|---|
| `--bg-base` / `--bg-deep` | `#000000` | Page background |
| `--surface-base` / `--surface-elevated` | `#0a0a0a` / `#111111` | Wells and solid panels |
| `--surface-glass` / `--glass-strong` | `rgba(12,12,12,.7)` / `rgba(17,17,17,.92)` | Cards and elevated surfaces |
| `--text-primary` / `--text-secondary` / `--text-muted` | `#ffffff` / `#a1a1aa` / `#71717a` | Headings, labels and hints |
| `--color-accent` / `--btn-primary-bg` / `--btn-primary-fg` | `#ffffff` / `#ffffff` / `#000000` | Actions, focus and selected controls |
| `--header-bg` | `var(--surface-glass)` | Sticky header and navigation |
| Payment status solids | paid `#10b981`, pending `#f59e0b`, partial `#6366f1`, overdue `#ef4444` | Payment status only |
| Focus | 2px `--color-accent-text`, offset 3px | Keyboard focus ring |
| Spacing | 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 | Layout scale |
| Radius | current `--radius-*` tokens from `globals.css` | Aligned surfaces and controls |
| Motion | existing `--motion-*` tokens; no money count-up and no blur animation | Transitions |
| Touch | fixed-px 44px minimum, stable at 67%/200% text zoom | Controls |
| Contrast | 4.5:1 text, 3:1 controls, screen reader labels, 200% zoom without horizontal overflow | Accessibility |

### 4.5 Typography decision (current — Restored Liquid Glass)

| Job | Font | Size / line height | Weight | Class / use |
|---|---|---|---|---|
| Display and big numbers | Space Grotesk | 52/56px, 40/44px on phone | 600, 700 | `.font-display`, `.display-number` |
| Stat values | Space Grotesk | 36/40px | 700 | `StatTile` |
| Page titles | Space Grotesk | 28/34px | 700 | `HudBar` (24/30px on phone) |
| Body and labels | Manrope | 15/24px, 14/20px, 13/20px, 12/16px | 400, 500, 600 | body, `.eyebrow`, list sub-lines, pills |
| Money in lists, dates and IDs | JetBrains Mono / system monospace with tabular figures | inherited | 600 | `.numeric`, `.font-mono`, `.tnum` |

- Two fonts are loaded: Space Grotesk for display and Manrope for body. JetBrains Mono is an optional monospace enhancement with a system fallback.
- Dense ledger micro-labels may be 10px; money and status words remain at least 12px. Emphasis uses weight, not italics.
- Collected totals use a white-to-zinc gradient; pending and overdue totals use their status text color.

### 4.6 Screen feel

| Screen | Feel |
|---|---|
| Today | Calm run list: proofs, admissions, orders, callbacks; one status pill per row, no status tint |
| Fees | Solid ledger rows: name, tabular amount, status pill under the amount on phones |
| People | Directory cards only where people are real objects; hashed non-status avatar tints |
| Money | Large Space Grotesk amount, small balance change underneath, one named reserve rule |
| More | Quiet, dense settings lists, not marketing cards; account control has no appearance settings |

### 4.7 Do not build

Card grid as main layout, carousels, fancy shadows/3D, XP/leaderboards/fake scores, pixel font for long text, multi-step game animation, sounds that cannot be turned off.

### 4.8 Supplied plan scope

`DESIGN.md` is the current visual contract. It restores the long-lived dark Liquid Glass theme while preserving the current FeeTrack information architecture, workflows and alignment. Earlier Aurora Glass plan sections are historical only; their status decision function and totals/ring invariant were never implemented because they belong to logic that must not change in a theme pass.

---

## 5. What is finished

### 5.1 Commits on `main`

| Commit | Message | What it did |
|---|---|---|
| `161a179` | `feat(feetrack): add Dojo Ledger HUD design foundation` | `DESIGN.md`, tokens, type utilities, font loading, `cx`, 8 UI primitives, preview route |
| `b44e0f4` | `refactor(feetrack): use shared Sheet for custom operations` | `/custom` due + money-out forms use shared `Sheet` |
| `5457315` | `refactor(feetrack): move confirm dialogs to the shared Sheet` | `ConfirmModal` converted to bottom sheet |
| `20d2a79` | `refactor(feetrack): use SegmentedTabs for custom activity filter` | Inline filter buttons replaced with shared `SegmentedTabs`; local `Sheet` type renamed `CustomSheet` |
| `71e8d4f` | `feat(feetrack): add StatTile and use it for custom stats` | New `StatTile`; four `/custom` summary cards adopt it |
| `e35b12a` | `refactor(feetrack): use LedgerRow for custom activity rows` | `rejected`/`verifying` states added; `/custom` rows use `LedgerRow`; 44px delete targets |
| `1f342bf` | `refactor(feetrack): adopt HudBar on custom operations` | Per-page Navbar replaced with `HudBar`; back link, search, bell, menu, year, and refresh moved into the HUD |
| `080f8d8` | `feat(feetrack): add PageShell and BottomNav` | Shared `PageShell`, responsive `BottomNav` with More sheet, adopted on `/custom` and preview |
| `9bf5e05` | `feat(feetrack): add hero screen design mockups` | Today, Fees, and Money mockups at 375 and 1280 using the shared HUD primitives |
| `b6f5136` | `refactor(feetrack): adopt PageShell on dashboard` | Today destination gets the shared HUD, navigation, search, bell, and account menu |
| `c1fa9fd` | `refactor(feetrack): adopt PageShell on pending fees` | Fees destination gets the shared HUD, branch/month context, search, bell, and account menu |
| `7899349` | `refactor(feetrack): adopt PageShell on admissions` | People destination gets the shared HUD, segmented tabs, stat tiles, and navigation |
| `948bf19` | `refactor(feetrack): adopt PageShell on finance command center` | Money destination gets the shared HUD, month/branch context, refresh, and navigation |
| `355233e` | `refactor(feetrack): rebuild today with HUD ledger rows` | Today run list uses `MeterRing`, `StatTile`, `LedgerRow`, and `StatusPill`; preserves retry and destinations |
| `0038ffd` | `refactor(feetrack): rebuild fees ledger with HUD primitives` | Fees gets stat tiles, Month/Overdue/No phone scopes, ledger rows, and a shared reminder Sheet |
| `9b3d46c` | `refactor(feetrack): rebuild admissions approvals as HUD ledger` | People review queue uses ledger rows; full review form moves into a shared Sheet |
| `ac5d5ff` | `refactor(feetrack): rebuild money view as HUD ledger` | Money splits into Overview/Ledger/Fund sections with stat tiles, collection meter, and ledger rows |
| `8f638e2` | `refactor(feetrack): roll shared shell to secondary destinations` | Events, Media, Shop, Insights, and Settings adopt `PageShell` and `BottomNav` |
| `88e6659` | `refactor(feetrack): rebuild events list as HUD ledger` | Events metrics, filters, and event selector use HUD primitives |
| `fae4648` | `refactor(feetrack): rebuild media library as HUD ledger` | Gallery stats, filters, and photo list use HUD primitives |
| `1c4e940` | `refactor(feetrack): rebuild shop as HUD ledger` | Shop product and order lists become ledger rows with stat tiles and tabs |
| `fd4aa2a` | `refactor(feetrack): rebuild settings as HUD timetable console` | Timetable branch picker and summary use ledger rows and stat tiles; upload moves to `Sheet` |
| `cd10219` | `refactor(feetrack): rebuild insights as HUD analytics ledger` | Analytics cards, toggles, and tables become stat tiles, tabs, and ledger rows |
| `5a41116` | `refactor(feetrack): move gallery upload into shared sheet` | Media upload/edit moves into the HUD `Sheet` with a single footer action |
| `104c49c` | `refactor(feetrack): move product editor into shared sheet` | Shop create/edit moves into the HUD `Sheet` with reset/cancel/save actions |
| `37ba51c` | `refactor(feetrack): move event editor into shared sheet` | Event create/edit moves into the HUD `Sheet`; tournament fields retained |
| `4ab1c20` | `feat(feetrack): add transitional redirects for retired routes` | Temporary 307s map `/verifications`, `/profile-photos`, and `/analytics` to their rebuilt destinations |
| `1343836` | `refactor(feetrack): unify navigation in one destination list` | Bottom tabs, More sheet, account drawer, and dashboard shortcuts derive from one `DESTINATION_TILES` config |
| `f5d88a7` | `refactor(feetrack): remove unused api wrappers` | Eight unreferenced client wrappers and their private types removed; backend actions untouched |
| `b97ec46` | `design: establish Aurora Glass foundation and remove hamburger navigation` | New visual contract, tokens, fonts, account control, and bottom/rail navigation |
| `06186be` | `design: wire account control across all routes` | Compact top-right account control replaces the drawer account surface |
| `c810d18` | `design: sweep legacy palette into Aurora Glass tokens` | Mechanical palette sweep across legacy Tailwind utilities |
| `2cac656` | `design: remove residual legacy palette utilities` | Final stale Sumi/legacy token references removed |
| `575c7ae` | `design: align shared surfaces and fix 320px overflow` | Shared shell, HUD, sheets, rows, pills and controls aligned to one axis |
| `2f5b8d3` | `design: align student list with shared shell` | Student list shell and controls follow the same alignment system |
| `ac501a2` | `design: restrict status colors to payment states` | Green/amber/red limited to genuine payment status; neutral/teal elsewhere |
| `56e39aa` | `design: align legacy routes with shared shell` | Legacy/public routes moved to `PageShell` with actions, bell and account preserved |
| `2bb0e36` | `design: fix compact controls and 200% zoom overflow` | Fixed-px tap targets, compact HUD controls, wrapping filters and zoom-safe headings; full browser crawl clean |

**Pushed directly to `origin/main`; no PR and no deploy.** The 38 commit messages above record the code changes. Documentation commits for this status file are separate.

### 5.2 Files created

- `DESIGN.md`
- `src/lib/cx.ts`
- `src/components/ui/AmountInput.tsx`
- `src/components/ui/BottomNav.tsx`
- `src/components/ui/HudBar.tsx`
- `src/components/ui/LedgerRow.tsx`
- `src/components/ui/MeterRing.tsx` (also exports `MeterBar`)
- `src/components/ui/PageShell.tsx`
- `src/components/ui/SegmentedTabs.tsx`
- `src/components/ui/Sheet.tsx`
- `src/components/ui/StatTile.tsx`
- `src/components/ui/StatusPill.tsx`
- `src/components/ui/index.ts`
- `src/app/design-preview/page.tsx` (temporary preview, not linked from product navigation)
- `src/app/design-preview/today/page.tsx` (Today mockup)
- `src/app/design-preview/fees/page.tsx` (Fees mockup)
- `src/app/design-preview/money/page.tsx` (Money mockup)
- `AGENTS.md`, `CLAUDE.md` (Next.js-generated agent rules; committed to keep tree clean)

### 5.3 Files modified

- `src/app/globals.css` — restored Liquid Glass tokens, translucent header/navigation, frosted black surfaces, solid wells, hairlines, focus rings, safe-area helpers and fixed-px tap targets
- `src/app/layout.tsx` — loads Space Grotesk and Manrope; black theme color; no theme bootstrap
- `src/components/common/AccountMenu.tsx` — compact top-right account/logout control
- `src/components/common/NavMenu.tsx` — removed with the hamburger/full drawer
- `src/components/common/ConfirmModal.tsx` — now wraps shared `Sheet`
- `src/components/ui/HudBar.tsx` — optional `backHref`
- `src/app/custom/CustomPageClient.tsx` — uses `PageShell`, `Sheet`, `SegmentedTabs`, `StatTile`, `LedgerRow`, `StatusPill`
- `src/app/dashboard/page.tsx` — now uses `PageShell` and shared HUD controls
- `src/app/pending-fees/page.tsx` — now uses `PageShell` and shared HUD controls
- `src/app/admissions/page.tsx` — now uses `PageShell`, `SegmentedTabs`, and `StatTile`
- `src/app/finances/page.tsx` — now uses `PageShell` and shared HUD controls
- `src/app/design-preview/page.tsx` — now exercises `PageShell` and `BottomNav`

### 5.4 Verification

Passed after every commit:

```
npx tsc --noEmit
npm run lint
NODE_OPTIONS=--max-old-space-size=4096 npx next build
```

Visual QA used the production server `PORT=3200 npm run start` at `http://127.0.0.1:3200` after each build. The dev server on `3100` was unreliable for browser QA because of HMR hydration skeletons and WebSocket console noise.

Historical Aurora browser crawl: 26 routes × 8 viewport/zoom cases = 208 checks. Its tokens are superseded; the restored Liquid Glass pass was checked on the login page and the `/design-preview/*` surfaces at desktop and 375px mobile. Authenticated route QA at that point still needed a signed-in browser session. The current A–N batch used a signed-in production-server session on port 3210 at 320/390/1440px across `/`, `/dashboard`, `/finances`, `/students/Herohalli`, `/design-preview` and `/design-preview/money`; no layout or focus regression appeared.

The earlier static screenshots (`/tmp/skf-shell-*.png`, `/tmp/skf-*-{375,1280}.png`) remain as historical Sumi-era evidence and are not the current visual contract.

### 5.5 Current git state

```
branch: main
status: A–N audit implementation; validation passed, merged
commit: 7b2f24d Update status for pushed audit commit (implementation commit: 8ff9bd9)
remote: origin/main updated to 7b2f24d by fast-forward from ui/circle-status-toasts
pr: none created
deploy: none
```

---

## 6. Done and NOT done

**Done in this theme pass:**

- All ten destinations keep the shared `PageShell`, compact HUD and `Sheet` dialogs, now with restored Liquid Glass tokens.
- Hamburger/full-drawer navigation is gone; phone uses the bottom bar, desktop the slim rail, and all destinations remain reachable through More.
- Legacy/public routes still live where unique write workflows remain, but they now use `PageShell` with their actions, bell and account control preserved.
- Transitional 307 redirects exist for `/verifications`, `/profile-photos`, and `/analytics`.
- Navigation tiles share one `DESTINATION_TILES` config in `src/lib/navigation.ts`; dashboard shortcut copies were removed.
- Eight unreferenced client wrappers in `src/lib/api.ts` are removed; their backend actions remain available.
- DS-14 duplicate check is closed: the duplicate local `EmptyState` is removed, `/design-preview/*` pages are intentional shared-component showcases and stay, and the remaining similar `api.ts` wrappers use distinct backend actions, payloads or cache keys (for example monthly paid, non-recurring paid, event paid and verification approval), so none were removed.
- Every displayed amount uses `formatINR` or `formatIndianNumber` from `src/lib/money.ts`, including receipts, toasts and reminders; duplicate page-level H1s were demoted to H2 so each checked route has one H1.
- `/design-preview/*` remains live and unlinked from product navigation, but a nested server layout marks it internal with a visible banner and `robots: { index: false, follow: false }`; no gating or removal was applied.
- 320px and 200% text-zoom browser QA is clean across all checked routes.

**Still NOT done (out of scope or awaiting owner decisions):**

- No BB cleanup in either app.
- No proration work, no new tables, no schedule actions.
- No receipt recomputation removal; stored charged amount remains the rule.
- No finance definition choice applied; money waits for owner-confirmed bank balance.
- No role-based tab hiding or access changes.
- No gating or removal of `/design-preview/*`; they are marked internal only pending any owner decision.
- No backend, API, DB or money-rule changes were made during the earlier theme pass. The already-merged fee-edit work added the `edit_monthly_fee` backend action and manual-edit metadata only; it does not change DB schema, receipt formulas, roles or access.
- No PR or deploy was created for this batch; it was pushed directly to `origin/main` at `7b2f24d`.
- No DB reads or writes by this agent.

---

## 7. Next steps (ordered)

1. Decide which remaining legacy routes are absorbed into the ten destinations and extend redirects before removing their pages.
2. After one release of redirects, remove `/verifications`, `/profile-photos`, and `/analytics`.
3. Only after owner answers: real bank balance, receipts fix, BB cleanup order, proration, finance definition, and remaining route absorption.
4. Recheck audit parity after route retirement.
5. No PR or deploy is pending; the audit work is on `origin/main` and validation passed.

---

## 8. Gotchas / do not break

- Do **not** delete `get_admission_application` — admissions photo download depends on it.
- Do **not** remove `sync_belt_exam_participants` — it is an Events action, not BB.
- Keep the backend `get_portal_videos` action; only its client wrapper is dead.
- Money rows must show the **stored charged amount**, never a recomputed figure.
- No novelty in navigation — novelty lives in number treatment, rows, and motion.
- Game chrome must never slow a daily money task.
- `prefers-reduced-motion` must disable all authored motion.
- Branch names are `MPSC` and `Herohalli`; batch is free text, no attendance data.
- The `feetrack/data` proxy has no allowlist; do not assume action-level security.

---

## 9. How to resume

Read this file first, then `DESIGN.md` for the visual contract.  
Current working directory: `/home/krish/SKF Karate/website/SKF-FeeTrack`.  
Use `git log --oneline -20` to confirm the shell, legacy-route alignment and theme commits are present before continuing.

---
---

# Appendix A — Full audit detail

This appendix exists so this document stands alone. It records the **original pre-implementation audit**; paths, counts and findings in it are historical and some files/tokens have since changed. The original machine-readable report is still at `/home/krish/.opencode/plan/SKF-plan-verification.md`.

## A.1 Part 1 — all 15 plan claims checked

| # | Claim | Status | Evidence |
|---|---|---|---|
| 1 | Exactly 22 page routes | **PASS** | `find src/app -name page.tsx` returns 22; `src/app/page.tsx` is login. |
| 2 | Exactly 16 API route handlers | **PASS** | `find src/app/api -name route.ts` returns 16; only `feetrack/data` is generic. |
| 3 | Analysis file line counts accurate | **PASS** | 9 files spot-checked exactly: `api.ts` 3028, `events/page.tsx` 2537, `NotificationBell.tsx` 1895, `StudentList.tsx` 1608, `CustomPageClient.tsx` 1226, integration `route.ts` 3369, `fee-operations.service.ts` 4751. |
| 4 | Shell files are small | **PASS** | `layout.tsx` 57, `error.tsx` 32, `global-error.tsx` 36, `not-found.tsx` 18. |
| 5 | Every page renders own Navbar + auth | **PASS** | 20 files render `<Navbar>` and 20 call `useFeeTrackAuth`; exceptions `/` and `/custom/page.tsx`. |
| 6 | All modals centered `fixed inset-0` | **DIFFERS (historical)** | At audit time three shared components already portalled: `CustomPageClient.tsx:876`, `NavMenu.tsx:311` (file since removed), `ConfirmModal.tsx:55`. |
| 7 | Bell polls every 5s | **DIFFERS** | Bell refresh is 2 min (`NotificationBell.tsx:48`, `:874-877`); 5s is dashboard error retry (`dashboard/page.tsx:69`, `:132`). |
| 8 | `/custom?tab=dues` opens dues tab | **DIFFERS** | Dashboard links there (`dashboard/page.tsx:62`) but no `useSearchParams` in `CustomPageClient`; link is a no-op. |
| 9 | `/verifications` is live to retire | **DIFFERS** | Already a redirect at `verifications/page.tsx:1-5` → `/pending-fees`. |
| 10 | `?v=` segments exist today | **DIFFERS** | No `?v=` anywhere; only `students/[branch]` reads `?month`/`?year`. |
| 11 | `add_student` needs only a UI sheet | **DIFFERS** | Backend throws at `route.ts:3144-3147`; wrapper has zero callers. |
| 12 | BB override is display-only | **DIFFERS** | Writes stored money: `fee-records.ts:229-243`, migrations `038`, `039`. |
| 13 | Three finance screens should agree | **DIFFERS** | `/finances` command center; `/development` + `/analytics` dev fund; `/custom` custom operations. |
| 14 | Proration can key off existing branch/batch data | **DIFFERS** | No schedule/exception/attendance tables; `batch` is free text; branches only `M P Sports Club` / `Herohalli`. |
| 15 | PWA work is "bump cache + shortcuts" | **DIFFERS** | `public/manifest.json` has no `shortcuts`; `public/feetrack-sw.js` has no `fetch`/cache handler. |

## A.2 Part 2 — all 11 feasibility checks

1. **Ten destinations absorb 22 routes — PASS.** One trap: navigation is duplicated at `navigation.ts:163` (`OPERATION_GROUPS`) and `:194` (`DRAWER_GROUPS`), plus hardcoded dashboard tiles — three edits per destination change.
2. **Bottom tabs are greenfield — PASS.** No existing tab bar; requires moving 20 Navbar/auth call sites into one shell.
3. **Bell popover becomes badge-only — DIFFERS.** Badge already exists (`:1180-1231`); panel is 1,895 lines with nine sources at `:619-628`: payment proofs, admissions, shop orders, website leads, birthdays, poster reminders, event reminders, event updates, queue alerts. No push/queue backend beyond `push_subscriptions`.
4. **Remove per-page Navbars — DIFFERS (scope).** 20 files; real edit count is 18 pages plus 2 subcomponents. Removing before a shared layout exists drops the login guard.
5. **Old URLs redirect for one release — DIFFERS.** `next.config.*` has no `redirects()`. `/analytics` and `/blackbelt` still linked at `navigation.ts:79`, `:102`.
6. **Proration calendar has a data source — DIFFERS.** No schedule/exception/attendance. `student_billing_profiles.billing_start_date` exists (`admission.validator.ts:116`). `class_branches.class_days` is website copy, not enrolment.
7. **Proration write path is safe — PASS.** `fee_records.metadata JSONB NOT NULL DEFAULT '{}'` and `UNIQUE (skf_id, fee_type, month, year, source_key)` at `database/schema.sql:608-635`; `logAudit` at `fee-operations.service.ts:613`. Keep `amount` as charged figure.
8. **Receipts stay correct — DIFFERS.** Karate snapshots `row.amount` (`fee-receipts.service.ts:214-236`); FeeTrack recomputes `baseFee = originalFee || fee` and `amountReceived = baseFee - creditApplied` (`src/lib/receipts/monthly.ts:140-142`).
9. **BB removal safe — UNKNOWN (DB state), code verified.** Tables in `018`, six candidate IDs in `034`, ₹2000 in `038` for five candidates Jun–Oct 2026 (Roshan excluded), balance rows in `039`. Protected assets verified. Only SQL can reveal unpaid rows / labels / outstanding balances.
10. **Proxy can enforce roles — DIFFERS.** `src/app/api/feetrack/data/route.ts:11-27` forwards anything. Roles exist (`fee-operations.service.ts:46`), checks limited to event writes at `route.ts:390, 2837, 2972, 2978`.
11. **Design alignment is a token pass — DIFFERS (historical, superseded).** The audit found partial color tokens only, no radius/spacing/control tokens, drifting rhythm and a 28px `NavMenu` control. The Aurora Glass pass introduced full tokens, a shared shell, fixed 44px controls, and clean 320px/200% browser QA.

## A.3 Part 3 — inventories

**A. Routes (22):** `/` (login), `/dashboard`, `/pending-fees`, `/students/[branch]`, `/students/[branch]/[...id]`, `/finances`, `/development`, `/analytics`, `/custom`, `/events`, `/admissions`, `/messages`, `/notification-timeline`, `/shop`, `/gallery`, `/timetable`, `/portal-videos`, `/referrals`, `/profile-photos`, `/website-analytics`, `/blackbelt`, `/verifications` (redirect).

**B. API surface:** 16 route handlers; 86 backend actions; 87 exported client functions, 9 with zero callers: `invalidateCache`, `allocateExamFee`, `addStudent`, `getBranchCounts`, `getPortalVideos`, `getFinancialSummary`, `deleteExtraIncome`, `getExamMonths`, `setExamMonth`. 7 backend actions never named in FeeTrack (listed in §2.5).

**C. Dead/duplicated code:** `getFinancialSummary` unimported; `getDashboardStats` makes no API call, aggregates `getStudents` client-side (`api.ts:713-735`); `addStudent` dead wrapper; `getPortalLedger`/`getAdminLedger` exist but no `skfId` filter or `get_student_ledger` action; `navigation.ts` duplicates seven groups twice (`:163`, `:194`).

**D. Design measurements:** most containers `max-w-6xl`, `website-analytics` `max-w-7xl` (`:586`); inconsistent titles; page dialogs `fixed inset-0` + `glass-modal`; 5 currency helpers, 3 date helpers, no shared formatter; colors only, no radius/spacing/motion tokens, 272 radius utility occurrences.

**E. BB surface:** DELETE FeeTrack `src/app/blackbelt/page.tsx`, `temporary-black-belt-override.ts`, nav tile `:102`, Karate `app/portal/blackbelt/*` (4 files), `blackbelt-live.ts`, docs/scripts/tests. EDIT `StudentList.tsx:48,185-187,323-324,608,671,968,1193`, `events/page.tsx` BB mentions, `fee-records.ts:229-243`, `fee-operations.service.ts`, `fee-ledger.service.ts:441-453`, `event-fees.service.ts:537-598`. KEEP history in schema `018`/`034`/`038`/`039`; rename tables later.

**F. Protected assets:** `/grading`, `/honours`, belt constants, `requires_belt` gating (`app/shop/[productId]/page.tsx:75-79`, `:150`, `:284-286`), `black_belt_exam` certificate type, `currentBelt` reads, Events BB exclusion.

## A.4 Part 5 — ten plan-changing findings

1. Student creation is a backend gap, not a sheet — `add_student` hard-rejected.
2. `/verifications` is already retired — only stale links/tests need cleanup.
3. `/custom?tab=dues` is a no-op — fix link or implement tab params.
4. BB removal touches money — stored ₹2000 rows and `039` balance rows; decide restore vs cancel per row.
5. Finance screens cannot reconcile today — three formulas, three balances; name canonical number before redesign.
6. Proration has no calendar — two new tables plus admin UI are prerequisites.
7. `?v=` is greenfield — no segment support, no redirect layer.
8. Proxy is the only enforcement point — allowlist required before exposing new mutations.
9. Bell is already badged — panel is 1,895 lines / nine sources; relocating is a feature move.
10. Two receipt renderers — FeeTrack recomputes, Karate snapshots; choose one.

## A.5 The 12 required plan amendments

1. Add backend work for student creation (action + billing profile + initial fee rows + audit), or delete "add student in Fees" from scope.
2. Remove `/verifications` from retirement list; add "delete stale `/verifications` references" only.
3. Implement or remove `?tab=` handling before keeping the dashboard link; otherwise change the CTA.
4. Add BB data remediation before code deletion: classify each `fee_records` row (paid installment, unpaid installment, restored partial, balance row), then restore/cancel/keep. Rename `bb_*` only after this.
5. Pick one canonical finance definition (recommend `get_finance_command_center` bank position); make `/development`, `/analytics`, `/custom` reuse it or label scope. No formula edits without owner sign-off.
6. Add `branch_training_schedules` + `branch_class_exceptions` + admin UI to proration; keep `batch` display-only; "no schedule = current behaviour".
7. Add redirects phase (`next.config.ts` `redirects()` or route handlers) before removing `/analytics`, `/blackbelt`, `/verifications`; keep one release.
8. Add proxy action allowlist + role matrix; include `branchScope` checks for student/fee reads; remove the seven dead actions at the same time.
9. Re-scope the bell: keep badge, move nine source renderers to one Notifications destination, delete 2-minute poll only after push/queue behaviour is defined.
10. Choose one receipt source of truth — recommended: Karate snapshot for official receipts; FeeTrack displays the same snapshot plus `metadata.proration`; never recompute in FeeTrack.
11. Replace the seven-group navigation duplication with one config; update dashboard hardcoded tiles in the same change.
12. Add design tokens for radius/spacing/control height and one formatter module; include sub-44px controls in acceptance criteria.

**Status of amendments:** 12 is done in the design foundation (tokens, 44px targets and one shared INR formatter). The rest are carried into the plan but not implemented.

## A.6 Human SQL — read-only, run in Supabase SQL editor

```sql
-- 1. BB rows that are still unsettled (must be decided before removal)
select skf_id, fee_type, month, year, amount, status, source_key, source_label,
       metadata->>'temporaryOverride' as override,
       metadata->>'baseAmountBeforeOverride' as base_amount
from fee_records
where skf_id in ('SKF20HE001','SKF20HE002','SKF20HE003','SKF21HE001','SKF21HE003')
  and year = 2026
  and month in ('June','July','August','September','October')
order by skf_id, case month when 'June' then 6 when 'July' then 7 when 'August' then 8
          when 'September' then 9 when 'October' then 10 end;

-- 2. Balance rows created by migration 039
select skf_id, fee_type, month, year, amount, status, source_key, source_label, metadata
from fee_records
where source_key like 'black_belt_balance:%'
order by skf_id, year, month;

-- 3. Receipts/proofs attached to BB months (do not delete)
select r.receipt_id, r.skf_id, r.month, r.year, r.amount, r.voided_at,
       p.id as proof_id, p.status as proof_status, p.amount as proof_amount
from fee_receipts r
left join fee_payment_proofs p on p.fee_record_id = r.fee_record_id
where r.skf_id in ('SKF20HE001','SKF20HE002','SKF20HE003','SKF21HE001','SKF21HE003')
  and r.year = 2026
  and r.month in ('June','July','August','September','October')
order by r.skf_id, r.month;

-- 4. Duplicate-key sanity before adding proration upserts
select skf_id, fee_type, month, year, source_key, count(*)
from fee_records
group by 1,2,3,4,5
having count(*) > 1;

-- 5. Canonical finance cross-check (compare with the three screens)
select date_trunc('month', paid_date) as month,
       sum(amount) filter (where status = 'paid') as collected
from fee_records
where year = 2026
group by 1 order by 1;
```

Run as a read-only role and export results. Do not paste service-role keys into chat.

## A.7 Coverage checklist

| Item | In this document |
|---|---|
| Original request + constraints | §1 |
| Audit report location + scores | §2.1–2.2 |
| Baselines | §2.3 |
| 86-action screen map + full lists | §2.4 |
| Key discoveries | §2.5 |
| All 5 owner questions + scheduling question | §2.6 |
| 22 → 10 destinations | §3.1 |
| Keep / Remove / Add / Change | §3.2–3.4 |
| Backend workstreams + decisions | §3.5–3.6 |
| Build order | §3.7 |
| Design journey + final theme + tokens | §4 |
| Font corrections | §4.5 |
| Commits, files, verification | §5 |
| Not done + next steps + gotchas | §6–8 |
| Full 15 claims | A.1 |
| Full 11 feasibility checks | A.2 |
| Full inventories A–F | A.3 |
| Ten findings + 12 amendments | A.4–A.5 |
| Exact human SQL | A.6 |

