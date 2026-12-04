# Spec: Architecture

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Parts

Under `npm run dev` and the tests:

```
Browser (React) --/api--> Vite, localhost:5173 --> FastAPI, 127.0.0.1:8000 --> data/accountable.db
```

Under `npm start` and on Render:

```
Browser (React) --the built app and /api--> FastAPI --> Postgres on Supabase
        \--sign-in--> Supabase Auth   FastAPI --copilot--> OpenRouter
```

Under `npm run dev` FastAPI calls OpenRouter too, for the copilot only (R2). In the tests it calls a stand-in on the computer instead (K10).

The backend owns every rule: stage changes, lateness, timelines, the funnel, the dashboard's figures, search, names and who did what. It checks the sign-in token on every request and takes the user from it, never from anything else the request says. The frontend repeats only the pipeline totals, so they can change before the server answers, and the form's suggestions in D3.

| Part | Choice | Why |
|---|---|---|
| Backend | FastAPI, Pydantic, SQLAlchemy Core | `TECH_STACK.md` |
| Database | SQLite in a local file and in the tests, Postgres on Supabase under `npm start` and on Render, both through SQLAlchemy Core | The intent: tests and `npm run dev` stay offline and never touch Supabase |
| Sign-in | Supabase Auth, email and password; made-up teammates with a local file (U8) | The intent |
| Migrations | Alembic | One set of tables on SQLite and Postgres (R10) |
| Postgres driver | psycopg | Connects to Supabase's session pooler |
| Token check | PyJWT | Checks Supabase's signed token on every request |
| Sign-in in the browser | `@supabase/auth-js` | Only Supabase Auth's client, not the whole SDK |
| Hosting | One web service on Render's free plan: FastAPI serves the built app and the API | The intent |
| Server data in the frontend | TanStack Query | Refetching, and undoing a failed change |
| Pages | React Router | Addresses (G2) |
| Tables | TanStack Table | Search and sort, in the browser: a few hundred rows |
| Charts | Recharts | Line, bar and pipeline visuals. The funnel's ribbon isn't a standard chart, so it's a small drawing of its own |
| Pipeline | `@hello-pangea/dnd` | Made for boards, with the keyboard built in |
| Dialogs, menus, pickers, messages, the search box and the user menu | Base UI | Accessible, without a look of its own |
| Forms | React Hook Form | |
| Styling, icons, fonts | Tailwind CSS, Lucide, Fontsource | Fonts are packages, so they work offline |
| Copilot's model | OpenRouter's chat API, called by FastAPI. The tools are described in the instructions and requested as JSON in the model's answer, so any chat model works, with or without tool calling. The model is whatever `OPENROUTER_MODEL` names, with no default in the code | The intent. One JSON POST with Python's `urllib.request`, as `auth.py` does for Supabase's keys, so no new dependency |
| Colors | Tokens in `frontend/src/styles.css`, each with a light and a dark value | One place for colors, no new dependency, and nothing for either theme scattered through the screens |

Checked when they were chosen:

- **Drag and drop:** `@hello-pangea/dnd` 18 has had no release since February 2025. With React 19.3 in Chrome, dragging across columns that scroll on their own, dragging within one and moving by keyboard all worked. The test had no sidebar; beside a 208-pixel one at 1280 pixels, each column is about 160 wide. `@dnd-kit/core` is more popular, but its last release is older and it leaves more to write by hand.
- **Links between records:** Python 3.12 can turn on SQLite's foreign keys with `setconfig`, so keeping, unlinking and deleting (X1) happen in the database with no raw SQL. Postgres has them on already.

## Data

| Table | Columns |
|---|---|
| `users` | `id`, Supabase's id for the person, a made-up teammate's or Sample data's, `name`, `email`, blank for Sample data (U5, S5) |
| `organizations` | `id`, `name`, `website`, `industry`, `notes`, `created_by`, `updated_by` |
| `contacts` | `id`, `name`, `email`, `phone`, `job_title`, `status`, `organization_id` → set null, `created_by`, `updated_by` |
| `deals` | `id`, `name`, `organization_id` → set null, `contact_id` → set null, `stage`, `value`, `probability`, `close_date`, `position`, `created_by`, `updated_by` |
| `activities` | `id`, `type`, `description`, `happened_at`, `follow_up_on`, `done`, `contact_id` → cascade, `deal_id` → cascade, `deal_contact_id` → set null, `created_by`, `updated_by` |
| `stage_changes` | `id`, `deal_id` → cascade, `contact_id` → set null, `from_stage`, `to_stage`, `changed_at`, `created_by`, and for P8 `from_probability`, `from_close_date`, `from_position`, `from_status` (blank if the contact's status didn't change) |
| `app_info` | `key`, `value`; records that the sample data finished loading (R4) |

- The word after each arrow is what happens when the linked record is deleted. An activity has exactly one of `contact_id` and `deal_id`, which is where it was logged; `deal_contact_id` is the main contact A5 remembers.
- `created_by` and `updated_by` link to `users` (U6), and are blank only for records in a local file made before this change. A user is saved from their sign-in each time they use the app and never deleted, so a name stays on what they added.
- `value` and `probability` are whole numbers. Dates have no time zone. Times are stored in UTC.
- Stage changes have their own table because the funnel depends on them, so they mustn't be edited or deleted like activities.
- `position` is the order in a column. A move renumbers the whole column in the same transaction as everything in D4.
- The same tables, from the same migrations (R10), on SQLite and Postgres. On Postgres every table has row-level security on, with no rules (R11).

## API

JSON under `/api`. Every route needs a sign-in, sent as a token in the `Authorization` header, and answers 401 without a valid one, except `GET /health` and, with a local file only, the teammates' routes. An edit sends only the fields that changed. Invalid fields return 422 with a message for each, a missing record 404, and a move beside a card that has gone 409, after which the board reloads. A record, and each timeline entry, names who added it, and a record who last changed it (U6).

| Request | Does |
|---|---|
| `GET` and `POST /organizations`, `/contacts`, `/deals` | Lists with the table's columns; adds one |
| `GET`, `PATCH`, `DELETE /organizations/{id}`, and the same for contacts and deals | One record with its linked records and who added and last changed it; edits; deletes |
| `GET /organizations/{id}/timeline`, and the same for contacts and deals | Its timeline |
| `GET /organizations/{id}/deletion`, and the same for contacts and deals | The numbers in X1 |
| `GET /board` | The pipeline's cards in order |
| `POST /deals/{id}/move` | `{stage, before_id}`: moves it above that card, or to the end of the column if null. Returns the change of stage, if there was one |
| `POST /deals/{id}/undo` | `{stage_change_id}`: undoes that move (P8), or 409 if it isn't the deal's latest |
| `POST /activities`, `PATCH`, `DELETE /activities/{id}` | Logs, edits or marks done, deletes |
| `GET /dashboard` | Everything on the dashboard |
| `GET /search?q=` | Up to five organizations, contacts and deals whose name has the text, and how many of each there are (F2, F3) |
| `GET /me` | Who's signed in: name, initials and email (U5, U7) |
| `GET /config` | Today, the stages and their usual probabilities |
| `POST /copilot/chat` | `{messages}`: the conversation so far, at most 40. Always answers 200, with `{reply, change, problem}`: the copilot's answer and at most one proposed change (K4, K5), or a problem with its cause: no key or model, free limit, key refused, model refused, or no answer (K7, K8). Changes nothing |
| `POST /copilot/confirm` | `{kind, record_id, values}`: saves one proposed change as the person signed in, after checking it's one of K5's kinds and names one record. Returns the record changed |
| `GET /health` | Whether the server is ready, and nothing else |
| `GET /teammates`, `POST /teammates/{id}/sign-in` | With a local file only: the made-up teammates, and a sign-in as one (U8). Against Supabase they answer 404 |

Under `npm run dev`, `npm start` and the tests, the server listens on `127.0.0.1` only; on Render, on the port Render gives it. It refuses any host name other than `localhost`, `127.0.0.1` and, on Render, its own onrender.com address, allows no other site to call it, and takes changes only as JSON. The token travels in a header, never a cookie, so another site can't send a request as someone who's signed in. The browser holds only Supabase's address and the publishable key, which are public by design; the database's address and password stay on the server. FastAPI answers every address outside `/api` with the built app, so G2's addresses work on Render. Vite's address for opening files in an editor answers 404.
