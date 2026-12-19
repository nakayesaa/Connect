# Jadi Bareng

## Objective

Jadi Bareng helps people organize shared plans that only make sense once enough people join, such as booking a sports court, ordering class shirts, or running a workshop. An organizer sets a participant target, a price per person, and a deadline. Participants register their interest first. Once the target is reached, payments open through Midtrans. The plan is confirmed when enough participants have paid. The MVP uses Midtrans Snap Sandbox.

## Landing page

The hero takes inspiration from [Luma](https://luma.com/), with a large centered headline and illustrated cards showing different shared plans. Sections below the hero take inspiration from [Partiful](https://partiful.com/), with bold color, expressive typography, and playful examples. Jadi Bareng uses its own layout, artwork, and copy. An example plan card shows interest and payment progress separately so visitors can understand the difference at a glance.

## Tech stack

The project uses TypeScript in an npm workspace. The frontend uses React, Vite, and Tailwind CSS. The backend uses NestJS for the REST API, PostgreSQL with Prisma for persistence, JWT access and refresh tokens for authentication, and local storage for uploads. Midtrans Snap Sandbox handles test checkout, Nodemailer handles email, and Jest with Supertest covers HTTP end-to-end testing.

## Architecture

The backend runs as a modular monolith under `apps/backend/src/modules`. Each feature owns its controller, service, and repository where needed. Controllers handle HTTP and delegate to services. Services own business rules such as when payment opens and when a plan is confirmed. Repositories handle database queries through Prisma. The frontend lives in `apps/frontend` and groups screens and components by feature as they are added.
