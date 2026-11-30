# Spec: General

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| Where the light or dark choice is kept | In the browser: no backend change, and a dark page never flashes light. A different browser starts in light (G10) |

## Requirements

- **G1** Five sections in a sidebar: Dashboard, Organizations, Contacts, Deals, Pipeline. Dashboard opens first.
- **G2** Every section, and every record's page, has its own address. Refreshing, going back and opening a link in a new tab all work. A table's search, sort and filter are still there after opening a record and going back.
- **G3** A change is saved on the server before the app says so. If saving fails, the screen goes back to what it was and a message says what went wrong.
- **G4** If the server can't be reached, the screen says so and offers Try again. A page that's already open says so too when anything on it couldn't be loaded again. A record that no longer exists gets a page saying so, with a link to its list.
- **G5** Every list has an empty state that says what goes there and offers the action to add it, if there is one.
- **G6** Forms show a problem beside the field it's about. Closing a form with unsaved changes asks first, and so do the browser's Back, refreshing and leaving the page.
- **G7** Money is whole US dollars with the currency, such as $125,000. Dates read Nov 24, 2026, and need a year of four digits, in the forms and the API. Open value is the total value of the open deals. Expected revenue is value times probability, and is rounded only when shown.
- **G8** "Today" is the server's local date, everywhere. The app asks for it every minute, and loads everything again on a new day, so a screen left open past midnight follows it. Times are shown in local time.
- **G9** Another tab's changes appear when this one gets the focus. If two tabs edit the same record, the last save wins.
- **G10** A Dark mode switch at the foot of the sidebar, so on every page, turns dark mode on and off. Light is the default. The choice is kept in the browser, so it's still there after a refresh and a restart, and other open tabs switch too. It's applied before the page first draws, so a dark page never flashes light. Everything follows the mode, including charts, dialogs, menus and messages.

## Screens

- **Frame:** a 208-pixel sidebar with the five sections and, at its foot, the Dark mode switch, then the page: a heading, one main action, the content. A record's name is a link wherever it appears.
- **Record pages:** details on one side with Edit and Delete, linked records under them, and the timeline beside them with Log activity at its top.
- **Forms:** one dialog for each kind of record, the same wherever it's opened.
