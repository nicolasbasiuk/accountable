# Spec: Accountable

What Accountable is and exactly how it behaves today, as a whole. The technology follows `docs/TECH_STACK.md`, and the look follows the brand skill, which takes priority over any general design guidance.

This file is a short summary of the whole product, with an index of the area files that hold the detail.

## Product

### Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What it is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials really well. It feels sharp, modern and professional, is a pleasure to use, and its dashboard is visually stunning.

### Users

- One salesperson at a small IT or software services firm that sells to other businesses, using Accountable on their own computer every day.
- No other systems are involved.

### Limits

- It runs locally with one command on Mac, Linux and Windows (R1). The first start installs what's missing and needs an internet connection; after that, none is needed (R2).
- It's sized for the sample data and light use: a few hundred of each kind of record, with no speed target.
- Every change is kept: it's still there after a refresh and after a restart.
- Light and dark mode (G10), for a laptop or desktop screen (Q1).

## Index

The detail is in one file for each area of the product, in `docs/specs/`. A requirement's ID is the same wherever it's mentioned, so C4 is always the one in Contacts. Each area file lists the decisions settled for it, if there are any.

| Area | File | Covers | IDs |
|---|---|---|---|
| General | [`specs/general.md`](specs/general.md) | The sections, addresses, saving, errors, empty states, forms, money and dates, today, other tabs and dark mode; the frame, record pages and forms | G1 to G10 |
| Tables | [`specs/tables.md`](specs/tables.md) | The Organizations, Contacts and Deals tables: columns, search, sorting and the status filter | T1 to T5 |
| Organizations | [`specs/organizations.md`](specs/organizations.md) | An organization's fields and page | O1 to O3 |
| Contacts | [`specs/contacts.md`](specs/contacts.md) | A contact's fields and page, and when they become a customer | C1 to C4 |
| Deals | [`specs/deals.md`](specs/deals.md) | A deal's fields, usual probabilities, what a change of stage does, late deals and the page | D1 to D7 |
| Pipeline | [`specs/pipeline.md`](specs/pipeline.md) | The board, its cards, moving them, and Undo | P1 to P8 |
| Activities and timelines | [`specs/activities.md`](specs/activities.md) | Logging activities, follow-ups, and what each timeline holds | A1 to A8 |
| Dashboard | [`specs/dashboard.md`](specs/dashboard.md) | The figures, charts, funnel, follow-ups and recent activity | B1 to B7 |
| Deleting | [`specs/deleting.md`](specs/deleting.md) | What deleting each kind of record does to the others | X1 |
| Running and data | [`specs/running.md`](specs/running.md) | Starting the app, the data file, resetting it, the tests' own data, the sample data, the commands, the hook, CI and the settings | R1 to R7, S1 to S4 |
| Quality | [`specs/quality.md`](specs/quality.md) | Browsers and screen sizes, the keyboard, contrast, motion and console errors | Q1 to Q5 |
| Look | [`specs/look.md`](specs/look.md) | Fonts, colors, stage and status colors, charts, shadows, words, and the chosen mockup | |
| Architecture | [`specs/architecture.md`](specs/architecture.md) | The parts and the libraries chosen, the data tables, and the API | |

## Not built yet

- Sign-in, user accounts, several people sharing the same data, and a record of who did what
- Making Accountable available beyond the computer it runs on
- A layout for phones
- Following the device's own dark mode setting
- AI features
- Email, calendar or phone integrations
- Currencies other than US dollars
- Reports beyond the dashboard
- Tags or custom fields
- Changing the pipeline stages
- Recording why a deal was lost
- Importing or exporting data
