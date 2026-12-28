# CodeQuest

CodeQuest is a Duolingo-style learning platform for any subject. Learners pick a subject, use a ready-made prompt to have any AI tool generate a roadmap as a CSV file (topics, subtopics, lessons, questions and answers), and upload it to get a personal learning path, with daily streaks, XP, puzzles and review sessions.

## Status

MVP complete (steps 1–8): foundations (monorepo, database schema, API and worker, web app with Astryx, CI), sign-in (email and password, Google, email verification, password reset, settings saved to the account), onboarding (answers saved as a draft path, ready-made AI prompt with copy buttons), CSV import (upload or paste, every problem listed with a fix-it prompt, preview, build the path), and the path view (each topic a coloured unit of lessons on a winding road, with checkpoints, progress, and a My paths page to switch, archive or delete paths), and the lesson player (notes, multiple choice, true/false, fill in the blank and flashcards, with instant feedback, one retry for wrong answers, checkpoints, crowns and unlocking), and XP, streaks and the daily goal (a top bar on the path screen, rewards on the completion screen, and a profile page with an activity heat map), and launch polish (Pip's lines and moods, a landing page, an installable app with an offline page, optional Sentry and PostHog, and a Playwright end-to-end suite). See the build order in [LLD section 17](docs/LLD.md#17-mvp-build-order).

## Docs

- [High-Level Design](docs/HLD.md)
- [Low-Level Design](docs/LLD.md)

## Repository layout

| Path              | What it is                                                             |
| ----------------- | ---------------------------------------------------------------------- |
| `apps/web`        | Next.js web app (Astryx design system + Tailwind)                      |
| `apps/api`        | NestJS REST API                                                        |
| `apps/worker`     | NestJS background worker (BullMQ jobs)                                 |
| `packages/shared` | Pure logic and schemas shared by every app (env validation, constants) |
| `packages/db`     | Prisma schema, migrations and the database client                      |
| `packages/config` | Shared TypeScript and ESLint configuration                             |
| `apps/e2e`        | Playwright end-to-end tests                                            |

## Requirements

- **Node.js 26** (see `.nvmrc`; `nvm use` picks it up). At least 24.7, for the built-in argon2 password hashing
- **pnpm 10** (`npm install -g pnpm@10`)
- **Docker**, for local PostgreSQL, Redis and MinIO (Docker Desktop, OrbStack or Colima)

## Getting started

```bash
pnpm install
cp .env.example .env          # local settings; never commit .env
pnpm services:up              # starts PostgreSQL, Redis and MinIO in Docker
pnpm db:deploy                # creates the database tables
pnpm dev                      # web on :3000, API on :4000, worker in the background
```

Then open:

- Web app: http://localhost:3000 (create an account at `/signup`)
- API health: http://localhost:4000/health and http://localhost:4000/health/ready
- MinIO console: http://localhost:9001 (user `codequest`, password `codequest-secret`)

### Sign-in during development

- **Emails** (verification, password reset) are printed in the API's log until `RESEND_API_KEY` is set. Copy the link from there.
- **Google sign-in** needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`. Create an OAuth client of type "Web application" in Google Cloud Console and add `http://localhost:4000/api/v1/auth/google/callback` as an authorized redirect URI. Without them, the Google button shows a message.
- Open the web app as `localhost`, not `127.0.0.1`: the sign-in cookie needs the web app and the API on the same site.

## Common commands

| Command              | What it does                                                                |
| -------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`           | Runs every app in watch mode                                                |
| `pnpm build`         | Builds every package and app                                                |
| `pnpm lint`          | ESLint everywhere                                                           |
| `pnpm typecheck`     | TypeScript checks everywhere                                                |
| `pnpm test`          | Unit and API tests (Vitest)                                                 |
| `pnpm test:e2e`      | End-to-end tests (Playwright); reuses the API and web app you run           |
| `pnpm format`        | Formats the code with Prettier                                              |
| `pnpm db:migrate`    | Creates a new migration after you change `packages/db/prisma/schema.prisma` |
| `pnpm db:deploy`     | Applies pending migrations                                                  |
| `pnpm db:studio`     | Opens Prisma Studio to browse the database                                  |
| `pnpm services:down` | Stops the Docker services (data is kept in Docker volumes)                  |

Before the first `pnpm test:e2e`, download Playwright's browser once:
`pnpm --filter @codequest/e2e exec playwright install chromium`. The suite signs up
throwaway learners (`e2e.…@example.com`) in the database your API uses.

## Deployment

- **Web:** Vercel, connected to this repo, with project root `apps/web`.
- **API and worker:** built from the root `Dockerfile` (`--build-arg APP=api` or `APP=worker`) on Render or Railway.
- **CI** (`.github/workflows/ci.yml`) runs formatting, migrations, lint, typecheck, tests and build on every push and pull request.
- **Deploy** (`.github/workflows/deploy.yml`) runs after CI passes: `main` deploys to staging and `prod` to production. It applies migrations, then triggers the API and worker deploy hooks. The secrets it needs are listed at the top of the file.
