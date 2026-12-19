# Jadi Bareng

Jadi Bareng helps groups collect interest for shared plans and open payment once enough people join.

## Development

Requires Node.js 22.12+ and npm. From this directory:

```sh
npm install
npm run dev
```

- Frontend at http://localhost:5173
- API health at http://localhost:3000/api/health
- The frontend dev server proxies `/api` to port 3000.

Run `npm run build`, `npm test`, or `npm run test:cov` from the root. The smoke test starts the Nest app and makes a real HTTP request.

## Architecture

- `apps/frontend/src/app` wires up the React application. Organize product screens by feature as they are added.
- `apps/backend/src/modules` contains Nest feature modules. Each owns its controllers, services, and repositories. Controllers handle HTTP, services own business rules, and repositories own database queries. The health module demonstrates all three layers through its database readiness check at `/api/health/ready`. The liveness check at `/api/health` works without PostgreSQL.
- `apps/backend/src/infrastructure/database` provides Prisma to feature modules that import the database module.

## Configuration

Copy `apps/backend/.env.example` to `apps/backend/.env` when configuring integrations. Set DATABASE_URL to your PostgreSQL instance before running migrations or checking database readiness. The Prisma schema includes an initial Campaign model. Prisma generates its client on dependency install, and `npm run db:migrate` is available once a database is configured.

Auth, uploads, Midtrans payments, and email are planned feature modules. The backend can call Midtrans using Node.js fetch. The initial API includes a health check.


