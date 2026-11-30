# Plan: sign-in, search and a user menu

How to build what `docs/changes/multi-user/intent.md` asks for. `docs/spec.md` and the area files in `docs/specs/` already describe the result, and codes such as U6 are their requirements. The brand skill applies to all UI work. If building shows that the spec is wrong, stop and ask.

The idea: `DATABASE_URL` decides everything. When it's set, the app uses Postgres on Supabase and Supabase's sign-in. When it isn't, the app uses the local SQLite file and the made-up teammates. Only `npm start` reads `.env`. Every other command removes the three settings from its environment, so `npm run dev` and the tests can't reach Supabase even by accident.

## Files that change

### New dependencies

| Package | Part | The case for it |
|---|---|---|
| `alembic` | 1 | R10 needs numbered migrations that work on SQLite and Postgres. Alembic is SQLAlchemy's own tool for this. Its batch mode gets around the limits of SQLite's `ALTER TABLE`, which hand-written migrations would have to work around themselves |
| `psycopg[binary]` | 1 | SQLAlchemy needs a driver to talk to Postgres. psycopg 3 is the maintained one, and its wheels need no compiler on Render |
| `pyjwt[crypto]` | 1, for 2 | Checks the signature on Supabase's tokens against its published keys (JWKS). Hand-written ES256 checks would be crypto code of our own |
| `@supabase/auth-js` | 2 | The browser half of Supabase Auth: signing in, keeping and renewing the session, and sharing it across tabs. It's the auth part of `supabase-js`, without the Data API client the app must never use |

Not added: `supabase-py`, because the backend only needs Supabase's keys. `dotenv`, because Node has `process.loadEnvFile`. `httpx` at run time, because PyJWT fetches the keys with `urllib`.

### Part 1. Data (backend)

| File | Change |
|---|---|
| `pyproject.toml`, `uv.lock` | All three backend dependencies above, including Part 2's `pyjwt[crypto]` |
| `backend/accountable/settings.py` | Every setting read from the environment: `database_url()` (`DATABASE_URL`, with `postgresql://` turned into `postgresql+psycopg://`, otherwise the local file), `uses_supabase()`, `supabase_url()`, `supabase_publishable_key()`, `render_host()` (`RENDER_EXTERNAL_HOSTNAME`). `check()` names any setting that's missing or empty. On Render (`RENDER` set) it also refuses to start without Supabase, so the teammates' sign-in can never be on the internet |
| `backend/accountable/db.py` | Builds the engine from `database_url()`. Foreign keys, `IMMEDIATE` and `AUTOINCREMENT` apply only on SQLite. On Postgres: `pool_pre_ping` and a small pool (3, plus 2 extra), because the pooler limits connections. There, `write()` takes a transaction-level advisory lock (`func.pg_advisory_xact_lock`), so writes from `npm start` and from Render can't mix either. `create_tables()` now runs the migrations. `copy()` stays SQLite only |
| `backend/accountable/tables.py` | A `users` table (`id` as text, `name`, `email`). `created_by` and `updated_by` on organizations, contacts, deals and activities, and `created_by` on stage changes. All of them link to `users` and may be blank (U6) |
| `backend/accountable/migrations/__init__.py` (new) | `upgrade()` runs Alembic from code, with no `alembic.ini`. A file made before this change has tables but no `alembic_version`, so it's marked as being at 0001 first (R4). On SQLite, the migrations run with foreign keys off: dropping a table while they're on would unlink records. On Postgres, they take the same advisory lock as `write()`. Everything runs in one transaction (R10) |
| `backend/accountable/migrations/env.py`, `script.py.mako` (new) | Alembic's setup, with `render_as_batch` on SQLite |
| `backend/accountable/migrations/versions/0001_first_tables.py` (new) | The MVP's six tables, exactly as `create_all` made them |
| `backend/accountable/migrations/versions/0002_users.py` (new) | `users` and the new columns. On Postgres only, it turns on row-level security for every table, `alembic_version` included (R11). SQLAlchemy has no way to express this, so it's the one statement in the app written as SQL |
| `backend/accountable/seeding.py` | `prepare_database()` runs the migrations, then loads the sample data. `_load` keeps `users` and saves the Sample data user, `SAMPLE_DATA = "sample-data"` with no email (S5). On Postgres, it moves each id sequence past the loaded ids |
| `backend/accountable/sample_data.py` | Every row is added and last changed by `SAMPLE_DATA` (S5) |
| `backend/seed.py` | If `DATABASE_URL` is set, it refuses and changes nothing (R5) |
| `backend/tests/test_migrations.py`, `test_settings.py` (new); `test_seeding.py`, `test_sample_data.py`, `test_seed_command.py` | Under Proof |

### Part 2. Sign-in (backend, frontend, end-to-end support)

| File | Change |
|---|---|
| `backend/accountable/auth.py` (new) | `current_user` is a FastAPI dependency. It reads `Authorization: Bearer`, checks the token, saves the person (U5) and returns `User(id, name, email)`. Against Supabase, PyJWT checks it with the keys at `{SUPABASE_URL}/auth/v1/.well-known/jwks.json`, which are cached. It accepts only ES256 and RS256, and requires audience `authenticated`, issuer `{SUPABASE_URL}/auth/v1`, an expiry, `sub` and `email`. With a local file it accepts only `teammate:<id>` for one of the three teammates. Anything else raises `SignedOut` |
| `backend/accountable/users.py` (new) | `name_from_email` and `initials` (U5). `remember(user)` adds or updates the person in `users` inside `db.write()`, only when this process hasn't seen that id and email before. Also the three teammates (S5) |
| `backend/accountable/routes/users.py` (new) | `GET /me`. `GET /teammates` and `POST /teammates/{id}/sign-in`, which takes an empty JSON body like every POST. Against Supabase, both teammates' routes answer 404 (U8) |
| `backend/accountable/routes/general.py`, `routes/health.py` (new) | `/health` moves to its own router, which needs no sign-in |
| `backend/accountable/errors.py` | `SignedOut`, which answers 401 "Sign in to continue." |
| `backend/accountable/main.py` | Every router except health and the teammates' gets `current_user`. At start it runs `settings.check()` and fetches Supabase's keys, with a plain message if either fails. Host names: `render_host()` is allowed only against Supabase. `Cache-Control: no-store` on everything under `/api`. `serve_built_app()`: when `frontend/dist` exists, it serves `/assets` as files, and every other address outside `/api` gets `index.html`. Against Supabase, that page has a `<script type="application/json" id="sign-in">` added before `</head>`, with Supabase's address and the publishable key, escaped |
| `backend/tests/conftest.py` | Migrates one template database per run and copies it for each test, so the migrations don't slow every test down. `api` is signed in as Alice. Adds `api.as_user(...)`, a signed-out client, and a Supabase fixture. That fixture points `DATABASE_URL` at the test's own SQLite file, uses a made-up `SUPABASE_URL`, and serves a key pair made in the test in place of Supabase's keys. Refuses to start if `DATABASE_URL` is set from outside (R7) |
| `backend/tests/test_sign_in.py`, `test_users.py`, `test_serving.py` (new); `test_api_safety.py` | Under Proof |
| `frontend/package.json`, `package-lock.json` | `@supabase/auth-js` |
| `frontend/src/auth/settings.ts` (new) | Reads the `sign-in` script from the page. With no script, it's the teammates' sign-in |
| `frontend/src/auth/session.ts` (new) | The one place that knows how you're signed in: `useSession()`, `token()`, `signIn`, `signOut()` and `ended()`. Against Supabase, the auth client keeps the session, renews it and shares it across tabs, and it's created only in that case. With a local file, the token is kept in `localStorage` and shared through the `storage` event |
| `frontend/src/auth/queries.ts` (new) | `meQuery`, `teammatesQuery` |
| `frontend/src/auth/SignInScreen.tsx` (new) | The sign-in screen (U1, U2, U8, Screens) |
| `frontend/src/auth/SignedIn.tsx` (new) | Shows the sign-in screen until you're signed in, then the app. When the session ends, it clears the query cache and the messages (U4) |
| `frontend/src/shared/client.ts` | Sends the token with every request. A 401 becomes the new kind `signedOut` and calls `ended()` |
| `frontend/src/shared/queryClient.ts` | Never retries a 401. Fixes the comment that says the server is on this computer |
| `frontend/src/shared/messageStore.ts` | `closeAllMessages()` |
| `frontend/src/auth/session.test.ts`, `SignInScreen.test.tsx` (new); `src/shared/client.test.ts` | Under Proof |
| `e2e/support.ts` | An automatic fixture signs in as Alice before the page loads, and a `signedOut` option turns it off. Adds `signInAs(page, name, apiPort?)`. `api()` sends the token. `CONSOLE.signedOut` matches a 401. `search()` looks only inside `main`, because the top bar will have a search box too |
| `e2e/users.spec.ts` (new); `e2e/start.spec.ts` | Under Proof. In `start.spec.ts`, the "when the server stops" group signs in on its own ports |

### Part 3. Who added it (backend and frontend)

| File | Change |
|---|---|
| `backend/accountable/organizations.py`, `contacts.py`, `deals.py`, `activities.py` | `add(values, by)` and `edit(id, values, by)` set `created_by` and `updated_by`. `get()` returns both, as `{id, name}` or null |
| `backend/accountable/pipeline.py` | `move`, `undo` and `change_stage` take `by`. It becomes the moved deal's `updated_by`, the change of stage's `created_by`, and the contact's `updated_by` when C4 makes them a customer or P8 puts their status back. `_number` never touches `updated_by`, so the other cards in a column that's renumbered aren't changed by anyone |
| `backend/accountable/timelines.py` | Each entry gets `by`, joined from `users`: who added the activity, or who made the move. Follow-ups and Recent activity get it from the same functions |
| `backend/accountable/routes/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `pipeline.py` | Each change passes `current_user` on |
| `backend/tests/test_who.py` (new) | Under Proof |
| `frontend/src/organizations/queries.ts`, `contacts/queries.ts`, `deals/queries.ts`, `timeline/queries.ts` | The new fields |
| `frontend/src/shared/AddedBy.tsx` (new) | Shows "Added by Anna Kowalska", and "Last changed by Ben Carter" when that was someone else. Shows nothing for a record from before this change |
| `frontend/src/organizations/OrganizationPage.tsx`, `contacts/ContactPage.tsx`, `deals/DealPage.tsx` | `AddedBy` under the details (O2, C2, D7) |
| `frontend/src/timeline/entries.tsx` | `EntryBy` |
| `frontend/src/timeline/Timeline.tsx`, `dashboard/FollowUps.tsx`, `dashboard/RecentActivity.tsx` | Every entry names who added it or made the move (U6, B5, B6) |
| `frontend/src/shared/AddedBy.test.tsx` (new), `src/timeline/Timeline.test.tsx`, `e2e/added-by.spec.ts` (new) | Under Proof |

### Part 4. Search (backend and frontend)

| File | Change |
|---|---|
| `backend/accountable/search.py` (new) | Reads the id, name and detail of every organization, contact and deal in one read. Then it matches with Python's `casefold()`, sorts (names that start with the text first, then the rest, each in name order, then by id), and counts. It matches in Python because that's the same on both databases and covers every letter. SQLite's `lower()` and `LIKE` only know A to Z, and Postgres's `lower()` and sort order depend on the database's locale. It also makes `%` and `_` plain characters, and it's quick at the spec's size: a few hundred of each (F2, F3) |
| `backend/accountable/routes/search.py` (new) | `GET /search?q=` returns `{organizations, contacts, deals}`, each as `{count, results}` |
| `backend/tests/test_search.py` (new) | Under Proof |
| `frontend/src/search/SearchBox.tsx` (new) | Base UI's Autocomplete, in groups. Each text is its own query, with no placeholder data, so a result only ever shows for the latest text. Has the "Show all in Contacts" links, Ctrl+K and ⌘K (except while a dialog is open), and Escape twice (F1 to F5, Screens) |
| `frontend/src/search/queries.ts` (new) | `searchQuery(text)` and the types |
| `frontend/src/search/SearchBox.test.tsx` (new), `e2e/search.spec.ts` (new) | Under Proof |

### Part 5. The menu and the theme (frontend)

| File | Change |
|---|---|
| `frontend/src/mode.ts` | The choices are Light, Dark and System, under the same key, so a Dark chosen before this change stays dark. System follows `prefers-color-scheme` and its `change` event. `followTheme()` follows other tabs and the device, in place of `followOtherTabs()` (G10) |
| `frontend/index.html` | The early script handles System too, so a dark device never flashes light |
| `frontend/src/menu/UserMenu.tsx` (new) | Base UI's Menu under the initials: your name and email, Theme as a group of three choices, and Sign out (U7, Screens) |
| `frontend/src/mode.test.ts`, `src/menu/UserMenu.test.tsx` (new) | Under Proof |
| `e2e/mode.spec.ts`; `e2e/menu.spec.ts` (new) | Under Proof. The switch's tests become the menu's |

### Part 6. The frame (frontend)

| File | Change |
|---|---|
| `frontend/src/main.tsx` | Wraps the router in `SignedIn`. Calls `followTheme()` in place of `followOtherTabs()` |
| `frontend/src/Frame.tsx` | The top bar: it stays in place, in the page's color with no line under it, with the search box on the left and the initials on the right (G1, Look). The Dark mode switch goes |
| `frontend/src/shared/panels.tsx` | A page that fills the window, such as the pipeline, is now the window's height minus the top bar |
| `frontend/src/styles.css` | Only if the top bar needs a token that's missing |
| `e2e/quality.spec.ts` | Under Proof |

### Part 7. Running and deploying

| File | Change |
|---|---|
| `package.json` | `start` and `build` scripts |
| `scripts/lib.mjs` | `withoutSupabase(env)` returns the environment without the three settings, for every command except `npm start`. Adds `build()`. `startBackend` takes a host |
| `scripts/dev.mjs`, `scripts/test.mjs`, `scripts/seed.mjs` | Use `withoutSupabase` (R1, R5, R7) |
| `scripts/build.mjs` (new) | Installs what's missing, then builds the frontend into `frontend/dist`. Render's build runs this too |
| `scripts/start.mjs` (new) | R8. Reads `.env` with `process.loadEnvFile`, which doesn't override a setting that's already in the environment. Names a missing or empty setting and stops before building. Checks the port (8080, or `ACCOUNTABLE_START_PORT`), builds, then starts FastAPI on `127.0.0.1` with the settings. If the server stops while starting, it points to the server's own message above. When the server is ready, it prints `http://localhost:8080`. Ctrl+C stops it |
| `render.yaml` (new) | R9. One web service on the free plan, `runtime: python`, in the region nearest the Supabase project. `buildCommand: node scripts/build.mjs`. `startCommand: uv run --no-sync uvicorn accountable.main:app --app-dir backend --host 0.0.0.0 --port $PORT`. `healthCheckPath: /api/health`, `autoDeployTrigger: checksPass`. `PYTHON_VERSION` is a 3.12 release and `TZ` is `Europe/Warsaw`. The three settings are listed with `sync: false`, so they're entered in Render |
| `.env.example` (new) | The three names, with no values |
| `e2e/commands.spec.ts` | Under Proof |

### Part 8. Docs and harness

| File | Change |
|---|---|
| `docs/STATUS.md` | At the end of each phase: what's done, and how to run `npm start` |
| `docs/TECH_STACK.md` | Supabase and Render are in use now, plus migrations and the two ways to run the app |
| `docs/specs/architecture.md` | The libraries chosen here, in the Parts table |
| `AGENTS.md` | `npm start` changes the team's real database, so never run it in a test or a check |
| `.claude/agents/ui-check.md` | Sign in as a teammate from the list. The theme is in the menu under the initials. Check the sign-in screen, the open menu and the search results too |

### Where the parts meet

Each file has one owner, and only the owner edits it. The owner adds the other parts' pieces once they exist:

| File | Owner | What the owner adds for others |
|---|---|---|
| `pyproject.toml`, `uv.lock` | 1 | Phase 1: `pyjwt[crypto]` for Part 2 |
| `backend/accountable/main.py` | 2 | Phase 2: includes Part 4's `routes/search.router` |
| `backend/tests/conftest.py` | 2 | Phase 1: `api.as_user()` for Part 3 |
| `e2e/support.ts` | 2 | Phase 1: `signInAs` for Parts 3 and 5. Phase 3: removes `modeSwitch`, which only `mode.spec.ts` uses |
| `frontend/src/main.tsx`, `Frame.tsx` | 6 | Phase 1: `SignedIn` from Part 2. Phase 2: `SearchBox` from Part 4. Phase 3: `UserMenu` and `followTheme()` from Part 5 |

What each part uses from another: Part 1's `settings`, tables and `db.create_tables()`. Part 2's `current_user`, `User`, `meQuery`, `signOut()` and `SignedIn`. Part 4's `SearchBox` and router. Part 5's `UserMenu` and `followTheme()`. These names are fixed here, so the parts can be built at the same time.

Not changed: `.github/workflows/ci.yml` (still `check:quick`, with no secrets), `lefthook.yml`, `.gitleaks.toml` (the built files never hold the settings), `vite.config.ts`, `routes.tsx`, the tables' pages, `dashboard.py` (it gets `by` through `timelines.py`), `README.md`, and `docs/spec.md` with its area files, which already describe this change.

## Order of work

Four phases. Each one ends with `npm run check` passing and the app starting. A phase starts only when the one before is done. Within a phase, parts with no arrow between them can be built at the same time. Nobody commits but the user.

### 1. Sign-in and the database

1. **Part 1 first**, because everything else builds on its tables and settings. Write 0001, and test it against today's `create_all` before `tables.py` changes. Then make the changes to `tables.py`, write 0002 and change the sample data. Every existing test must still pass unchanged.
2. **Then Parts 2, 3, 6 and 7 together.**
   - Part 2's backend comes first within the part, so the rest of the backend can sign in. The only existing test that changes is the POST count in `test_every_post_needs_a_body`, which goes from 6 to 7 for the new sign-in route. Then the frontend and `e2e/support.ts`, after which every existing end-to-end test passes signed in.
   - Part 3 builds against `current_user` as named above, then fills in its frontend.
   - Part 6 builds the empty top bar and the page heights, then wraps the app in `SignedIn` once it exists. The dashboard must still show its figures, both charts and the top of the funnel at 1440 by 900.
   - Part 7 needs `serve_built_app()` and `settings.check()` before `npm start` can run.
3. **The user sets up Supabase** (R11): a project, sign-ups off, one user for each person, and JWT signing keys turned on (not the old shared secret). Then they fill in `.env`. The `.env` guard stops agents from writing it.
4. Run `npm start` against Supabase, and go through the Supabase checks under By hand.

**Done when:** `npm run check` passes, and criteria 2, 3 and 6 are met by hand on `npm run dev` and `npm start`.

### 2. Search

1. Part 4: first the backend and its tests, then the frontend.
2. Part 2 includes the router in `main.py`, and Part 6 puts `SearchBox` in the top bar.
3. Check Base UI's Autocomplete against F5 early: Escape first closes the list and then empties the box, and the Show all links can be reached with the arrows. Anything it does differently is handled in `SearchBox.tsx`.

**Done when:** `npm run check` passes, and criterion 4 is met on `npm run dev` and `npm start`.

### 3. The user menu

1. Part 5: `mode.ts` and `index.html`, then `UserMenu`.
2. Part 6 puts `UserMenu` in the top bar, removes the switch, and calls `followTheme()`. Part 2 removes `modeSwitch` from `support.ts`.

**Done when:** `npm run check` passes, and criterion 5 is met, with System following the device as it changes.

### 4. Deploy and wrap-up

1. The user creates the Render service from `render.yaml` on this branch and enters the three settings in Render. Then go through the Render checks under By hand.
2. Part 8's docs, then ui-check on every page in both themes.
3. Time the unit tests, then run `npm run check` with the settings in `.env` and again without them.

**Done when:** success criteria 1 to 6 are met.

## Risks

The riskiest steps are Part 1's first migration of an existing local file and the first start against Supabase. Neither the tests nor CI ever run Postgres.

| Risk | What it would break | What we do |
|---|---|---|
| Something works on SQLite but not on Postgres: the id sequences after loading the sample data with fixed ids, the advisory lock, row-level security, sort order | `npm start` and Render, which the tests never run | The sequences are moved after loading. A test checks the Postgres SQL of the migrations, made offline. The Supabase checks under By hand, at the end of phase 1 |
| A table recreated on SQLite while foreign keys are on unlinks or deletes records | People's local data (R4) | Migrations run with foreign keys off. A test migrates a full MVP file and checks every record and link is still there |
| The migrations and `tables.py` drift apart | A database that isn't what the code expects | A test compares the migrated schema with `tables.py` |
| The teammates' sign-in ends up on the internet, if `DATABASE_URL` is missing on Render | Anyone could sign in | `settings.check()` refuses to start on Render without Supabase. Render's host name is allowed only against Supabase |
| A token that shouldn't pass does: algorithm confusion, the wrong issuer or audience, or a teammate's token against Supabase | U1, U8 | Algorithms, issuer and audience are fixed. Tests in `test_sign_in.py` for each case |
| The Supabase project still signs tokens with the old shared secret, which isn't one of the three settings | No one can sign in | R11's setup turns on JWT signing keys. The start fails with a plain message if Supabase publishes no keys |
| A setting leaks: the publishable key in `frontend/dist` flagged by gitleaks, `DATABASE_URL` in an error, `.env` read by a test | Criterion 1, R7 | The settings are added to the page when it's served, never built into the files. The 500 answer never has details. `withoutSupabase` in every command except `npm start`. `conftest.py` refuses a `DATABASE_URL` set from outside |
| Signing out leaves data behind: the query cache, messages, the browser's cache | U4 | The cache and messages are cleared, and API answers have `no-store`. `menu.spec.ts` test 3 |
| Two people's first requests at once both try to add the same user | A 500 | `remember()` runs inside `write()`, which is locked, in-process and on Postgres |
| A place that changes a record forgets `updated_by`, or a renumbered card gets someone else's name. This is "one of a set handled" (`AGENTS.md`) | U6 | The full list is in Part 3's table. A `test_who.py` test is parametrized over every change in U6. `AddedBy` is used on all three pages, and `EntryBy` in all three timelines |
| The top bar changes the layout: the pipeline's height, and the dashboard no longer fitting at 1440 by 900 | P1, the existing size tests in `quality.spec.ts` | Part 6, phase 1. The layout is fixed, never the test |
| Existing end-to-end tests fail from signing in: two search boxes, 401s in the console, servers on other ports | `npm test` | The sign-in fixture, `search()` looking only inside `main`, `CONSOLE.signedOut`, `signInAs` with a port |
| Unit tests slow down: Alembic running for every test, keys made for every test | Every unit test under a second | A template database copied for each test, a key pair made once per run, and Supabase's keys never fetched. Timed in phase 4 |
| Render's Python runtime has no Node 24 or uv, or its health check uses a host name the app refuses | The deploy | Checked on the first deploy. If Node is missing, use `runtime: node` and let uv install Python 3.12. If the health check is refused, let `/api/health` through for any host, since it tells nothing |
| Supabase's session pooler limits connections, and drops ones that sit idle while Render sleeps | Errors after waking, or with `npm start` and Render both running | A small pool and `pool_pre_ping` |
| Render's deploy keeps the old version serving while the new one migrates | Errors during a deploy | Migrations only add, so the old version keeps working. 0002 only adds a table and columns that may be blank |
| A free Supabase project pauses after a week without use | `npm start` and Render can't reach it | The start message says the database can't be reached. Restoring it is in `docs/STATUS.md` |
| Search done in Python reads every name on each keystroke | Speed, if the data grows well past the spec's size | Fine at a few hundred of each. If it grows, move matching into SQL with a folded name column |

What this could break today: every screen and route, which are now behind sign-in; people's local files, through the migrations; and the time `npm test` takes.

Decided against:

- **Asking Supabase about every token** (`/auth/v1/user`): a network call on every request, and the tests can't do it offline. Checking the signature locally also signs out a removed person within the hour (U3).
- **Building the settings into the frontend:** it would put the key in `frontend/dist`, where gitleaks looks, and tie a build to one project.
- **Signed teammates' tokens:** with a local file, anyone on this computer can sign in as a teammate by design. Other sites can't reach the API anyway, because of CORS, the host check and JSON-only requests. The token is `teammate:<id>`, which the server refuses against Supabase.
- **Searching in SQL** with `lower()` or `ILIKE`: it doesn't give the same results on SQLite and Postgres (F2). **A folded name column:** another value that every write would have to keep up to date.
- **`supabase-js`, `supabase-py`, `dotenv`:** each one more than the app needs.
- **Docker on Render:** the native Python runtime does what the spec asks.

## Proof

`npm test` runs everything below except By hand. The codes are what each test proves.

### Backend unit tests (pytest, `backend/tests/`)

`test_migrations.py`
1. On a new file, the migrations make exactly the tables in `tables.py`, with nothing missing and nothing extra (R10).
2. A file made by the MVP, holding the sample data, is brought up to date when the app starts. Every record and link is kept, and no one is shown as having added them (R4, U6).
3. Running the migrations again changes nothing (R10).
4. A migration that fails halfway leaves the file as it was, and the start fails (R10).
5. After the migrations, an id is never used again on SQLite (Architecture).
6. The Postgres SQL of every migration, made offline, turns on row-level security for every table it creates, `alembic_version` included (R11).

`test_settings.py`
1. A `postgresql://` address uses psycopg. With no `DATABASE_URL`, the app uses the local file (R1, R8).
2. With `DATABASE_URL` set, a missing or empty Supabase setting is named (R8).
3. On Render, without Supabase, the app refuses to start (R9).

`test_seeding.py`, `test_sample_data.py`, `test_seed_command.py`
1. Every sample record, activity and change of stage was added and last changed by Sample data, which has no email (S5).
2. A reset keeps the users, so a teammate's name stays on what they added (U5, R5).
3. The teammates add nothing to the sample data (S5).
4. With `DATABASE_URL` set, the seed command refuses and changes nothing (R5).

`test_sign_in.py`
1. Signed out, every API route answers 401 with a message, except `/health` and the teammates' routes. The routes come from `app.routes`, so a new one can't be missed (U1).
2. A teammate's sign-in gives a token that works on every route. An unknown teammate gets 404 (U8).
3. Against Supabase, a token signed with Supabase's key is accepted. An expired token is refused, and so are a token signed with another key, one with the wrong issuer or audience, and HS256 and `none` tokens (U2, U3, Architecture).
4. Against Supabase, the teammates' routes answer 404 and a teammate's token is refused. With a local file, a Supabase token is refused (U8).
5. The user comes from the token, never from the request. A `created_by` in the body is refused, and any other header is ignored (Architecture).
6. If Supabase's keys can't be fetched at start, the start fails with a plain message that shows no settings (R8).

`test_users.py`
1. Names and initials come from emails: `anna.kowalska@firm.example` gives Anna Kowalska and AK. Dashes and underscores split words, and a one-word name gets one letter (U5).
2. `/me` gives the name, initials and email (U5, U7).
3. A person is saved the first time they use the app. An email changed in Supabase changes their name on what they added, at their next request (U5).
4. Two first requests at once save the person once, without an error (U5).
5. `/teammates` lists Alice Moreau, Ben Carter and Joanna Wright, with their initials (S5, U8).

`test_api_safety.py`
1. The onrender.com host name is allowed only on Render against Supabase. The existing host tests still pass (Architecture).
2. Every POST needs a body, now 7 of them, and the sign-in route accepts only JSON (Architecture).
3. Every `/api` answer has `Cache-Control: no-store` (U4).

`test_serving.py`
1. With a built app, every address outside `/api` gets the page, and an unknown `/api` address still gets JSON 404 (G2, Architecture).
2. Against Supabase, the page holds Supabase's address and the publishable key, escaped, and never `DATABASE_URL`. With a local file, it holds neither (U8, Architecture).
3. Files under `/assets` are served with their types (R8).

`test_who.py`
1. Adding each kind of record records who added it. It shows on the record and in every timeline entry, the dashboard's included (U6, B5, B6).
2. Each change listed in U6 makes whoever saved it the last to change the record. Parametrized: an edit of each kind of record, a follow-up marked done and then not done, a move, an Undo, C4 from adding a won deal, from editing a deal to Won and from moving one to Won, and P8 putting a status back (U6).
3. Who added a record never changes (U6).
4. A move renumbers its column without changing who last changed the other cards (U6).
5. A link lost because another record was deleted isn't a change (U6, X1).
6. Each change of stage names who made it, whether by the form, a move or an Undo (U6, P8).
7. A record from before this change shows no one (U6).

`test_search.py`
1. Finds an organization, a contact and a deal by part of a name, in any case. "łuk" finds Łukasz, and "lodz" doesn't find Łódź (F2).
2. Spaces at either end don't count, and a blank search finds nothing (F2).
3. `%` and `_` match only themselves (F2).
4. Up to five of each kind. Names that start with the text come first, then the rest, each in name order. The counts are the full totals (F3).
5. Each result's detail: an organization's industry, a contact's job title and organization, and a deal's organization and stage (F3).
6. A record renamed a moment ago is found by its new name (F2).

### Frontend unit tests (Vitest, beside the code)

`auth/session.test.ts`
1. Every request sends the token, and a 401 ends the session (U3).
2. Signing out in one tab ends the session in another (U4).
3. With no settings in the page, it's the teammates' sign-in, and the Supabase client is never created (U8, R2).

`auth/SignInScreen.test.tsx`
1. With Supabase's settings: Email, Password, Sign in, and the line about getting an account, with no way to sign up or reset a password (U2).
2. A wrong password says "The email or password is wrong." and keeps the email. If Supabase can't be reached, it says so and Try again works (U2).
3. With a local file, it lists the three teammates, and choosing one signs in (U8).

`shared/client.test.ts`
1. A 401 is the kind `signedOut`, and other problems are as before (U3).

`shared/AddedBy.test.tsx`
1. Shows "Added by". Shows "Last changed by" only when it was someone else. Shows nothing for a record from before this change. Sample data reads "Added by Sample data" (U6, S5).

`timeline/Timeline.test.tsx`
1. Each entry names who added the activity or made the move (U6, A8).

`search/SearchBox.test.tsx`
1. Results show from the first character. A slow answer for older text never replaces the answer for newer text (F2).
2. Groups appear with their counts, and an empty group is left out. Show all opens the table with the text in its search box (F3, T1).
3. "Nothing matches “text”." appears, and so does a failed search, where Try again works (F4).
4. Up and Down move, Enter opens, and Escape first closes the list, then empties the box. Clicking elsewhere keeps the text (F5).
5. Ctrl+K and ⌘K put the cursor in the box, except while a dialog is open (F1).

`mode.test.ts`
1. Light by default. Dark and System are kept, and a Dark stored before this change is still dark (G10).
2. System follows the device's setting and switches the moment it does (G10).
3. Another tab's choice switches this one (G10).
4. When the browser refuses storage, the theme stays light and nothing throws (G10, Q5).

`menu/UserMenu.test.tsx`
1. A button named "Account menu, Anna Kowalska" that shows AK. The menu has the name and email, the three themes with the current one ticked, and Sign out (U7).
2. Enter, Space and Down open the menu, and Escape closes it (U7, Q2).

### End-to-end tests (Playwright, `e2e/`)

`users.spec.ts`
1. Signed out, every section and a record's address show the sign-in screen with the three teammates, with no sidebar or top bar. Choosing one opens that same address (U1, U8).
2. Signed out, the API answers 401 (U1).
3. You stay signed in after a reload, in a new tab, and in a new browser given the same storage (U3).
4. When the sign-in ends, the next request shows the sign-in screen, and signing in again goes back to the same page (U3).
5. The keyboard reaches each teammate and Enter signs in. The screen passes the accessibility check in both themes (Q2, Q3, G10).

`added-by.spec.ts`
1. A record Alice adds says "Added by Alice Moreau". After Ben edits it, it also says "Last changed by Ben Carter" (U6).
2. A sample record says "Added by Sample data", with no "Last changed by" (S5).
3. Entries name who added them on a deal's, a contact's and an organization's timeline, and in the dashboard's follow-ups and recent activity (U6).
4. A move on the pipeline, and its Undo, name whoever did them (U6, P8).

`search.spec.ts`
1. The box is in the top bar on every page. Ctrl+K puts the cursor in it, except from an open dialog (F1).
2. Part of a name in any case shows the groups with their counts. Opening a result goes to its page, closes the list and empties the box (F2, F3, F5).
3. More than five contacts gives "Show all in Contacts", which opens the table with that search (F3, T1).
4. Nothing matching says so. A failed search says so and offers Try again (F4, G4).
5. With the keyboard only: Down, Enter, then Escape to close and Escape to empty. Clicking elsewhere keeps the text (F5, Q2).
6. The results pass the accessibility check in both themes (Q2, Q3, G10).

`mode.spec.ts`
1. A fresh browser starts light, with Light ticked in the menu (G10).
2. Choosing Dark darkens everything at once, and it stays dark after a reload and on another section. Light goes back (G10).
3. System follows the device and switches the moment the device does (G10, criterion 5).
4. A second tab switches when the first does (G10).
5. With Dark chosen, or System on a dark device, the page is already dark when its body first appears (G10).
6. The choice is still there after signing out, and the sign-in screen follows it (G10).
7. A new browser starts light, whatever another one chose (G10).
8. In dark mode nothing has a white surface, including the menu, the search results and the sign-in screen (G10, Look).

`menu.spec.ts`
1. Your initials are in a Sea Green circle at the right of the top bar on every page. The menu lines up with their right edge, and holds the name, email, Theme with three choices, and Sign out (U7, Screens).
2. Enter, Space and Down open the menu, the arrows move through it, and Escape closes it and gives the focus back. A screen reader names it "Account menu, Alice Moreau" (U7, Q2).
3. Sign out shows the sign-in screen in every tab. After signing in as Ben, the menu names Ben and every page loads again from the server (U4).
4. The open menu passes the accessibility check in both themes (Q2, Q3).

`quality.spec.ts`
1. The existing size and fit tests pass with the top bar, including the dashboard's figures, charts and top of the funnel at 1440 by 900 (Q1).
2. The sidebar and top bar stay in place while the page scrolls, with no line or shadow under the top bar (G1, Look).

`commands.spec.ts`
1. `npm run dev` with Supabase's settings in its environment still starts on the local file, with the teammates (R1).
2. `npm start` with a setting missing or empty names it and stops without building (R8).
3. `npm start` with its port taken says so and stops, before reaching Supabase (R8).
4. The built app, served by FastAPI with a local file, answers every section's and record's address after a refresh, as well as the API (R8, G2).
5. `npm run seed` with Supabase's settings in its environment changes only the local file (R5).

`start.spec.ts`
1. The existing tests pass signed in, including the group that stops the server, on its own ports (U1, G4).

### By hand

1. **Supabase** (R11): sign-ups are off, the users are added, and JWT signing keys are on. Supabase's security advisor shows no table without row-level security. The Data API, called with the publishable key, reads and changes nothing.
2. **`npm start`** (criteria 2, 3, 4, 6): the first start migrates and loads the sample data. Sign in with a real account, and try a wrong password. Add, edit and delete each kind of record. Move a card and undo it. Search for "łuk". A second person sees the first person's record with "Added by" and their name.
3. **Render** (R9): the service from `render.yaml` answers at its onrender.com address over HTTPS, and its health check passes. Refreshing a record's address works, and "today" is Warsaw's.
4. **Criterion 1:** `npm run check` passes with the settings in `.env` and without them. With the network off, nothing tries to reach Supabase.
5. **Speed:** `pytest --durations=10` and Vitest's slowest tests show none taking a second or more on this computer.
6. **ui-check** on every page in both themes, plus the sign-in screen, the open menu and the search results.
