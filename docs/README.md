# Connect

## Objective

Connect helps people organize shared plans that only make sense once enough people join, such as booking a sports court, ordering class shirts, or running a workshop. An organizer sets a participant target, a price per person, and a deadline. Participants register their interest first. Once the target is reached, payments open through Midtrans. The plan is confirmed when enough participants have paid. The MVP uses Midtrans Snap Sandbox.

## Landing page

The hero takes inspiration from [Luma](https://luma.com/), with a large centered headline and illustrated cards showing different shared plans. Sections below the hero take inspiration from [Partiful](https://partiful.com/), with bold color, expressive typography, and playful examples. Connect uses its own layout, artwork, and copy. An example plan card shows interest and payment progress separately so visitors can understand the difference at a glance.

## Tech stack

The project uses TypeScript in an npm workspace. The frontend uses React, Vite, and Tailwind CSS. The backend uses NestJS for the REST API, PostgreSQL with Prisma ORM 7 and the PostgreSQL driver adapter for persistence, JWT access and refresh tokens for authentication, and local storage for uploads. Midtrans Snap Sandbox handles test checkout, Nodemailer handles email, and Jest with Supertest covers HTTP end-to-end testing.

## Architecture

The backend runs as a modular monolith under `apps/backend/src/modules`. Each feature groups its controller, service, and repository into separate `controllers/`, `services/`, and `repositories/` directories where needed. DTOs and guards live in their own feature directories. Controllers handle HTTP and delegate to services. Services own business rules such as when payment opens and when a plan is confirmed. Repositories handle database queries through Prisma. The frontend lives in `apps/frontend` and groups screens and components by feature as they are added.

## Authentication

The authentication module follows the controller, service, and repository architecture. Users register with a name, unique email address, and password. Passwords are hashed with bcrypt. The default role is USER. ADMIN is reserved for administrative access and cannot be selected during registration.

The API exposes `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/verify`, `POST /api/auth/refresh`, `POST /api/auth/logout`, and `GET /api/auth/me`. Registration and login issue a verification challenge and send a six-digit code by email. Codes expire after five minutes, allow five incorrect attempts, and are usable once. A new code can be requested after one minute by logging in again. The database stores an HMAC of the code rather than the code itself. Verifying the code consumes the challenge and creates the session in one database transaction. Access tokens expire after 15 minutes. Refresh tokens expire after seven days and rotate on use. Both are stored in HTTP-only same-site cookies. Prisma stores the refresh token hash in an AuthSession record. Logging out revokes the session. AuthGuard verifies the current session, while the Roles decorator restricts endpoints to specified roles.

The Prisma CLI reads its datasource from `apps/backend/prisma7.config.ts`, and the NestJS database service uses `@prisma/adapter-pg`. The generated client is built locally with `npm run db:generate`.

Copy `apps/backend/.env.example` to `apps/backend/.env`, configure PostgreSQL and distinct random JWT secrets, then run `npm run db:generate` and `npm run db:migrate` from the workspace root. Run `npm run dev` to start both applications. For local development, run the Node processes in the same environment as PostgreSQL or configure a reachable database and API address.

To run authentication E2E tests, create a separate PostgreSQL test database, apply the Prisma migrations to that database, and set TEST_DATABASE_URL to its connection string before running `npm run test:cov`. The test creates its own account and removes it after execution.


### Email verification

Configure SMTP_HOST, SMTP_PORT, SMTP_FROM and, when required by the provider, SMTP_USER and SMTP_PASSWORD in the backend environment. Production SMTP requires TLS. For local development, a mail capture service such as MailDev can run at localhost port 1025 with its inbox at http://localhost:1080. Use SMTP_HOST=127.0.0.1, SMTP_PORT=1025, SMTP_FROM=connect@example.test, and leave SMTP_USER and SMTP_PASSWORD empty for that local setup. The application sends codes through SMTP without exposing them in API responses. If email delivery fails after registration, retry with the login form using the registered email and password.


For Gmail SMTP, enable two-step verification on the sender Google account and create an app password at https://myaccount.google.com/apppasswords. Configure the backend environment with SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_USER set to the Gmail address, SMTP_PASSWORD set to the app password without spaces, and SMTP_FROM set to the same Gmail address. Restart the backend after changing these settings. Keep the real credentials in the ignored local environment file or deployment secret configuration.

## Plan management

Organizers create drafts, edit their plan details, upload covers, and publish plans to public discovery. A plan has an activity date, interest deadline, payment deadline, category, location, participant target and per-person price in rupiah. The interest deadline must precede the payment deadline, which must precede the activity date. The original Campaign database table is retained as the Plan model, preserving existing records.

Public routes expose plan discovery and detail. Discovery supports search, category, location, status and pagination. Authenticated organizers can list and modify their own plans. Drafts can be deleted, and open published plans can be cancelled. Public discovery excludes drafts. Cover images are stored in local server storage under uploads/plans (or UPLOAD_DIR/plans when configured). JPEG, PNG and WebP files up to 5 MB are accepted.

The plan lifecycle includes DRAFT, OPEN_INTEREST, PAYMENT_OPEN, CONFIRMED, EXPIRED and CANCELLED. Publishing moves a draft to OPEN_INTEREST. Interest and payment transitions will be handled by their respective feature modules.

## Participant commitment

Authenticated participants join an open plan through `PUT /api/plans/:id/commitment` and withdraw through `DELETE /api/plans/:id/commitment` before the interest deadline. The composite primary key `(planId, userId)` prevents duplicate membership. The organizer cannot join their own plan. A participant's current commitment is available at `GET /api/plans/:id/commitment`; their joined plans are listed at `GET /api/plans/committed`. Organizers can view a paginated participant list at `GET /api/plans/:id/participants`.

Joining and withdrawing lock the plan row inside a database transaction. The last accepted participant changes the plan to PAYMENT_OPEN in the same transaction. The participant list is then fixed, and checkout can be enabled by the payment module. Plan terms and cover editing are locked while any participant is committed; organizers can still cancel an interest-stage plan. Public plan data shows interested counts without exposing participant identities. Expired interest and payment deadlines appear as EXPIRED in discovery and detail responses.

## Payment and confirmation

Connect uses Midtrans Snap Sandbox. Configure MIDTRANS_SERVER_KEY and MIDTRANS_SIGNATURE_SECRET_KEY from the Sandbox access keys page. The backend uses the Server Key for authenticated API requests and the separate Signature Secret Key for webhook verification. GoPay checkout supports QRIS where available and is used for the MVP so refunds can be requested through the provider. The application never charges real funds in the Sandbox environment.

A committed participant can create or resume checkout through `POST /api/plans/:id/payment/checkout`. The amount is read from the locked plan, and the backend creates a payment attempt before requesting a Snap token. A short database lease prevents concurrent requests from generating multiple checkout tokens for the same attempt. Failed or expired attempts can be retried with a new order ID. Payment attempts and their refund states remain in the database.

`POST /api/payments/midtrans/notification` validates Midtrans notification signatures, then obtains the transaction status directly from Midtrans. The backend checks order ID, amount, transaction ID, currency, settlement status and payment deadline before counting a payment. Clients can also request reconciliation through `POST /api/plans/:id/payment/sync`. Payment history is available to each committed participant at `GET /api/plans/:id/payment`. Public payment progress is available at `GET /api/plans/:id/payments`, and organizers can view participant payment states in the existing participant endpoint.

A plan becomes CONFIRMED when enough distinct participants have settled their payments on time. A periodic backend task reconciles payment attempts, expires unpaid transactions, closes plans that miss deadlines and requests refunds with a stable refund key. Refunds are tracked as required, pending or refunded based on the provider response. Provider failures remain retryable, and unexpected or partial refund outcomes remain marked for review.

From the plan detail page, committed participants can open Midtrans hosted checkout, resume an existing checkout, refresh their verified payment status, and review payment and refund history. Organizers can view payment progress and each participant’s payment status on their plan management page. The hosted checkout uses the redirect URL returned by the backend and returns to the plan detail page.

For actual Sandbox webhooks, configure the Midtrans Payment Notification URL to a reachable HTTPS backend at /api/payments/midtrans/notification. Local development also supports server-side status synchronization without a public webhook address. See https://docs.midtrans.com/docs/snap-snap-integration-guide and https://docs.midtrans.com/docs/https-notification-webhooks.

Plan lifecycle emails are queued in the same database transaction as their corresponding state change. The background task sends payment-open, payment-received, confirmation, cancellation, expiry and refund notifications and retries failed deliveries. A unique event per plan and recipient prevents duplicate queue records. Delivery is at least once, so a process failure after SMTP accepts a message can lead to a duplicate email.
