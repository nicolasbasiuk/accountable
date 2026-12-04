This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in a local SQLite database file, or in Postgres on Supabase, using SQLAlchemy Core with no raw SQL, and fills it with the sample data when the database is new. Alembic migrations make the tables on both, with psycopg as the Postgres driver. Supabase Auth signs people in: the frontend uses `@supabase/auth-js`, and the backend checks the token with PyJWT. The copilot's model comes from OpenRouter's chat API, called by the backend with Python's `urllib.request`; the model is whatever `OPENROUTER_MODEL` names.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

It runs in two ways. `npm run dev` runs locally on SQLite, with made-up teammates to sign in as, and never touches Supabase. `npm start` builds the app and runs it against Supabase, as Render does. Supabase (Postgres and Auth) and Render are in use.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together
- `npm start` builds the app and runs it against Supabase, with the settings in `.env`
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` resets the database to the sample data
- `npm run check` runs the checks below, then `npm test`, and fails if any fails. `npm run check:quick` leaves out the end-to-end tests
- `npm run format` fixes the formatting

The checks:

1. Prettier, and ESLint with the recommended rules of ESLint, typescript-eslint and React Hooks, for the frontend
2. ruff format and ruff check, with ruff's default rules, for the backend
3. tsc for the frontend
4. gitleaks across the repo, allowing only the git-ignored `.env`

A lefthook pre-commit hook, in `lefthook.yml`, formats the staged files, then runs ESLint and ruff check on them, tsc on the whole frontend and end-to-end tests, and gitleaks on what is staged. It leaves out the tests, so it stays quick.

CI is GitHub Actions, in `.github/workflows/ci.yml`. On every push to any branch, its one job, `check`, runs gitleaks on every commit first, then `npm run check:quick`. The end-to-end tests run only on your computer, in `npm run check`.

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.
