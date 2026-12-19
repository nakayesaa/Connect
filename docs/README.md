# Connect

## Objective

Connect helps people organize shared plans that only make sense once enough people join, such as booking a sports court, ordering class shirts, or running a workshop. An organizer sets a participant target, a price per person, and a deadline. Participants register their interest first. Once the target is reached, payments open through Midtrans. The plan is confirmed when enough participants have paid. The MVP uses Midtrans Snap Sandbox.

## Landing page

The hero takes inspiration from [Luma](https://luma.com/), with a large centered headline and illustrated cards showing different shared plans. Sections below the hero take inspiration from [Partiful](https://partiful.com/), with bold color, expressive typography, and playful examples. Connect uses its own layout, artwork, and copy. An example plan card shows interest and payment progress separately so visitors can understand the difference at a glance.

## Tech stack

The project uses TypeScript in an npm workspace. The frontend uses React, Vite, and Tailwind CSS. The backend uses NestJS for the REST API, PostgreSQL with Prisma for persistence, JWT access and refresh tokens for authentication, and local storage for uploads. Midtrans Snap Sandbox handles test checkout, Nodemailer handles email, and Jest with Supertest covers HTTP end-to-end testing.

## Architecture

The backend runs as a modular monolith under `apps/backend/src/modules`. Each feature groups its controller, service, and repository into separate `controllers/`, `services/`, and `repositories/` directories where needed. DTOs and guards live in their own feature directories. Controllers handle HTTP and delegate to services. Services own business rules such as when payment opens and when a plan is confirmed. Repositories handle database queries through Prisma. The frontend lives in `apps/frontend` and groups screens and components by feature as they are added.

## Authentication

The authentication module follows the controller, service, and repository architecture. Users register with a name, unique email address, and password. Passwords are hashed with bcrypt. The default role is USER. ADMIN is reserved for administrative access and cannot be selected during registration.

The API exposes `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, and `GET /api/auth/me`. Access tokens expire after 15 minutes. Refresh tokens expire after seven days and rotate on use. Both are stored in HTTP-only same-site cookies. Prisma stores the refresh token hash in an AuthSession record. Logging out revokes the session. AuthGuard verifies the current session, while the Roles decorator restricts endpoints to specified roles.

Copy `apps/backend/.env.example` to `apps/backend/.env`, configure PostgreSQL and distinct random JWT secrets, then run `npm run db:generate` and `npm run db:migrate` from the workspace root. Run `npm run dev` to start both applications. For local development, run the Node processes in the same environment as PostgreSQL or configure a reachable database and API address.

To run authentication E2E tests, create a separate PostgreSQL test database, apply the Prisma migrations to that database, and set TEST_DATABASE_URL to its connection string before running `npm run test:cov`. The test creates its own account and removes it after execution.
