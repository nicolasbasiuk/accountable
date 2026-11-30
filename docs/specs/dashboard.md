# Spec: Dashboard

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| The funnel's period | Open deals, and deals closed in the last 12 months (B4) |
| A won deal that's reopened or refused | Not counted as won in the funnel: Won counts only deals that are Won now (B4) |

## Requirements

- **B1** Figures: revenue won this month with the number of deals, revenue won over the 12 months, open value with the number of deals, and expected revenue.
- **B2** Line chart: revenue won in each of the last 12 months, including this one. Bar chart: the number of deals won in the same months. Months without any show zero. Both use the close date of deals that are Won now.
- **B3** Pipeline by stage: the total value and the expected revenue of each open stage.
- **B4** Funnel: the value and number of deals that reached New, Qualified, Proposal, Negotiation and Won, and each stage's share of the one before. It covers open deals and those closed in the same 12 months. A deal counts at every stage up to:

| Deal | Counts up to |
|---|---|
| Open | The furthest open stage it has been in |
| Won | Won |
| Lost | The stage it was lost from; Negotiation if that was Won; New if it was added as Lost |

- **B5** Follow-ups: every one not done that's overdue or due within 14 days, overdue first, then soonest. Each shows its date, description, record and who added it (U6), with a checkbox. Marking one done removes it and offers Undo.
- **B6** Recent activity: the newest 10 entries from all timelines, each once, linked to its record and naming who added it or made the move (U6).
- **B7** Every figure comes from the saved data, and is up to date each time the dashboard opens.

## Screens

- **Dashboard:** the four figures across the top; the line and bar charts; the funnel (B4) as one ribbon across the page, narrowing from New to Won; the pipeline by stage (B3) as a panel of bars, with expected revenue in the solid part of each; then follow-ups, grouped into overdue and due, beside recent activity, grouped by day. At 1440 by 900 the figures, both charts and the top of the funnel show without scrolling, under the top bar (G1).
