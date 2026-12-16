# MongoDB migration review

The application storage layer now uses MongoDB for all nine models. PostgreSQL/Prisma runtime dependencies, SQL schemas/migrations, adapter setup and unused Neon starter files were replaced. Existing HTTP routes and frontend contracts are retained.

Validation completed locally against a temporary MongoDB Server 7.0 replica set:

- Backend TypeScript build, lint and existing unit test.
- Real API flows for registration/KYC, identity privacy, roles, listing ownership, booking concurrency, cancellation/slot release, payments and reviews.
- Database checks for required fields/enums, nullable unique indexes, foreign references, cascades/restrictions, transaction rollback, concurrent average-rating updates, search and analytics.
- Snapshot dry run, atomic failure rollback, all-nine-collection import, preserved IDs/dates/JSON/KYC, reconnect persistence and existing JWT subjects.
- Frontend production build and lint (existing image/font warnings remain), plus 12 production frontend routes and 9 JavaScript/CSS assets served alongside the MongoDB API.

The full local suite passed 28 checks, including frontend route/asset checks, optional-reference deletion, concurrent-reference safety, Hindi language aliases and commission configuration. The existing unit test also passed. Frontend and backend builds and lint passed; the frontend retains seven existing image/font lint warnings.

Atlas target verification completed on 2026-11-28 using the connection stored in ignored `backend/.env`. The `mangalamvindhyachal` database has all nine collections, validators and indexes. API startup and GET checks for `/api`, `/api/pandas` and `/api/vendors` passed. A two-collection transaction was deliberately rolled back and verified to leave no fixture records. The target contains zero records.

The source exporter requires `psql` and the actual source connection. Existing source data has not been transferred to Atlas. Browser interactions are not covered by HTTP render checks.

Follow-up website verification on 2026-11-28 found and fixed:

- Search category changes discarded the selected language and minimum rating; all selected filters now apply together and stale requests are ignored.
- Hindi language filters did not match the registration form's spelling or English language names. The backend now recognizes common equivalents.
- Quote-only listings appeared as free services in search and listing management. Their labels now request a quote; starting-price labels are retained.
- Booking name/phone defaults were captured before saved authentication finished loading. Defaults now follow the loaded account while preserving user edits.
- Zero years of experience rendered as an unlabelled zero. Profiles and search now show the experience label.
- Commission settings were read before environment configuration loaded. Orders now use the configured rate, accept zero commission and reject invalid rates before creating a payment.

All 21 Atlas-backed checks passed in a disposable database, including persisted commission calculations, language matching, registration/KYC, ownership, concurrent bookings/payments, cancellation/slot release, reviews and admin verification. Both disposable Atlas databases created during this review were removed and their absence was verified. The application database still has zero records; no fixture records were added to it.

The running local frontend and configured Atlas-backed API passed all ten applicable page checks and nine asset checks. Manual browser control was stopped with Escape before interactive verification; no interactive-browser pass is claimed. SMS delivery and real payment-gateway capture/signature verification still require provider configuration, as before.

See `backend/README.md` for local setup, configuration, data transfer and cutover steps.
