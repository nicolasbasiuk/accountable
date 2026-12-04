# Spec: General

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| Where the theme choice is kept | In the browser, not with the person: no backend change, the sign-in screen can follow it, and a dark page never flashes light. A different browser starts in light (G10) |
| A new browser's theme | Light, as before this change. System is one of the choices in the menu (G10) |
| Today on Render, whose servers run on UTC | `render.yaml` sets `TZ` to `Europe/Warsaw`, so today changes at midnight Warsaw time, as it does on this computer (G8) |

## Requirements

- **G1** Five sections in a sidebar: Dashboard, Organizations, Contacts, Deals, Pipeline. Dashboard opens first. Over every page, a top bar holds the search box (F1), the Copilot button (K1) and your initials, which open the menu (U7).
- **G2** Every section, and every record's page, has its own address. Refreshing, going back and opening a link in a new tab all work, on this computer and on Render. A table's search, sort and filter are still there after opening a record and going back.
- **G3** A change is saved on the server before the app says so. If saving fails, the screen goes back to what it was and a message says what went wrong.
- **G4** If the server can't be reached, the screen says so and offers Try again. A page that's already open says so too when anything on it couldn't be loaded again. A record that no longer exists, because someone deleted it, gets a page saying so, with a link to its list.
- **G5** Every list has an empty state that says what goes there and offers the action to add it, if there is one.
- **G6** Forms show a problem beside the field it's about. Closing a form with unsaved changes asks first, and so do the browser's Back, refreshing and leaving the page.
- **G7** Money is whole US dollars with the currency, such as $125,000. Dates read Nov 24, 2026, and need a year of four digits, in the forms and the API. Open value is the total value of the open deals. Expected revenue is value times probability, and is rounded only when shown.
- **G8** "Today" is the server's local date, everywhere. On Render the server's time zone is Warsaw's, so today changes at midnight Warsaw time, as it does on this computer. The app asks for it every minute, and loads everything again on a new day, so a screen left open past midnight follows it. Times are shown in the browser's local time.
- **G9** Changes made by someone else, or in another tab, appear when this tab gets the focus. If two people or two tabs edit the same record, the last save wins.
- **G10** The theme is in the menu under your initials (U7): Light, Dark or System. Light is the default. System follows the device's own light or dark setting, and switches the moment the device does. The choice is kept in the browser, so it's still there after a refresh, a restart and signing out, and other open tabs switch too. It's applied before the page first draws, the sign-in screen included, so a dark page never flashes light. Everything follows the theme, including charts, dialogs, menus, search results, messages and the copilot's panel.

## Screens

- **Frame:** a 208-pixel sidebar with the mark, "Accountable" and the five sections, then the page: the top bar, with the search box on the left and the Copilot button and your initials on the right, then a heading, one main action, the content. The sidebar and the top bar stay in place while the page scrolls. A record's name is a link wherever it appears.
- **Record pages:** details on one side with Edit and Delete, who added it and last changed it under them (U6), then the linked records, and the timeline beside them with Log activity at its top.
- **Forms:** one dialog for each kind of record, the same wherever it's opened.
