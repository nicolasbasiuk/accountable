# Spec: Running and data

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| The sample data's dates get old | Fine: `npm run seed` renews them in a local file. On Supabase they stay as they were loaded, since from then on it's the team's own data |
| Who added the sample data | "Sample data", shown where a person's name would be (S5), in a local file and on Supabase alike |
| `/health` while signed out | It answers, saying only whether the server is ready, because `npm run dev`, `npm start` and Render's health check ask before anyone signs in |
| Render's region | The one nearest the Supabase project, since every query crosses between the two. It can't change once the service exists |

## Two ways to run it

| | `npm run dev`, and the tests | `npm start`, and Render |
|---|---|---|
| Data | A local SQLite file | Postgres on Supabase |
| Sign-in | As a made-up teammate, with no password (U8) | Email and password, through Supabase Auth (U2) |
| Frontend | Vite, showing each code change at once | Built, and served by FastAPI with the API |
| Address | `http://localhost:5173` | `http://localhost:8080`, or the onrender.com address |
| Internet | Only for the first install, and for the copilot | Always |
| `.env` | Only `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` | The three settings, and those two |

## Requirements

- **R1** `npm run dev` starts everything on Mac, Linux and Windows, given Node.js 24 or later and uv. If packages are missing or out of date it installs them first, saying so. It then prints the address to open, `http://localhost:5173`. It uses the local file (R4) and never touches Supabase, even when `.env` has the settings. From `.env` it reads only `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`, for the copilot (K9).
- **R2** Under `npm run dev`, once installed, the app makes no request outside the computer, except the copilot's to OpenRouter when someone sends it a message. Fonts and icons come with it, and everything but the copilot works with no internet connection.
- **R3** If a port is taken, or either half stops, `npm run dev` says which and stops both. Ctrl+C stops both.
- **R4** The local data is one file, `data/accountable.db`, which Git ignores. If it doesn't exist it's created with the sample data. If loading is interrupted, the next start loads it again from the beginning. Deleting every record doesn't bring the sample data back. A file made before a later change is brought up to date by the migrations (R10) when the app starts.
- **R5** `npm run seed` saves a copy as `data/backups/accountable-2026-11-24-153012.db`, asks for confirmation, then replaces everything with the sample data. It works whether or not the app is running. Answering no changes nothing but leaves the copy. It only ever changes the local file, never Supabase.
- **R6** `npm run seed -- --yes` and `npm run seed --yes` both skip the question. With no one to ask and no flag, it changes nothing and fails.
- **R7** Tests use their own database files and ports, so they can run while the app does. They sign in as the made-up teammates (U8), never read `.env` and never touch Supabase or OpenRouter (K10), so they need no internet and CI needs no secrets.
- **R8** `npm start` runs the app on this computer the way Render does. It reads the three settings from `.env` and, if any is missing or empty, names it and stops. It reads `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` too, but starts without them, and the copilot says what's missing (K7). It installs what's missing, builds the frontend, then starts FastAPI on `127.0.0.1:8080`, which runs the migrations (R10) against Supabase, loads the sample data if the database is new, and serves the built app and the API from one address. Then it prints `http://localhost:8080`. If the port is taken or Supabase can't be reached, it says so and stops. Ctrl+C stops it. Its migrations and changes go to the team's real database.
- **R9** `render.yaml` describes Accountable as one web service on Render's free plan, in the region nearest the Supabase project. Render builds it the way `npm start` does and starts the same server on the port Render gives it, which runs the migrations before it answers. It sets `PYTHON_VERSION` to a 3.12 release and `TZ` to `Europe/Warsaw` (G8), and lists the three settings, `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` with no values, to be entered in Render. Its health check is `/api/health`. Render deploys `main` each time CI passes on it, and the app answers at its onrender.com address over HTTPS.
- **R10** The tables are made and changed by numbered migrations, the same on SQLite and Postgres, which run each time the app starts, before it answers. A migration that fails leaves the database as it was, and the app doesn't start. The sample data loads after them, and only into a new database (R4).
- **R11** Supabase is set up by hand, in its dashboard: a project, sign-ups turned off, and one user for each person, with an email and a password. Every table has row-level security turned on with no rules, so Supabase's Data API, which anyone holding the publishable key can call, can neither read nor change any of them. The app connects through the session pooler as the tables' owner, which row-level security doesn't hold back.

## Sample data

- **S1** A small IT services firm's data, with dates set relative to the day it's loaded and the same result each time on the same day.

| Record | Amount | Make-up |
|---|---|---|
| Organizations | 24 | At least 8 industries |
| Contacts | 60 | About 25 leads, 15 qualified, 20 customers |
| Deals | 96 | 44 open (16 New, 12 Qualified, 9 Proposal, 7 Negotiation), 34 won, 18 lost; $5,000 to $150,000 |
| Activities | About 220 | 25 follow-ups not done: 6 overdue, 10 due within 14 days, 9 later |

- **S2** Every one of the last 12 months has a won deal, 4 open deals are late, and the other open deals close over the next 4 months. The Won and Lost columns both have cards.
- **S3** It's consistent: deals took one to four months, their changes of stage run in order up to the current stage, main contacts work at the deal's organization, and the main contact of a won deal is a customer.
- **S4** All people and companies are invented, the teammates included, with `.example` addresses and 555-01 phone numbers.
- **S5** Everything in the sample data was added, and last changed, by "Sample data", which shows where a person's name would be (U6). So none of it shows "Last changed by" until someone changes it. The made-up teammates for `npm run dev` and the tests (U8) are Alice Moreau, Ben Carter and Joanna Wright, with emails such as `alice.moreau@accountable.example`, and their names come from those emails, as everyone's do (U5). They add nothing to the sample data, and don't exist on Supabase.

## Commands and settings

- The scripts are Node and Python only, with no shell commands, so they're the same on Windows. The one behind `npm run dev` uses nothing that has to be installed first.
- The backup in R5 uses SQLite's own backup, and the reset is one transaction, so both are safe while the app runs.
- `npm run check` runs Prettier and ESLint on the frontend, ruff format and ruff check on the backend, tsc, gitleaks, then `npm test`. All of them run, even if one fails, and it says which failed. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting. None of them reads `.env`, so they never touch Supabase or OpenRouter, with or without the settings there.
- Each commit runs the pre-commit hook in `lefthook.yml`: Prettier and ruff format on the staged files, which stay staged, then ESLint, ruff check, tsc and gitleaks. Any failure stops the commit. It leaves out the tests. The first install sets the hook up, because `--ignore-scripts` stops lefthook doing it itself.
- CI, in `.github/workflows/ci.yml`, runs on every push to any branch. Its one job, `check`, runs gitleaks on every commit in the history, so a secret that a later commit removed still fails it, and stops there if it finds one. Then it installs Node and uv and runs `npm run check:quick`. It uses no secrets.
- `.env` holds `DATABASE_URL`, the session pooler's connection string from Supabase, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, and only `npm start` reads them. It can also hold `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`, for the copilot (K9), which `npm run dev` and `npm start` both read. Git ignores it, and gitleaks allows that file and nothing else. `.env.example` lists all five names with no values. On Render the same five are entered in its dashboard. Changing `OPENROUTER_MODEL` there, or in `.env`, and deploying or starting again switches the copilot to that model.
- `ACCOUNTABLE_DB` sets the local database file, `ACCOUNTABLE_TODAY` fixes today's date, and the ports can be set too, `npm start`'s included. Tests use these; nobody else needs them.
