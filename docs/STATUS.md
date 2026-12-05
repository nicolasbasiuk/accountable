# Status

## How to run it

You need Node.js 24 or later and uv. The commands are the same on Mac, Linux and Windows, and run in this folder.

| Command | Does |
|---|---|
| `npm run dev` | Starts Accountable, installing what's missing first. Open `http://localhost:5173`. Ctrl+C stops it |
| `npm start` | Builds the app and runs it the way Render does, against Supabase, with `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from `.env` (copy `.env.example`). Open `http://localhost:8080`, or the port in `ACCOUNTABLE_START_PORT`. It changes the team's real database. Ctrl+C stops it |
| `npm run seed` | Saves a copy of the data, asks, then resets it to the sample data. `npm run seed -- --yes` doesn't ask |
| `npm test` | The type check and every test, in about seven minutes. Needs Google Chrome. Uses a database and ports of its own, so Accountable can be running |
| `npm run check` | Prettier, ESLint, ruff, tsc and gitleaks, then `npm test`. Needs gitleaks: `brew install gitleaks` on a Mac, `winget install -e --id Gitleaks.Gitleaks` on Windows |
| `npm run check:quick` | `npm run check` without the end-to-end tests, in about thirty seconds |
| `npm run format` | Fixes the formatting that `npm run check` checks |
| `git commit` | Runs the pre-commit hook first, in a second or two: it formats the staged files, then runs lint, types and gitleaks, and stops the commit if any fail |

`npm run dev`, `npm test` and `npm run seed` drop those three settings from their environment, so they keep to the local database. `npm test` and `npm run seed` never read `.env`; `npm run dev` reads only `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` from it, for the copilot. A new `OPENROUTER_MODEL` takes effect when the app starts again, or on Render at the next deploy.

The data is in `data/accountable.db`, and the copies are in `data/backups/`. Git ignores both. `npm test` needs the computer to stay awake: a test fails if it sleeps halfway.

## What's done

- Plan: `docs/changes/mvp/intent.md` agreed for the MVP.
- Design: `docs/spec.md` agreed for the MVP.
- Look: mockup D chosen from four in `docs/mockups/` (A with two parts from B). Recorded in `docs/spec.md` under Chosen look.
- Build: all nine phases of `docs/changes/mvp/plan.md`. Every requirement in `docs/spec.md` is built.
- Test, first part: `npm test` is in `AGENTS.md`. A stray `it.only` in a frontend test now fails it, as `test.only` already did in an end-to-end test.
- Test, second part: the dashboard and pipeline were compared with mockup D using Playwright, and what differed was fixed: the two month charts, the section icons, the digits in late and overdue tags, and small sizes and gaps.
- Harness, the repo as memory: the MVP's `intent.md` and `plan.md` are in `docs/changes/mvp/`. `docs/spec.md` now describes the whole product, with the problem from the intent and what the review fixes added (G4, G6, G7, G8, P8, API). `AGENTS.md` reads it first, and `docs/REVIEW.md` flags code it doesn't describe.
- Harness, coding standards: `docs/STANDARDS.md`, pointed to from `AGENTS.md` and checked by `docs/REVIEW.md`.
- Harness, the checks: `npm run check`, `npm run check:quick` and `npm run format`, in `AGENTS.md`. What they found is fixed, with no rule weakened. typescript-eslint needs TypeScript 6's API, which TypeScript 7 doesn't have, so `overrides` in `package.json` gives it TypeScript 6. tsc is still TypeScript 7.
- Harness, the pre-commit hook: `lefthook.yml` formats the staged files, then runs ESLint, ruff check, tsc and gitleaks. `npm run dev`, `npm test` and `npm run check` set it up when they install the packages.
- Harness, the `.env` guard: a Claude Code `PreToolUse` hook in `.claude/settings.json` runs `.claude/hooks/protect-env.mjs`, which stops Edit, Write, MultiEdit and NotebookEdit on any file named `.env`, or linked to one, and any Bash or PowerShell command that names a `.env` file. `.env.example` stays free. A command that only mentions `.env`, such as a commit message about it, is stopped too.
- Harness, CI: `.github/workflows/ci.yml`, one job named `check` on every push to any branch. It installs gitleaks 8.30.1, checking the download's checksum, and runs it on every commit. Then it sets up Node 26 and the latest uv, with `astral-sh/setup-uv@v10.4.0`, and runs `npm run check:quick`. No secrets.
- Harness, improving it: `docs/IMPROVE.md`, which `AGENTS.md` says to follow at Deploy, after the review fixes and before the merge.
- Dark mode, built on branch `dark-mode` from `docs/changes/dark-mode/plan.md`: a Dark mode switch at the foot of the sidebar, kept in the browser and applied before the page is drawn (G10). Colors named after a role have a dark value in `styles.css`; colors named after a color never change. Light mode is unchanged to the pixel (`docs/changes/dark-mode/light-check.md`), and the dashboard and pipeline in both modes are in `docs/changes/dark-mode/screenshots/`. Reviewed, with findings 16, 17, 19 and 20 still open. Not yet merged.
- Harness, improved after dark mode with `docs/IMPROVE.md`: the review's findings are below; `AGENTS.md` has "Mistakes made twice", starting with a set handled unevenly; the check times are updated; and `docs/IMPROVE.md` says where to find what went wrong, and to time the checks.
- Harness, subagents, on branch `subagents`, both on Sonnet and neither changing anything. `.claude/agents/reviewer.md` reviews a branch, commit or range with `docs/REVIEW.md` and reports findings by severity; a `PreToolUse` hook in its file runs `.claude/hooks/read-only-bash.mjs`, which lets its Bash run only commands that read, such as `git diff`, `git show`, `git grep` and `grep`. `.claude/agents/ui-check.md` opens each page of the running app with the Playwright MCP server at 1440 by 900, in light and dark mode, checks it against the brand skill and `docs/spec.md`, and saves its screenshots in `.playwright-mcp/`. Claude Code loads them on its next start; not yet tried.
- Plan, on branch `multi-user`: `docs/changes/multi-user/intent.md` written, with two of the three questions answered. Still open: whose name shows for the initials and "added by", and who added the sample data.
- Design, the spec split, on branch `multi-user`: `docs/spec.md` is now a short summary with an index, and the detail is in 13 area files in `docs/specs/`, moved word for word, each with the decisions settled for it. `AGENTS.md` reads the summary first, then only the area files a change touches, and keeps the ones a change affects up to date in the same change. The spec passes in `docs/REVIEW.md`, the reviewer and ui-check cover the area files.
- Design, the spec, on branch `multi-user`: `docs/spec.md` and the area files describe the product with sign-in, search and the user menu, with two new area files, `docs/specs/users.md` (U1 to U8) and `docs/specs/search.md` (F1 to F5), and R8 to R11 and S5 in `docs/specs/running.md`. The Plan's two open questions are answered: names are made from the email (U5), and the sample data shows "Sample data" as who added it (S5).
- Plan, on branch `multi-user`: `docs/changes/multi-user/plan.md` written, in four phases (sign-in and the database, search, the user menu, deploy) and eight parts that share no file. It makes the case for four new dependencies: `alembic`, `psycopg[binary]`, `pyjwt[crypto]` and `@supabase/auth-js`. No code yet.
- Build, phase 1 of `docs/changes/multi-user/plan.md`, on branch `multi-user`: sign-in, with Supabase when `DATABASE_URL` is set and made-up teammates when it isn't; migrations with Alembic; who added and who last changed each record; the top bar, empty for now; `npm start`; `npm run build`; and `render.yaml`. `npm run check` passed, with 166 end-to-end tests. Decisions made while building:
  - A missing setting is reported by name, never by value.
  - AUTOINCREMENT is in the first migration, so the tests' template database is made from the app's own tables, not from the metadata.
  - `render.yaml` has region `frankfurt` and no `branch`, and `PYTHON_VERSION` is a full 3.12 version.
  - `npm start` keeps its host fixed at 127.0.0.1.
  - The sidebar stays as mockup D has it, and the gap above the page heading may shrink to fit the top bar.
  - The top bar is a `div role="banner"`.
  - `ACCOUNTABLE_BUILT_APP` lets the backend tests ignore a built `frontend/dist`.
  - The start checks run when uvicorn imports the app.
- Supabase, checked by hand (R11): row-level security is on for all 8 tables with no policies, the Data API reads `[]` and a POST gets 401, sign-ups are off, the signing keys are ES256, and the project is in eu-west-1, with Render in frankfurt, the nearest region.
- Build, phases 2 and 3 of `docs/changes/multi-user/plan.md`: search, and the user menu under the initials with Light, Dark and System. Departures from the plan:
  - Search: Base UI's typeable combobox hides the page while its list is open (`ComboboxPopup.js:109`, `FloatingFocusManager.js:351`). The open-list axe check disables only `aria-hidden-focus`, `landmark-one-main` and `page-has-heading-one`, and a Tab then proves the hiding is gone, with a full axe pass.
  - Search: the list and the menu render inside the top bar. `aria-expanded` is true only once the answer is in. The popup is uncontrolled, and CSS hides it until the latest text has an answer. Test 5 clicks by position.
  - Menu: the initials are `aria-hidden`, with a visually hidden "Account menu, {name}", and choosing a theme keeps the menu open.
  - `npm run check` passed, with 180 end-to-end, 260 Vitest and 599 pytest tests. `start.spec.ts:163` can fail once with a Vite 504 "Outdated Optimize Dep" after a new frontend dependency, and passes on a rerun.
- Timing, checked: the slowest backend test is 0.50 seconds (`test_deletion.py::test_every_sample_record_can_be_deleted`) and the slowest frontend test 0.35 seconds (`SignInScreen.test.tsx`), so every test takes under a second.
- ui-check, run on every page in both themes, and on the sign-in screen, the open menu and the search results, found three bugs, each fixed with a test that failed first: the initials jumped left when a popup opened, because the portals were flex items in the bar, so the search box and menu now sit in an inner row; the search placeholder was cut off by 64px of right padding, now 12px, with the hint shown only while the box is empty; and the initials circle was 40px, now 32px with a 40px hit area. The final `npm run check` passed, with 599 pytest, 260 Vitest and 182 end-to-end tests.
- ui-check, run again on every page in both themes after `npm run check` passed: the table header covered the search results and the user menu on all three lists, because the top bar, where the popups open, and the header cells were both z-10 and the header came later in the page. Fixed by putting the bar at z-20, with a test for each that failed first on every list. No "Added by" names showed, likely because the local file predates the change (U6); recheck after `npm run seed`.
- Still open for the multi-user change: Render (R9), and criterion 1 without `.env`.
- Build, phases 1 to 3 of `docs/changes/copilot/plan.md`, on branch `copilot`: the backend (`backend/accountable/copilot/`, `routes/copilot.py`), the panel, card, renderer and button, the settings in the scripts, `.env.example` and `render.yaml`, and the stand-in `e2e/fake-openrouter.ts` with `e2e/copilot.spec.ts`. No new dependency. Decisions made while building:
  - OpenRouter's 402 (no credits) counts as the free limit, as K8's message says to add credits; 403 counts as the key refused.
  - A tool the model names that doesn't exist is refused with K6's text, as a delete is, rather than sent back to the model.
  - `activities.get` is new: the card needs an activity's current values, and no domain function gave them.
  - The card's values come as raw values with a format, and the panel formats them as G7 says, so times show in local time (G8).
  - `npm test` sets both settings empty rather than removing them, so `npm run dev` in a test never reads `.env` (R7).
  - The end-to-end test adds its own deal to move, as the sample deals' names repeat across organizations.
- By hand with the real model (phase 4), checked locally by the user with `OPENROUTER_MODEL=openrouter/free`: the copilot works.
- ui-check with the panel open, light and dark, found two bugs, each fixed with a test that failed first:
  - The account menu opened under the panel, so Theme and Sign out couldn't be clicked: the panel and the top bar were both z-20, and the panel came later in the page. The panel is now z-15, over the tables' headers and under the bar.
  - An answer could take 8 times the limit, since the limit was for each call to the model, not the whole answer. K8's limit is now 2.5 minutes (150 seconds) for the whole answer, at the user's choice, and each call gets only the time left.
  - Also found, not changed: the open panel covers the right of each page (its Add buttons, last columns, the Won column), as K2 places it; and the search box keeps its text after leaving a page.
- Review of `copilot` against `main` with `docs/REVIEW.md`: findings 21 to 26 below. 21, 22 and 26 are fixed; 23 to 25 are open.
- Harness, after the `copilot` review (`docs/IMPROVE.md`): findings 14, 15 and 21 made "something else done while a save is on its way" a mistake made twice, now in `AGENTS.md` and the Bugs pass of `docs/REVIEW.md`. `npm run check` now takes 7 minutes 17 seconds and `npm run check:quick` 30 seconds, so `AGENTS.md` and this file say seven minutes and thirty seconds. The test counts under What's been checked are updated. `docs/IMPROVE.md` now says that anything a check finds and leaves unchanged gets a number (finding 22).

## Review findings

From two reviews of `mvp` against `main` with `docs/REVIEW.md`.

The first. All are fixed. Each of 1 to 8 has a test that failed before its fix.

| # | Kind | Finding | Rule | Fix |
|---|---|---|---|---|
| 1 | Important | Other sites on this computer could read and change the data, because Vite allows any `localhost` origin | Spec, API | `cors: false` in `vite.config.ts` |
| 2 | Important | Saving a contact or organization could undo a change made elsewhere while the form was open | Spec, API; C4 | The forms keep what they started with, as the deal form did |
| 3 | Important | A page already opened showed old data with no warning when the server couldn't be reached | G4 | The message shows when anything on screen couldn't be loaded again |
| 4 | Nit | Undoing a win made the contact a lead again, although another of their deals was won since | P8, C4 | A later win keeps them a customer, until it's undone too |
| 5 | Nit | If a half never got ready, `npm run dev` ended after a minute without saying why | R3 | It says which half |
| 6 | Nit | An overdue follow-up on the dashboard didn't show its date | B5 | The date is above its tag |
| 7 | Nit | The browser's Back lost a half-filled form without asking | G6 | Back asks, and the browser asks on refreshing or leaving |
| 8 | Nit | The API answered 500 to a time at the edge of the calendar, and to text that can't be saved | Spec, API | 422 with a message |
| 9 | Nit | `docs/REVIEW.MD` couldn't be found as `docs/REVIEW.md` on Linux | - | Renamed |

The second. 10 to 13 are fixed, each with a test that failed before its fix. 14 and 15 are open: they only showed with saves slowed down on purpose.

| # | Kind | Finding | Rule | Fix |
|---|---|---|---|---|
| 10 | Important | A screen left open past midnight kept yesterday's date until a save or a window focus, so a deal won in the form got yesterday's close date | G8, D3, D6 | It asks for the day every minute, and loads everything again on a new one |
| 11 | Nit | An organization's name in timelines, follow-ups and recent activity wasn't a link | Spec, Frame | It's a link |
| 12 | Nit | Other sites could reach Vite's address that opens files in an editor | Spec, API | That address answers 404 |
| 13 | Nit | A year typed as 26 was saved as 0026, so a won deal left the board without a word | Not in the spec | Dates need a year of four digits, in the forms and the API |
| 14 | Nit | With slow saves, a card dropped above one that's then moved shows at the bottom until the board reloads | P3 | Open |
| 15 | Nit | With a slow first save, ticking and unticking a follow-up can leave it done | A3 | Open |

From the review of `dark-mode` against `main`. None is Important. 18 is fixed; the others are open.

| # | Kind | Finding | Rule | Fix |
|---|---|---|---|---|
| 16 | Nit | In dark mode, the plus on Lost's Add button is faint (2.9 to 1), and almost vanishes on hover (1.5 to 1). Won's button got its own look for dark mode; Lost's, whose block also turned dark, didn't | G10 | Open |
| 17 | Nit | The revenue chart's hover line is Sea Mist in both modes: faint on white, the brightest line on black | G10 | Open |
| 18 | Nit | `npm run check` took about five minutes, not the four `AGENTS.md` and this file said | - | Updated |
| 19 | Nit | A test in `e2e/mode.spec.ts` finds Won's block by how the page's HTML is nested | STANDARDS 6 | Open |
| 20 | Nit | `docs/spec.md` doesn't say what happens when the browser refuses storage, or that the browser's own controls turn dark | Not in the spec | Open |

From the review of `copilot` against `main`. 21 has a test that failed before its fix.

| # | Kind | Finding | Rule | Fix |
|---|---|---|---|---|
| 21 | Important | A message or New chat sent while a confirmed change was saving marked its card "Cancelled" and told the model nothing was saved, though it was | K5 | A card being saved can't be cancelled: Send and New chat wait until it's saved |
| 22 | Important | K2 said the page under the panel can still be used, but the panel covers its right side, the Add buttons and the Won column | K2 | The spec now says what the panel covers is reached by closing it, at the user's choice |
| 23 | Nit | A misspelled read tool gets K6's refusal for a delete, rather than going back to the model | K6 | Open |
| 24 | Nit | Every 400 and 403 from OpenRouter is shown as a refused model or key, though they also mean a bad request or moderation | K8 | Open |
| 25 | Nit | An answer with a change and read requests drops the reads | K4 | Open |
| 26 | Nit | No test for a message sent while a confirm is saving | - | Fixed with 21 |

## What's been checked

- `npm test`: 681 backend tests, 278 frontend tests and 192 end-to-end tests in Chrome.
- Dark mode: the accessibility check runs on every screen, form, picker, question, message and held card in both modes. Every screen was looked at in dark mode at the three sizes. The light check compared 12 screens and states before and after, pixel for pixel. Each new test was made to fail once on purpose: a white panel, faint dark text, no script in `index.html`, a panel one shade off.
- `npm run check` passes. `npm run check:quick` leaves out the end-to-end tests, and with a badly formatted, unused variable it named Prettier and ESLint and exited with 1. gitleaks allows a token in `.env` and finds the same token anywhere else, including a `.env` in a subfolder.
- The pre-commit hook, with real commits in a copy of the repo: unformatted frontend and backend code was committed formatted; an ESLint error, a ruff error, a type error, a deleted file still imported and a token in a doc each stopped the commit; a partly staged file kept its unstaged part; a doc-only commit skipped the formatters and linters. Each commit took 0.5 to 1.6 seconds.
- The `.env` guard: 21 tool calls piped into it, 15 stopped and 6 let through as expected, including a link to a `.env` and input it can't read, which it stops. Live in Claude Code, it stopped a Bash command and a Write naming `.env`, and let a Write to `.env.example` through.
- CI, not yet run on GitHub: the workflow parses, with the job and steps in order. Its gitleaks install script, run on a Mac, checked the checksum and unpacked the Linux binary, and failed on a changed download. In a fresh clone with nothing installed, the gitleaks step found no leaks, and `npm run check:quick` installed everything, including the pre-commit hook, and passed in 19 seconds. A token added in one commit and removed in the next made the gitleaks step fail.
- `npm test` fails when it should: with a failing test in each suite and a type error in each type check, it named all five and exited with 1.
- The dashboard and pipeline, given mockup D's data, beside mockup D at 1280, 1440 and 1920 wide: the same page heights, and under 0.2% of pixels differ. Those are the revenue line's curve, the small icons in Recent activity, and text edges. Since then, overdue follow-ups also show their date, which mockup D doesn't, so that panel is taller.
- A fresh copy of the project: first start, then a start and a first page load with the network blocked.
- In a terminal: Ctrl+C, and `npm run seed` answered yes, no and Ctrl+C with the app running.
- Every screen by eye at 1280 by 720, 1440 by 900 and 1920 by 1080, and the dashboard and pipeline beside mockup D. The dialogs, messages and empty states at one size.

## Good to know

- **Windows and Linux:** not tried. Four end-to-end tests of the commands are skipped on Windows.
- **Date fields:** while a date is being entered, the browser shows it in the computer's own order, such as 24.11.2026. Everywhere else dates read Nov 24, 2026.
- **Contrast:** white on Cerulean and Raspberry is below 4.5, as accepted in the spec (Q3). The accessibility check leaves out only those two.
- **Changing a table later:** there's no migration tool yet. The first change to a table needs one, or people's data won't open.

## How to

- **Restore the Supabase project:** a free project pauses after a week without use. Open it in the Supabase dashboard and press Restore. The app works again when it's back.
- **After the merge:** in Render, switch the Blueprint's branch to `main` (R9). `render.yaml` has no `branch`, so Render follows the one the Blueprint was made from.

## Next

- Copilot: fix findings 23 to 25 or leave them open, then merge.
- Dark mode: fix findings 16, 17, 19 and 20, then merge.
