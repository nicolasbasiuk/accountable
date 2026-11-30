# Spec: Running and data

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| The sample data's dates get old | Fine: `npm run seed` renews them |

## Requirements

- **R1** `npm run dev` starts everything on Mac, Linux and Windows, given Node.js 24 or later and uv. If packages are missing or out of date it installs them first, saying so. It then prints the address to open, `http://localhost:5173`.
- **R2** Once installed, the app makes no request outside the computer. Fonts and icons come with it.
- **R3** If a port is taken, or either half stops, the command says which and stops both. Ctrl+C stops both.
- **R4** The data is one file, `data/accountable.db`, which Git ignores. If it doesn't exist it's created with the sample data. If loading is interrupted, the next start loads it again from the beginning. Deleting every record doesn't bring the sample data back.
- **R5** `npm run seed` saves a copy as `data/backups/accountable-2026-11-24-153012.db`, asks for confirmation, then replaces everything with the sample data. It works whether or not the app is running. Answering no changes nothing but leaves the copy.
- **R6** `npm run seed -- --yes` and `npm run seed --yes` both skip the question. With no one to ask and no flag, it changes nothing and fails.
- **R7** Tests use their own database file and ports, so they can run while the app does.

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
- **S4** All people and companies are invented, with `.example` addresses and 555-01 phone numbers.

## Commands and settings

- The scripts are Node and Python only, with no shell commands, so they're the same on Windows. The one behind `npm run dev` uses nothing that has to be installed first.
- The backup in R5 uses SQLite's own backup, and the reset is one transaction, so both are safe while the app runs.
- `npm run check` runs Prettier and ESLint on the frontend, ruff format and ruff check on the backend, tsc, gitleaks, then `npm test`. All of them run, even if one fails, and it says which failed. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting.
- Each commit runs the pre-commit hook in `lefthook.yml`: Prettier and ruff format on the staged files, which stay staged, then ESLint, ruff check, tsc and gitleaks. Any failure stops the commit. It leaves out the tests. The first install sets the hook up, because `--ignore-scripts` stops lefthook doing it itself.
- CI, in `.github/workflows/ci.yml`, runs on every push to any branch. Its one job, `check`, runs gitleaks on every commit in the history, so a secret that a later commit removed still fails it, and stops there if it finds one. Then it installs Node and uv and runs `npm run check:quick`. It uses no secrets.
- `ACCOUNTABLE_DB` sets the database file, `ACCOUNTABLE_TODAY` fixes today's date, and the ports can be set too. Tests use these; nobody else needs them.
