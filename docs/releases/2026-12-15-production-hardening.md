# Team SKF production hardening — 15 December 2026

Team SKF uses the owner's SKF Karate profile picture across sign-in, navigation, receipt previews, favicon, notification assets and installed-app icons. The original 1254×1254 image is preserved at full resolution in a high-quality WebP (394878 bytes, approximately 81% smaller); print PNG and dedicated standard/maskable icons are included. `scripts/prepare-brand-assets.mjs` reproduces them from the original image.

## Correctness and security

- The previous session repair aligns local and backend expiry at eight hours, rejects expired backend tokens in old cookies and returns staff to sign-in when authentication expires.
- Automatic retries apply only to reads, preventing duplicate financial writes/uploads after an ambiguous network failure. Caller payloads cannot override the chosen action.
- Account/role/branch changes invalidate cached and in-flight data. Empty branch scope stays empty.
- Receipts stream the authorized issued backend PDF. Monthly downloads require an explicit valid period and a real receipt ID; the client cannot create an official receipt from current roster values or a caller-selected payment date. The UI identifies its ledger preview, and never invents a receipt number or payment timestamp.
- Private photo authorization uses a header rather than a token in the URL. Media links reject unsafe schemes and credential-bearing URLs. External preview windows use opener isolation.
- Fee-period defaults use India time, including the year boundary.

## Experience and notifications

Selected-period contrast, secondary text, student identity wrapping, touch targets, tab states, referral captions and development ledger keyboard access are improved. Student cards use separate real controls. Expense dialogs have named fields, focus containment, Escape handling and focus restoration. Messages fits a 320px viewport. Receipt previews scroll with keyboard access.

Notification settings check backend readiness before requesting browser permission, retain the iOS click gesture, handle worker timeouts and key rotation, verify registration, offer quiet hours and filter categories by operator role. Setup and automatic rollout are separate states. Inbox queues remain available when read-state storage is unavailable and do not falsely label every item unread. Backend changes accompanying this release enforce permissions and recover transient delivery failures.

## Qualification and boundaries

- 212 tests across 36 files passed; full lint and production build passed, including responsive CSS verification.
- All dependency audit: zero reported advisories. CI checks development and production dependencies.
- Browser matrix: 32 routes at 320, 390 and 1440 pixels (96 combinations), followed by rechecks of corrected Messages/development/student pages and notification pages after database setup. Dialog/interaction checks cover expense entry/review, student actions and receipt preview with synthetic data; no real writes or staff alerts are sent.
- File inventory records hashes and text/binary classification for every tracked and unignored release file. Static checks cover source; manual review concentrates on authorization, sessions, writes, receipts, notification delivery and changed UI contracts. Automated accessibility checks cannot establish perfection or replace physical-device acceptance.
- Supabase prerequisites are existing migrations 134, 135 and 136. After owner application, live zero-row API reads confirmed all five required additions, and hosted login/config/read-state requests returned 200.
- Automatic alerts remain controlled by `FEETRACK_TEAM_PUSH_ROLLOUT`; the release does not enable broad delivery. An administrator must register and accept a test on their own physical device before automatic rollout.

Original local certificate work is preserved outside this release. Its separate migration/issuance requirements remain applicable.
