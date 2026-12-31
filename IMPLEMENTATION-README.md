# Eifa Couture — Combined CI, checkout, refund and cancellation update

Base repository: SoaibAkhtar321/Eifa-couture
Base commit: f42f85de5f826c59b1797f3caba1c27603930be5 (main)

This is a replacement-file ZIP, not a complete repository. It contains no environment file, credentials, customer data, node_modules, or production database dump.

## Included changes

- CI: install the locked npm dependencies in the storefront-regressions job before checks/tests.
- Admin Orders: default to operational orders (paid/refunded online orders and existing non-Razorpay records); unpaid Razorpay checkout attempts have a separate view. All records remain accessible. Preserve cancellation history and customer retry links. Dashboard/analytics/customer summaries distinguish real orders; finance's existing checkout counters and export are explicitly labelled as such.
- Payment diagnostics: persist actual provider attempt statuses and safe error reason codes, including missed failure webhooks during the scheduled sync. A per-order check can review old checkout attempts, but does not change cancellation or issue a refund. A failed order row doesn't prove a bank decline. Checkout script errors no longer leave a hung retry.
- Refunds: validate gateway configuration before reserving money; distinguish a clear provider rejection from an unknown response; protect the same refund from duplicate submissions and don't release it solely because a provider search returned nothing. The new check reconciles the existing matching refund and records verified pending or terminal statuses. Unknown outcomes remain reserved for review.
- Cancellation: the new SQL migration allows eligible unshipped paid orders to be cancelled after an acknowledged full refund is pending or after it is completed. A pending acknowledgement must have a provider refund reference, matching captured payment, an exact full balance, provider status pending, and no unresolved reconciliation flag for the counted refund. Unacknowledged, partial, or uncertain refunds cannot unlock cancellation. Stock restoration and the existing order lock remain in effect. Order cancellation does not mark the payment refunded; only provider-confirmed completion does. If a refund fails after cancellation, the order remains cancelled and a review flag and notification are recorded.
- Admin copy: readable messages instead of database error identifiers, clear processing versus completed refund labels, optional technical references, and an explicit review state. References are still retained for auditing.
- Regression tests: mocked payment/provider and isolated PGlite database, including uncertain refund, duplicate blocking, old cancelled checkout, missing gateway configuration, checkout script retries, full/partial/unknown refund cancellation rules, failed refund after cancellation, and readable messages.

## Apply to a local checkout (Windows PowerShell)

1. Ensure the local repository is the Eifa Couture repo, not MK Traders. Verify your work is committed/backed up first. These files are based on the commit listed above. If your main branch has moved, compare/merge rather than overwriting unrelated local changes.

```powershell
cd C:\Eifa-couture
git status
git log -1 --oneline
```

2. Save the ZIP in your Downloads folder. With a clean working tree, extract into the repository root, preserving the nested folders including .github.

```powershell
Expand-Archive -LiteralPath "$env:USERPROFILE\Downloads\Eifa-Couture-CI-Payment-Refund-Fixes.zip" -DestinationPath "C:\Eifa-couture" -Force
git status --short
git diff --stat
```

3. Run local verification before any release.

```powershell
npm ci
npm run typecheck
npm run test:db
npm test
npm run build
```

4. The new migration is **required** for cancellation after a verified pending full refund:
   supabase/migrations/20261231190000_cancel_after_acknowledged_refund.sql

   Use the project's normal database migration workflow on an authorized staging database first. Confirm the correct linked project and migration history, take a database backup, and have the store administrator review the migration. Deploy the database migration before the application update; the existing UI will keep working with the additive migration. Do not edit old migration files or manually mark refunds processed/failed.

5. After all checks pass, review the diff, commit the intended files, and use the project's normal release process. No commit or deployment has been performed on your behalf.

## Checks and limitations

- Focused payment and checkout regressions use synthetic records, a fake provider and an isolated in-memory PostgreSQL database. No live money was issued, captured, refunded, or moved.
- Database migrations and SQL fixture tests were verified in isolation. The source subset and its dependencies were TypeScript checked. The full application production build and complete unrelated storefront suite still need to run in your complete local repository.
- The screenshots show a pending refund with a provider reference and contradictory older UI copy. The precise reason for every historical payment failure cannot be inferred from those screenshots. Genuine provider declines, charge authorizations, account configuration issues and network errors can still occur.
- Do not reissue an existing refund while its outcome is uncertain. Absence from a provider list is not proof that no refund happened. The updated panel offers a targeted check instead of an unsafe force-release. The store administrator must review unresolved cases with the provider and reconcile them through the approved process.
- No existing order/payment history is deleted, and no automatic rewrite of cancelled orders or successful payments is included.
