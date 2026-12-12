# Ubuntu source reconciliation — 12 December 2026

The owner transferred local commits and stashed tracked/untracked changes from Ubuntu.
The comparison uses a temporary snapshot combining the stash tree with its untracked-file parent;
no stash was applied over the release and no original backup or stash was deleted.

Qualified release before reconciliation: `93fcc64b02c4ff3545233348754f3c6f7abaf6a2`.

Ubuntu backup: `922f9c82786a76a14dde32cffe6fc5d6f0ff9214`. Ubuntu stash: `559e01d161823cbe753e17e99b9395876fc91a59`.

The local stash affected 12 paths. 4 are already byte-identical to the release. The other differences belong to subsequent release refinements or stronger safeguards described below. `file-comparison.json` records blob IDs for every path touched by the local feature commits and stash.

## Retained fixes and superseding implementations

- `922f9c8`: tournament and examination workspaces, student administration, ranking diagnostics, recognition, grading policy and authenticated API proxies are present. The newer release adds contextual independent result entry, registration metadata, promotion approvals and the final navigation/layout.
- Keep the complete student directory/workspace/profile-edit implementation, Overview/Finance/Journey/Documents tabs, capability-based editing and authoritative SKF-ID resolution. The field-patch helper and workspace API tests from Ubuntu are byte-identical.
- Keep mandatory optimistic-concurrency snapshots rather than the earlier optional expected-values API; keep session request deduplication, finance-role checks and the admin-only ranking diagnostics fetch.
- Keep the accurate source-specific monthly/previous/student-charge/event-fee reminder workflow rather than the earlier base-fee estimate and same-year-only month scan. Keep validated recipients, IST periods, branch scope and one manual WhatsApp action per click.
- Keep the qualified mobile design, focus/discard guards, correct belt markers, search/filter return paths and payment links. The earlier decorative cards/headers and repeated statistics are superseded by the release layout.
- Keep private no-store media/receipt proxies, current publication/registration APIs and account-bound notification preferences. No old push-subscription shortcut or public cache policy is restored.

No source file introduced by the Ubuntu feature commit or stash is absent from the qualified release. Internal helpers such as the old dashboard-fetch wrapper were replaced by the current roster summary and shared fetch path.

## History and verification

The reconciliation commit retains the qualified application tree and joins the original Ubuntu stash as a second parent, which also preserves its backup commits and untracked-file parent in Git history. This is a deliberate history reconciliation after code comparison, not an automatic application of the older tree. The only new working-tree files are this record, the comparison manifest and (backend only) archived notes.

The previously qualified mobile screenshots and builds remain representative because application source, styles, dependencies and database migrations are unchanged. Refreshed test/check results are shipped with the reconciliation transfer. No production database operation, real message or production deployment was performed by this reconciliation.
