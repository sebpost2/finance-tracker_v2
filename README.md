**[English](README.md) · [Español](README.es.md)**

---

# Finance Tracker

A personal finance web app. You record income and expenses and group them into categories, each with an optional monthly budget. The dashboard shows the month's balance against the previous month, spending by category, income by source, and an income vs expenses trend.

It is built with Next.js. Pages render on the server from PostgreSQL, every write is a Server Action, and every query is filtered by the signed-in user. A demo account with six months of sample data lets you try it without registering.

**[Live Demo](https://finance-tracker-v2-seven.vercel.app/login)** · [Report Bug](https://github.com/sebpost2/finance-tracker_v2/issues)

> Click **"Try demo"** on the login page. No account needed.

## Features

- **Dashboard.** All-time net savings. For the selected month: balance, income, expenses, the change from the previous month, and the savings rate. Expenses by category and income by source, each as a bar or pie chart. An income vs expenses trend for the last week, month, six months, year, or all time.
- **Budgets.** Each category can have a monthly budget. The categories page shows a progress bar for each one. The dashboard shows an alert when a category reaches 80% of its budget or goes over it.
- **Transactions.** Create, edit and delete. Search by description or category, filter by income or expense, move between months, and export the month as CSV. Delete uses React 19 `useOptimistic`, so the row disappears before the server responds.
- **Categories.** Name, color, emoji icon and an optional budget, with separate Expense and Income views. New accounts start with six default categories.
- **Yearly overview.** Income, expenses, balance and savings rate for each month of a year, plus totals.
- **Demo mode.** Each click on "Try demo" creates a new demo user with ten categories and transactions for the current month and the five before it. Visitors never see each other's data.
- **Accounts.** Register, log in, change display name and password. Login, sign-up and password change allow 5 attempts per 15 minutes.
- **English and Spanish, dark and light theme.** Both are saved in a cookie and applied during the server render. The defaults are English and dark mode.
- **Mobile layout.** Below the `md` breakpoint a bottom tab bar replaces the top navigation.

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router), React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Database | PostgreSQL (Supabase) |
| ORM | Prisma v7 with the `pg` driver adapter |
| Auth | Custom JWT (jose) in an HttpOnly cookie, passwords hashed with bcryptjs |
| Validation | Zod v4 |
| Charts | Recharts |
| Testing | Vitest (unit) + Playwright (E2E) |
| CI / Deploy | GitHub Actions, Vercel (one Vercel Cron job) |

## Architecture

```
Browser
   │  page request
   ▼
proxy.ts             reads the session cookie; redirects signed-out users to /login
   ▼
Server Components    verifySession() → Prisma queries filtered by userId → HTML
   ▼
Client Components    forms, charts, filters (filters only change the URL)
   │  form submit
   ▼
Server Actions       verifySession() → Zod schema → Prisma write → revalidatePath()
```

- **Reads.** The pages under `app/dashboard` are async Server Components. They query Prisma directly and run independent queries in parallel with `Promise.all`.
- **Writes.** Every database write is a Server Action in `app/actions`. There are only two route handlers, both GET: `/api/export` (CSV download) and `/api/keepalive` (cron ping).
- **Validation and errors.** Form input is parsed with the Zod schemas in `lib/schemas.ts` before any query runs. Auth and settings actions return `{ error }` and the form shows it inline. Transaction and category actions throw on invalid input.
- **Sessions.** `lib/session.ts` signs a JWT (HS256, 7 days) and stores it in an HttpOnly, SameSite=Lax cookie, Secure in production. There is no session table, so the server cannot revoke a session. Logout deletes the cookie. Changing the password does not invalidate tokens already issued.
- **Session helpers.** `lib/dal.ts` exports `verifySession()` and `getUser()`, wrapped in React `cache()` so they run once per render. `lib/session.ts`, `lib/dal.ts` and `lib/i18n-server.ts` import `server-only`.
- **Theme and language.** The root layout reads the `theme` and `lang` cookies and renders the `dark` class and the `lang` attribute on the server. The first response already has the right theme and language.
- **Security headers.** `next.config.ts` sets X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy and Strict-Transport-Security on every route.
- **Scheduled job.** `vercel.json` calls `/api/keepalive` daily at 06:00 UTC. The handler runs `SELECT NOW()` against the database.

## Design Decisions

**Authorization is checked next to the data, not only in the proxy.** `proxy.ts` redirects requests without a valid session away from `/dashboard`. But its matcher skips `/api`, and a redirect is not an access rule. So every page and Server Action that touches user data calls `verifySession()` and puts the returned `userId` in the Prisma `where` clause. Updates and deletes use `where: { id, userId }`, so another user's id matches no row. A transaction can only be linked to a category owned by the same user (`assertOwnsCategory`). The CSV route checks the session itself and returns 401 without one.

**View state lives in the URL.** Month, search text, type filter, trend period and category view are query parameters, for example `?month=2026-03&q=rent&type=expense`. Client components only change the URL. The Server Component reads `searchParams` and runs the filtered query. Any filtered view can be reloaded or shared, and there is no client-side fetching to keep in sync. A malformed `?month=` falls back to the current month.

**Transaction dates are calendar days stored in UTC.** The date input sends `YYYY-MM-DD`, and `z.coerce.date()` turns it into midnight UTC. Everything that reads a transaction date reads it in UTC: month ranges, list dates, the edit form, the trend chart, the yearly overview and the demo seed. A transaction dated the 1st stays in that month and shows the date that was entered, whatever the time zone of the server or browser.

## Running Locally

### Prerequisites

- Node.js 20 (the version CI uses)
- A PostgreSQL database that accepts SSL connections. The project is set up for [Supabase](https://supabase.com). `lib/prisma.ts` always enables SSL.

### Setup

```bash
git clone https://github.com/sebpost2/finance-tracker_v2.git
cd finance-tracker_v2
npm install
```

Create a `.env` file in the project root. Use `.env`, not `.env.local`: the Prisma CLI loads its config with `dotenv`, which only reads `.env`. Next.js reads `.env` too.

```env
DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-1-[region].pooler.supabase.com:5432/postgres"
SESSION_SECRET="your-random-secret-minimum-32-characters"
```

Create the tables and start the dev server:

```bash
npx prisma db push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For a production build: `npm run build`, then `npm start`.

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string for the app and the Prisma CLI. On Supabase, use the Session Pooler string (port 5432). |
| `SESSION_SECRET` | Yes | Signs the session JWT. Use a random string of at least 32 characters. |
| `CRON_SECRET` | No | If set, `/api/keepalive` requires the header `Authorization: Bearer <value>`. If not set, the endpoint is open. |
| `BASE_URL` | No | Where the Playwright tests point. Defaults to `http://localhost:3000`. |

Generate a secret: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

## Testing

```bash
npm test -- --run     # Vitest, single run (plain `npm test` stays in watch mode)
npx tsc --noEmit      # type check
npm run lint          # ESLint
```

`__tests__/` has 31 unit tests:

- 24 for `lib/utils.ts`: currency and date formatting, month ranges (including leap years and malformed parameters), the yearly `?year=` param, CSV cell escaping.
- 3 for the session JWT: sign and verify, invalid token, empty token.
- 4 for the trend chart (`lib/trendData.ts`, Prisma mocked): transactions dated on the 1st of a month or on today land in the right bucket, and an unknown `?trend=` falls back to 6M.

Server Actions, Zod schemas and the rate limiter have no tests yet.

The Playwright config does not start a server, so start the app first:

```bash
npx playwright install chromium   # first time only
npm run dev                       # in another terminal
npm run test:e2e                  # runs against BASE_URL
```

`e2e/` has 11 tests: login page, invalid credentials, demo login, redirect when signed out, register page, dashboard cards and chart, navigation, search box and logout. Each runs in two Chromium profiles, desktop and Pixel 5, for 22 runs. The dashboard tests log in with demo mode, so each run adds demo users to the database the app is using. The invalid-credentials test counts toward the login rate limit, so a third run within 15 minutes against the same server fails that test.

CI (`.github/workflows/ci.yml`) runs the type check, ESLint and unit tests on Node 20. It runs on pushes to `main`, `master` and `dev` and on pull requests to `main` and `master`. The Playwright job only runs when the repository variable `RUN_E2E` is `true`.

## Known Limitations

- **Rate limiting is in memory** (`lib/rateLimit.ts`). Counters live in one server instance and reset on restart. With several instances, each one has its own limit. A shared store such as Redis would make it global.
- **Demo users are never deleted.** Each "Try demo" click adds a user and its data to the database.
- **The categories page only lists categories with a budget or with activity this month.** A new category without a budget does not show there until it has a transaction. It can still be picked in the transaction form.
- **Translation is partial.** The yearly overview, amounts (always USD), dates, chart axis labels and server error messages are English only.

## Project Structure

```
├── app/
│   ├── (auth)/            # Login and register pages
│   ├── actions/           # Server Actions: auth, transactions, categories, settings, demo, i18n
│   ├── api/
│   │   ├── export/        # GET: CSV of the selected month
│   │   └── keepalive/     # GET: daily cron ping
│   └── dashboard/         # Protected pages: overview, transactions, categories, yearly, settings
├── components/            # Forms, charts, lists, filters, navigation, toasts
├── contexts/              # Toast context
├── lib/
│   ├── dal.ts             # verifySession() and getUser(), cached per render
│   ├── session.ts         # JWT session cookie (jose)
│   ├── schemas.ts         # Zod schemas for form input
│   ├── rateLimit.ts       # In-memory attempt limiter
│   ├── trendData.ts       # Aggregation for the trend chart
│   ├── i18n-dicts.tsx     # English and Spanish dictionaries
│   ├── i18n-server.ts     # Reads the language cookie on the server
│   ├── prisma.ts          # Prisma client singleton (pg adapter)
│   └── utils.ts           # Currency and date formatting, month range, CSV escaping
├── prisma/
│   └── schema.prisma      # Database schema (User, Category, Transaction)
├── prisma.config.ts       # Prisma CLI config (loads .env)
├── proxy.ts               # Route protection (Next.js 16 proxy, formerly middleware)
├── types/                 # Shared TypeScript interfaces
├── __tests__/             # Vitest unit tests
├── e2e/                   # Playwright specs
├── .github/workflows/     # CI
└── vercel.json            # Cron schedule for /api/keepalive
```
