# Spec: Accountable

What Accountable is and exactly how it behaves today, as a whole. The technology follows `docs/TECH_STACK.md`, and the look follows the brand skill, which takes priority over any general design guidance.

This file is a short summary of the whole product, with an index of the area files that hold the detail.

## Product

### Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What it is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for a small team, shared on the web: a private Salesforce that does the everyday CRM essentials really well. Everyone signs in and works on the same organizations, contacts and deals, each record shows who added it, and one search box finds any of them. A copilot in a panel on the right answers questions about the data in plain words, and makes a change to one record at a time once the person confirms it. It feels sharp, modern and professional, is a pleasure to use, and its dashboard is visually stunning.

### Users

- A small team at a small IT or software services firm that sells to other businesses, using Accountable every day. Each person signs in with their own email and password, and everyone can do everything.
- Supabase holds the data and the accounts, and Render runs the app. Whoever looks after Accountable adds people in Supabase's dashboard. The copilot's model comes from OpenRouter, with the team's key. No other systems are involved.

### Limits

- The team's Accountable runs on Render's free plan at its onrender.com address, with its data in Postgres on Supabase (R9). It needs an internet connection. After 15 minutes without a visit it sleeps, and the next visit takes about a minute to wake it.
- On a computer, `npm run dev` runs it with one command on Mac, Linux and Windows, with a local data file, the sample data and made-up teammates, and never touches Supabase (R1). The first start installs what's missing and needs an internet connection; after that, none is needed (R2). `npm start` runs the built app on a computer the way Render does, against Supabase (R8).
- It's sized for the sample data and light use: a few hundred of each kind of record and a handful of people, with no speed target.
- Every change is kept: it's still there after a refresh and after a restart.
- Light, dark, or the device's own setting (G10), for a laptop or desktop screen (Q1).

## Index

The detail is in one file for each area of the product, in `docs/specs/`. A requirement's ID is the same wherever it's mentioned, so C4 is always the one in Contacts. Each area file lists the decisions settled for it, if there are any.

| Area | File | Covers | IDs |
|---|---|---|---|
| General | [`specs/general.md`](specs/general.md) | The sections, the top bar, addresses, saving, errors, empty states, forms, money and dates, today, other tabs and other people, and the theme; the frame, record pages and forms | G1 to G10 |
| Sign-in and users | [`specs/users.md`](specs/users.md) | Signing in and out, staying signed in, names and initials, who added and last changed each record, the menu under your initials, and the made-up teammates | U1 to U8 |
| Tables | [`specs/tables.md`](specs/tables.md) | The Organizations, Contacts and Deals tables: columns, search, sorting and the status filter | T1 to T5 |
| Search | [`specs/search.md`](specs/search.md) | The search box in the top bar: what it finds, the results and the keyboard | F1 to F5 |
| Copilot | [`specs/copilot.md`](specs/copilot.md) | The chat panel: opening it, questions, changes and their confirmation, what it refuses, OpenRouter and its errors | K1 to K10 |
| Organizations | [`specs/organizations.md`](specs/organizations.md) | An organization's fields and page | O1 to O3 |
| Contacts | [`specs/contacts.md`](specs/contacts.md) | A contact's fields and page, and when they become a customer | C1 to C4 |
| Deals | [`specs/deals.md`](specs/deals.md) | A deal's fields, usual probabilities, what a change of stage does, late deals and the page | D1 to D7 |
| Pipeline | [`specs/pipeline.md`](specs/pipeline.md) | The board, its cards, moving them, and Undo | P1 to P8 |
| Activities and timelines | [`specs/activities.md`](specs/activities.md) | Logging activities, follow-ups, and what each timeline holds | A1 to A8 |
| Dashboard | [`specs/dashboard.md`](specs/dashboard.md) | The figures, charts, funnel, follow-ups and recent activity | B1 to B7 |
| Deleting | [`specs/deleting.md`](specs/deleting.md) | What deleting each kind of record does to the others | X1 |
| Running and data | [`specs/running.md`](specs/running.md) | The two ways to run it, `npm run dev` and `npm start`, the deploy to Render, Supabase, migrations, the local data file and resetting it, the tests' own data, the sample data and the made-up teammates, the commands, the hook, CI and the settings | R1 to R11, S1 to S5 |
| Quality | [`specs/quality.md`](specs/quality.md) | Browsers and screen sizes, the keyboard, contrast, motion and console errors | Q1 to Q5 |
| Look | [`specs/look.md`](specs/look.md) | Fonts, colors, stage and status colors, the top bar and your initials, charts, shadows, words, and the chosen mockup | |
| Architecture | [`specs/architecture.md`](specs/architecture.md) | The parts and the libraries chosen, the data tables, the API and what keeps it safe | |

## Not built yet

- Roles and permissions: everyone can do everything
- Signing up in the app, signing in with Google or a magic link, and resetting a password
- A full history of changes: only who added each record and who last changed it is kept
- Moving the data in a local file to Supabase
- A layout for phones
- AI features beyond the copilot, and a copilot that deletes, changes several records at once or remembers a conversation after a refresh
- Email, calendar or phone integrations
- Currencies other than US dollars
- Reports beyond the dashboard
- Tags or custom fields
- Changing the pipeline stages
- Recording why a deal was lost
- Importing or exporting data
