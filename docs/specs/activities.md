# Spec: Activities and timelines

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Requirements

- **A1** On a contact's or deal's page, Log activity takes a type (note, call or email), a description (required), when it happened (now unless changed, never in the future) and an optional follow-up date.
- **A2** An activity can be edited and deleted from any timeline it appears in. The record it was logged on can't be changed.
- **A3** A follow-up has a checkbox to mark it done, or not done again.
- **A4** A deal's timeline has its activities and its changes of stage.
- **A5** An activity logged on a deal, and a deal's change of stage, remember who the main contact was when they were saved. Changing the main contact later doesn't move them. Changes of stage can't be edited or deleted, only undone (P8).
- **A6** A contact's timeline has the activities logged on them, plus the entries from A5 that remember them.
- **A7** An organization's timeline has everything in the timelines of its current contacts and deals, each entry once. Activities can't be logged on an organization.
- **A8** Timelines are newest first. Each entry names who added the activity, or who made the move (U6). An entry that belongs to another record names it and links to it.
