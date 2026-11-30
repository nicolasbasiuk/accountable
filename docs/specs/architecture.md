# Spec: Architecture

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Parts

```
Browser (React) --/api--> Vite, localhost:5173 --> FastAPI, 127.0.0.1:8000 --> data/accountable.db
```

The backend owns every rule: stage changes, lateness, timelines, the funnel and the dashboard's figures. The frontend repeats only the pipeline totals, so they can change before the server answers, and the form's suggestions in D3.

| Part | Choice | Why |
|---|---|---|
| Backend | FastAPI, Pydantic, SQLAlchemy Core | `TECH_STACK.md` |
| Server data in the frontend | TanStack Query | Refetching, and undoing a failed change |
| Pages | React Router | Addresses (G2) |
| Tables | TanStack Table | Search and sort, in the browser: a few hundred rows |
| Charts | Recharts | Line, bar and pipeline visuals. The funnel's ribbon isn't a standard chart, so it's a small drawing of its own |
| Pipeline | `@hello-pangea/dnd` | Made for boards, with the keyboard built in |
| Dialogs, menus, pickers, messages | Base UI | Accessible, without a look of its own |
| Forms | React Hook Form | |
| Styling, icons, fonts | Tailwind CSS, Lucide, Fontsource | Fonts are packages, so they work offline |
| Colors | Tokens in `frontend/src/styles.css`, each with a light and a dark value | One place for colors, no new dependency, and nothing for either mode scattered through the screens |

Checked when they were chosen:

- **Drag and drop:** `@hello-pangea/dnd` 18 has had no release since February 2025. With React 19.3 in Chrome, dragging across columns that scroll on their own, dragging within one and moving by keyboard all worked. The test had no sidebar; beside a 208-pixel one at 1280 pixels, each column is about 160 wide. `@dnd-kit/core` is more popular, but its last release is older and it leaves more to write by hand.
- **Links between records:** Python 3.12 can turn on SQLite's foreign keys with `setconfig`, so keeping, unlinking and deleting (X1) happen in the database with no raw SQL.

## Data

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `website`, `industry`, `notes` |
| `contacts` | `id`, `name`, `email`, `phone`, `job_title`, `status`, `organization_id` → set null |
| `deals` | `id`, `name`, `organization_id` → set null, `contact_id` → set null, `stage`, `value`, `probability`, `close_date`, `position` |
| `activities` | `id`, `type`, `description`, `happened_at`, `follow_up_on`, `done`, `contact_id` → cascade, `deal_id` → cascade, `deal_contact_id` → set null |
| `stage_changes` | `id`, `deal_id` → cascade, `contact_id` → set null, `from_stage`, `to_stage`, `changed_at`, and for P8 `from_probability`, `from_close_date`, `from_position`, `from_status` (blank if the contact's status didn't change) |
| `app_info` | `key`, `value`; records that the sample data finished loading (R4) |

- The word after each arrow is what happens when the linked record is deleted. An activity has exactly one of `contact_id` and `deal_id`, which is where it was logged; `deal_contact_id` is the main contact A5 remembers.
- `value` and `probability` are whole numbers. Dates have no time zone. Times are stored in UTC.
- Stage changes have their own table because the funnel depends on them, so they mustn't be edited or deleted like activities.
- `position` is the order in a column. A move renumbers the whole column in the same transaction as everything in D4.
- Column types are portable, for the later move to Supabase's Postgres.

## API

JSON under `/api`. An edit sends only the fields that changed. Invalid fields return 422 with a message for each, a missing record 404, and a move beside a card that has gone 409, after which the board reloads.

| Request | Does |
|---|---|
| `GET` and `POST /organizations`, `/contacts`, `/deals` | Lists with the table's columns; adds one |
| `GET`, `PATCH`, `DELETE /organizations/{id}`, and the same for contacts and deals | One record with its linked records; edits; deletes |
| `GET /organizations/{id}/timeline`, and the same for contacts and deals | Its timeline |
| `GET /organizations/{id}/deletion`, and the same for contacts and deals | The numbers in X1 |
| `GET /board` | The pipeline's cards in order |
| `POST /deals/{id}/move` | `{stage, before_id}`: moves it above that card, or to the end of the column if null. Returns the change of stage, if there was one |
| `POST /deals/{id}/undo` | `{stage_change_id}`: undoes that move (P8), or 409 if it isn't the deal's latest |
| `POST /activities`, `PATCH`, `DELETE /activities/{id}` | Logs, edits or marks done, deletes |
| `GET /dashboard` | Everything on the dashboard |
| `GET /config` | Today, the stages and their usual probabilities |
| `GET /health` | Whether the server is ready |

There's no sign-in, so the server listens on `127.0.0.1` only, refuses any host name other than `localhost` and `127.0.0.1`, allows no other site to call it, and takes changes only as JSON. Vite's address for opening files in an editor answers 404.
