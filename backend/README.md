# MongoDB backend

The NestJS API uses the official MongoDB Node.js driver. Prisma, its generated client, SQL migrations, PostgreSQL adapters and the unused Neon starter configuration have been removed from the application.

## Configuration and startup

Copy `.env.example` to `.env` and set:

- `MONGODB_URI`: an Atlas URI or a replica-set connection string.
- `MONGODB_DB`: the application database name; when omitted, the URI database name is used.
- `JWT_SECRET`: retain the existing secret during migration so existing JWTs keep working. Production requires at least 32 characters.
- `PORT`: defaults to 3001.
- `COMMISSION_RATE`: defaults to 0.15.

```sh
npm ci
npm run db:setup
npm run start:dev
```

`db:setup` checks connectivity and transaction support and installs collection validators and indexes. The API performs the same checks before listening. The database principal needs collection/index creation and `collMod` permissions as well as application read/write access. Startup fails on invalid index conflicts; it does not delete conflicting records.

MongoDB Server 7.0 or newer is supported and tested. Use Atlas or a replica set: a standalone server cannot preserve the multi-document guarantees required by this API. The root `compose.yaml` provides an unauthenticated localhost development replica set; configure an authenticated Atlas/replica-set URI for a hosted application.

## Collections and compatibility

`src/database/models.ts` defines all nine collections: `user`, `vendorProfile`, `listing`, `availabilitySlot`, `booking`, `payment`, `review`, `message`, and `panda`. MongoDB JSON Schema validators enforce required fields, BSON types, enums and integer values. Defaults and timestamps are supplied by the repositories.

API string IDs map to string `_id` fields. Existing IDs are retained on import, preserving JWT subjects, bookmarks and relationships. New IDs are UUID strings. References remain string fields; repository writes verify and lock parent records within transactions. Repository deletes preserve ownership cascades and reject referenced-record deletion. Nested field selection keeps private KYC documents out of public responses. Internal `_id` and version fields are not exposed by the API.

Unique partial indexes allow multiple null optional emails/vendor/slot references while enforcing uniqueness for populated values. A partial unique booking index covers every status except CANCELLED, preserving vendor/date conflict protection. Cancellation clears the slot reference and releases availability in the same transaction. Payments lock bookings with a real write so concurrent cancellation/payment operations cannot bypass the lock. Reviews serialize average-rating updates and enforce one review per booking.

Panda registration still optimizes uploads before opening its transaction: larger photos fit within 800 pixels and identity documents within 2000 pixels when conversion reduces size. Small uploads remain unchanged. Account/profile/directory/listing updates commit together.

## Transfer existing data

The one-time exporter uses the `psql` executable, without adding a source-database driver to application dependencies. It reads the nine source tables in a read-only, consistent snapshot. Set `SOURCE_DATABASE_URL` in your shell only for this command. Set `PSQL_BINARY` if `psql` is not on PATH. The export contains private KYC/account data and belongs in ignored `backend/exports/`.

Before the final snapshot, stop application writes to the source database and keep the target API stopped until import commits. Keep a source backup. The target must be a fresh MongoDB database; the importer refuses to merge, overwrite or delete existing records.

```sh
npm run db:export -- exports/source.json
# Set MONGODB_URI and MONGODB_DB to the intended fresh target database.
npm run db:import -- exports/source.json
# Default is a full dry run: validators, indexes, references and counts are checked;
# every document write is rolled back. Commit after reviewing the result:
npm run db:import -- exports/source.json --apply
```

The snapshot must contain all nine model arrays, even when empty. The importer retains IDs, nullable fields, arrays, JSON bank details, KYC uploads and timestamps, converting source date-only/time-only fields to the same UTC Date values previously returned by the API. Broken references, duplicate IDs, invalid schemas and index conflicts abort the complete import. A failed import leaves all collections empty; a committed import cannot be accidentally rerun over existing data. Collection/index setup itself remains after a dry run.

The importer loads the snapshot into memory and commits all records in one transaction. Rehearse with a production-sized snapshot before cutover; large data sets may require a dedicated streaming/batched migration with its own reconciliation strategy. Switch the backend to the target connection and retain the existing JWT secret only after counts, representative records and API flows have been checked. The old database is not modified by these tools.

## Tests

```sh
npm run lint
npm test
npm run test:integration
npm run test:full
```

The integration runner provisions a disposable local MongoDB replica set and exercises actual database/API operations: login, KYC/registration, updates, privacy, listing ownership, search, simultaneous booking/payment requests, cancellation and slot release, reviews, payout, analytics, validation, reference/deletion rules, transaction rollback and all-nine-collection import. It also reconnects with a new client to verify persistence and retained JWT subjects. `test:full` includes frontend production build and HTTP route/asset checks; it does not automate interactive browser behavior.

`npm run test:atlas` runs the API fixture suites and the search/commission regression check against the configured Atlas cluster, in a new randomly named database. It removes that exact test database when finished and never points these fixtures at the configured application database. This requires permission to create and remove test databases on the cluster. For a temporary manual preview, first build the frontend, then use `npm run test:atlas -- --keep-open`; its ignored session file provides the URL and stop marker used for cleanup.

Set `MONGOD_BINARY` to your local MongoDB server executable if needed. The runner does not download a binary and never uses the application's MongoDB URI. Existing individual fixture scripts require explicit `TEST_MONGODB_URI` and `TEST_MONGODB_DB`; prefer the runner, which supplies isolated values automatically.

SMS delivery, live payment capture and payment signature verification remain unconfigured, as in the previous backend. Production guards continue to reject these operations; local/demo flows retain their existing behavior.
