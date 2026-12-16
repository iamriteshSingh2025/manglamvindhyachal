# Mangalam Vindhyachal

Next.js frontend and NestJS API backed by MongoDB. API routes, roles and response shapes remain compatible with the existing frontend.

## Run locally

Use Node.js 22.14 or newer. Install dependencies in `backend` and `frontend` using `npm ci`. Configure `backend/.env` using `backend/.env.example`. A MongoDB replica set or Atlas cluster is required for transactions.

For a local development replica set, run `docker compose up -d --wait` from this directory. The container publishes MongoDB on localhost only and keeps data in a named volume. Alternatively, configure an existing replica set or Atlas URI.

```sh
npm --prefix backend run db:setup
npm run dev:backend
# In a separate terminal:
npm run dev:frontend
```

The API defaults to `http://localhost:3001/api`; the frontend defaults to `http://localhost:3000`. The frontend uses `NEXT_PUBLIC_API_URL` when configured.

## Validation

```sh
npm test
npm --prefix frontend run lint
npm --prefix backend run test:full
```

`test:full` builds the frontend and backend, starts a fresh temporary MongoDB replica set, runs API/integrity/import tests, and checks production frontend routes and assets. It requires the `mongod` binary on PATH, or `MONGOD_BINARY` set to its location. On Windows it also detects the standard MongoDB Server 7.0 installation. Test database files and processes are removed afterwards. Tests never default to the application database.

See [backend/README.md](backend/README.md) for collection design, data transfer and deployment instructions. Production data transfer and target-cluster verification must use the actual source and target connections; isolated tests do not establish that a live migration has happened.
