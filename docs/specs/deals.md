# Spec: Deals

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| Each stage's usual probability | New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0% |

## Requirements

- **D1** Fields: name (required), organization (optional), main contact (optional), stage (New unless changed), value (required, 0 or more), probability (0 to 100), close date (required).
- **D2** The main contact can be anyone. The list shows the chosen organization's contacts first, and choosing a contact while the organization is blank fills in theirs.
- **D3** The usual probabilities are New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% and Lost 0%. Choosing a stage in the form fills in its usual probability, and for Won or Lost sets the close date to today. Both can be changed before saving, except that a Won deal is always 100% and a Lost one 0%.
- **D4** However a deal's stage changes (a drag or the form), the same things happen together:
  1. It takes the new stage's usual probability, unless one was given with the change.
  2. Moving to Won or Lost sets the close date to today, unless one was given. Moving back to an open stage leaves it as it is.
  3. Moving to Won applies C4.
  4. "Moved from Proposal to Negotiation" is added to the timeline (A5).
  5. The deal goes to the top of its new column, unless it was dropped in a place.
- **D5** A deal is late when it's open and its close date is before today. It's marked Late with the number of days, in the table, on its card and on its page.
- **D6** A Won or Lost deal's close date can't be after today.
- **D7** The page shows its fields, expected revenue, who added it and last changed it (U6), where it is among the stages, and its timeline (A4).
