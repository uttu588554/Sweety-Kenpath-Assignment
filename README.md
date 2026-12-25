# Sweety – Blood Glucose Tracker

Sweety is a small personal journal for recording blood glucose measurements. It supports four fixed time slots per day and gives a daily, month-to-date and previous-month summary.

## Stack

- React and Vite for the frontend
- Node.js and Express for the API
- PostgreSQL with the `pg` driver
- bcrypt password hashing and JWT authentication
- Node's built-in test runner

## Run locally

Install Node.js 20.19+ (or Node.js 22+) and PostgreSQL 16+, or Docker Desktop. Run commands from the project root.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create environment files using the examples:

   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```

   On Windows PowerShell: `Copy-Item server/.env.example server/.env` and `Copy-Item client/.env.example client/.env`.

   Change `JWT_SECRET` to a long random value, for example using `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Never commit the real .env files.

3. Start PostgreSQL:

   ```bash
   docker compose up -d postgres
   ```

   Or create a database and user in an existing PostgreSQL installation and set `DATABASE_URL` (and `TEST_DATABASE_URL`, if testing). The Docker credentials in the examples are local development credentials only.

4. Create the tables and seed sample measurements:

   ```bash
   npm run db:setup
   npm run seed
   ```

   Demo login: `demo@sweety.test` / `SweetyDemo123!`. The seed inserts readings around the current date and previous month so all reports can be demonstrated. Run only against a development database.

5. In two separate terminals:

   ```bash
   npm run dev:server
   npm run dev:client
   ```

   Open http://localhost:5173 in the browser. The API runs at http://localhost:4000/api.

## Tests

```bash
npm test
npm run test:integration
npm run build
```

Unit tests cover value validation, dates, credentials and report periods, including leap years. Integration tests use a real PostgreSQL connection configured via `TEST_DATABASE_URL`. They create a randomly named temporary schema and remove it afterward; use a dedicated local test database. The integration tests verify password hashing, authentication, simultaneous duplicate inserts, correct report totals, pagination and user isolation.

## API

All reading and report endpoints require `Authorization: Bearer <token>`, returned by login.

| Method | Path (prefix /api) | Purpose |
| --- | --- | --- |
| POST | /auth/register | Register name, email and password |
| POST | /auth/login | Get a signed session token |
| GET | /auth/me | Current user and server's calendar date |
| GET | /readings?date=YYYY-MM-DD&page=1&limit=20 | List own readings (date optional) |
| POST | /readings | Create a reading |
| PUT | /readings/:id | Update own reading |
| DELETE | /readings/:id | Delete own reading |
| GET | /reports?date=YYYY-MM-DD | Daily, month-to-date, previous month and trend |

Example reading body:

```json
{"date":"2026-10-15","slot":"lunch","value":145}
```

Slot values: `morning`, `breakfast`, `lunch`, `dinner`. The backend validates each request; the UI displays clear error messages. PostgreSQL enforces the value range, allowed slots and unique (user, date, slot) combination. Because there are only four allowed slots, this constraint also prevents a fifth reading, including simultaneous requests. All queries that access readings use the authenticated user ID.

## Reports

For 15 October 2026:

- Daily: 15 October, including each reading and its slot.
- Month-to-date: 1–15 October, inclusive.
- Previous month: 1–30 September, inclusive.

Each summary returns count, highest, lowest and average. Averages are rounded to one decimal; empty reports show a message instead of zero-valued statistics.

## Demo walkthrough

1. Open the app and register a new account or log in with the seed credentials.
2. Select today's date. Add a reading to an empty slot.
3. Try saving another reading for the same slot, or enter 39 or 601. Confirm that the app displays the validation messages.
4. Edit the reading and observe the report numbers change; delete it and check the count.
5. Select a different date and review the daily, month-to-date and previous-month reports.
6. Log out and log in with a different account. The previous account's readings should not appear.

Capture screenshots of the dashboard and the reading editor or record this walkthrough after running the app locally. Use only demo data in screenshots.

## Notes

- I treated "monthly" as the whole previous calendar month, exactly as the assignment describes. Dates are stored as PostgreSQL DATE values, not timestamps, and validated using the configured application time zone (Asia/Kolkata by default).
- Four valid slots and the unique database key give a race-safe maximum of four readings. The extra application checks provide clearer messages when a day or slot is already full.
- The demo chart uses daily averages; gaps between dates are represented by proportional horizontal spacing. It does not diagnose or interpret blood glucose.
- This is a local assessment project. I chose a simple short-lived JWT in session storage. Before production, I would use HTTPS and secure HttpOnly cookies, add login rate limiting, focus trapping for dialogs, more UI tests, password reset, audit logging, and account-level time zone settings. I would also add a proper migration tool as the schema grows.
- Optional features included: pagination, month-to-date line chart, and Docker Compose for PostgreSQL. Redis, background jobs and doctor accounts are not included.

## Browser tests and screenshots

After database setup and seeding, install Playwright's Chromium browser and run:

```bash
npx playwright install chromium
npm run test:e2e
```

The browser test starts the API and Vite server (or reuses running local instances). It exercises registration, login, validation, editing and deletion using a new test account, and captures three actual screenshots using the seeded demo account in `docs/screenshots/`. GitHub Actions runs the unit, PostgreSQL integration, build and browser checks and uploads those screenshots as the `sweety-demo-screenshots` artifact. Download that artifact from the completed Actions run. Alternatively, follow the manual walkthrough above.

## Demo screenshots

Captured from the running application with the seeded demo data during the successful browser test.

![Sweety dashboard and reports](docs/demo/02-dashboard.png)

[Login screen](docs/demo/01-login.png) · [Add reading form](docs/demo/03-reading-form.png)

The unit tests, PostgreSQL integration tests, production build and browser tests passed in the [first CI run](https://github.com/uttu588554/Sweety-Kenpath-Assignment/actions/runs/51822160466).

## Hosted assessment demo

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Futtu588554%2FSweety-Kenpath-Assignment)

The included `render.yaml` provisions a free Node web service and private PostgreSQL database in Singapore. Express serves both the built React client and the API, and the start command initializes the database and seeds the sample account. Use fictional account details and sample readings only: this is a public assessment demo, not a production medical application. The demo account is shared. The free database expires after 30 days; the free web service can sleep when idle.

### Netlify + PostgreSQL (alternative deployment)

Use a free Netlify project connected to this repository and a PostgreSQL database (such as Neon). Import the repository at its root and allow Netlify to read `netlify.toml`. In Netlify's environment variables, set `DATABASE_URL` to the pooled PostgreSQL connection string for builds and functions; set `JWT_SECRET` to a unique random secret of at least 24 characters for functions. Keep both values out of the repository and client-side variables. The build seeds sample data and publishes the React app. The `/api/*` routes are served by the same Express application via a Netlify Function. Use fictional sample readings only: the shared demo is public.
