# Spec: Tables

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Requirements

- **T1** Organizations, Contacts and Deals are tables with a search box, sorting by clicking a heading (ascending, then descending), an Add button, and Edit and Delete on each row. The number of rows showing is always visible.
- **T2** Search looks for the text anywhere in the fields listed below, ignoring case. Blank values sort last. Stages sort in pipeline order, and statuses from lead to customer.
- **T3** There are no pages: the table scrolls under a fixed heading row. Clicking a row opens the record.

| Table | Columns | Searches | First sorted by |
|---|---|---|---|
| Organizations | Name, Industry, Website, Contacts (number), Open deals (number), Open value | Name, industry, website | Name |
| Contacts | Name with job title, Organization, Status, Email, Phone, Last activity, Next follow-up | Name, job title, organization, email, phone | Name |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date | Name, organization, main contact, stage | Close date, latest first |

- **T4** Contacts has a status filter: All, Lead, Qualified, Customer, each with its count. It works together with the search.
- **T5** Last activity is the newest entry in the contact's timeline, and Next follow-up is the earliest one not done in it.

## Screens

- **Lists:** search and filter on the left, Add on the right, the table in one panel.
