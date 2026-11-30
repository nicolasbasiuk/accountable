# Spec: Pipeline

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| A card dropped on Won by mistake can't be fully put back | Undo after a move (P8) |
| Totals of the Won and Lost columns | The cards shown (P4, P5) |

## Requirements

- **P1** Six columns in order: New, Qualified, Proposal, Negotiation, Won, Lost. All six fit across a 1280-pixel screen, and each column scrolls on its own.
- **P2** A card shows the deal's name, organization, value, probability, close date and Late mark. Clicking it opens the deal.
- **P3** A card can be dragged to any place in any column, or moved with the keyboard, and stays there after a refresh. A place change inside a column changes nothing else.
- **P4** Won and Lost show deals with a close date from 90 days ago to today, and say "Last 90 days".
- **P5** The top of the board shows the number, total value and expected revenue of the open deals. Each column shows the same three for its own cards.
- **P6** The figures, the card's probability and its Late mark change the moment it's dropped, before the server answers. If saving fails, the card goes back (G3).
- **P7** Each column has an Add button that opens the deal form at that stage. The new card appears at the top of the column.
- **P8** After a card moves to another column, a message says where it went and offers Undo. Undo puts back the deal's stage, place, probability and close date, and its main contact's status if the move changed it, unless the status was changed by hand since or another of their deals was won since. It removes the "Moved" entry from every timeline, as if the move hadn't happened. The message stays for 10 seconds, longer while it's pointed at or focused, and goes when anything else is changed. Only a deal's latest change of stage can be undone.

## Screens

- **Pipeline:** the board's figures, then six equal columns filling the height. Each column starts with a rounded block in its stage's color, all the same size, holding its name, figures and Add button; its cards follow. On a screen narrower than 1280 pixels the page scrolls sideways.
