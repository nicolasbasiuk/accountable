# Spec: Search

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| What it looks in | Names only: an organization's, a contact's and a deal's. The tables' own search boxes (T2) look in more fields |
| Ignoring case the same way on SQLite and Postgres | Every letter counts, not only A to Z, so "łuk" finds Łukasz on both. SQLite's own case-blind matching knows only A to Z, so the plan has to make up the difference |
| More than five of a kind | The first five, and a link to that table searched for the same text |

## Requirements

- **F1** A search box at the left of the top bar on every page, saying "Search organizations, contacts and deals". Ctrl+K, or ⌘K on a Mac, puts the cursor in it from anywhere except an open dialog.
- **F2** It finds organizations, contacts and deals whose name has the text anywhere in it, ignoring case for every letter and spaces at either end. Accents count, so "lodz" doesn't find Łódź. `%` and `_` are only characters. The server searches, so the results are the same on SQLite and Postgres and always up to date. They show as you type, from the first character, and only ever for the latest text.
- **F3** Results open under the box in three groups, Organizations, Contacts and Deals, leaving out a group with nothing in it. Each group shows how many it found, then up to five: names that start with the text first, then the rest, each in name order. Each result shows its name and one detail: an organization its industry, a contact their job title and organization, and a deal its organization and stage. A group that found more than five ends with "Show all in Contacts", which opens that table with its search box holding the text (T1).
- **F4** When nothing matches, the list says "Nothing matches “text”." If the server can't be reached, it says the search failed and offers Try again (G4).
- **F5** Up and Down move through the results and Show all links, Enter opens the one chosen, and Escape closes the list, then empties the box. A click works too. Opening a result goes to its page, closes the list and empties the box. Clicking elsewhere closes the list and keeps the text. A screen reader hears a search box with a list of results, and how many there are.

## Screens

- **Search:** a rounded box 360 pixels wide, with a search icon at its left and the shortcut, Ctrl K or ⌘K, at its right. The results open under it in a menu as wide as the box, each group under its name and count, each result its name with its detail in the secondary text color.
