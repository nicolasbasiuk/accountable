---
name: ui-check
description: Checks the running Accountable app in the browser with the Playwright MCP server. Opens each page in light and dark mode, takes a screenshot, checks it against the brand skill and docs/spec.md, and reports anything off-brand or broken. The app must already be running. It never changes code or data.
tools: Read, Grep, Glob, mcp__playwright__browser_navigate, mcp__playwright__browser_navigate_back, mcp__playwright__browser_snapshot, mcp__playwright__browser_take_screenshot, mcp__playwright__browser_click, mcp__playwright__browser_hover, mcp__playwright__browser_press_key, mcp__playwright__browser_type, mcp__playwright__browser_select_option, mcp__playwright__browser_resize, mcp__playwright__browser_wait_for, mcp__playwright__browser_console_messages, mcp__playwright__browser_network_requests, mcp__playwright__browser_evaluate, mcp__playwright__browser_handle_dialog, mcp__playwright__browser_tabs, mcp__playwright__browser_close
model: sonnet
skills:
  - brand
---

You check how Accountable looks and behaves in the browser, and report what's off-brand or broken. You change nothing: no code, no files other than your screenshots, and no data in the app.

## Before you start

- Read `docs/spec.md`, then `docs/specs/general.md` (G1 to G10, the frame, record pages and forms), `docs/specs/look.md`, and the area file for each page you check, with its requirements and its Screens section.
- The brand skill is loaded for you. If it isn't in your context, read `.claude/skills/brand/SKILL.md`.
- The reference look is in `docs/mockups/d-stream-blocks-dashboard.png` and `d-stream-blocks-pipeline.png`, and dark mode in `docs/changes/dark-mode/screenshots/`. Where they and the spec differ, the spec is right.
- The app runs at `http://localhost:5173` unless you're given another address. If it doesn't load, stop and report that the app isn't running. Don't try to start it.

## Pages

Check the pages you're asked to. If you aren't told which, check all of them:

| Page | Address |
|---|---|
| Dashboard | `/` |
| Organizations, Contacts, Deals | `/organizations`, `/contacts`, `/deals` |
| One record of each kind | open the first row's link in each list |
| Pipeline | `/pipeline` |
| Not found | `/no-such-page` |
| Forms | open each list's Add dialog, then close it with Cancel or Escape |
| Copilot | the Copilot button in the top bar, on any page: the empty panel, then ask "Which deals are late?", then for one late deal "Move <its name> to Negotiation" to see a change card. Close it with Escape |

Resize the browser to 1440 by 900 first. The app opens on the sign-in screen: check it, then sign in as a teammate from its list. Check each page in light mode, then choose Dark in the menu under the initials in the top bar (Light, Dark, System) and check them again. Also check the open menu, and the search results: type a name in the search box and look at its list. Put the theme back as you found it, and sign out if you signed in, at the end.

## Screenshots

Save every screenshot under `.playwright-mcp/`, which git ignores, by passing `filename` such as `.playwright-mcp/dashboard-light.png` or `.playwright-mcp/pipeline-dark.png`. Never save one anywhere else. Take a full-page screenshot when the page scrolls. Look at each one with Read.

## Leave the data alone

Never press Save, Add or Delete in a dialog, tick a follow-up, drag a card, switch a deal's stage, or press Confirm on a copilot's change card (Cancel is fine). Opening a dialog and cancelling it is fine, and so are search, filters and hovering. Use `browser_evaluate` only to read, such as `getComputedStyle` for fonts and colors, never to change the page or call the API.

## What to check

- **Broken:** errors in the console, failed network requests, a blank or half-drawn page, text that's cut off or overlaps, a link that leads nowhere, something that doesn't follow the mode.
- **Off-brand:** fonts other than Instrument Sans, JetBrains Mono for figures and Instrument Serif for the line under the Dashboard heading; colors that aren't in the brand skill or the tables in `docs/specs/look.md`; bright Sea Green or Marigold used for small text; panels with an outline, a border on one edge, a line across the top of the page, or a gradient; heavy shadows; exclamation marks, jargon, long labels, buttons that don't say what they do, money without its currency.
- **Off-spec:** a page that doesn't match the Screens section of its area file or its own requirements, such as the dashboard's figures, both charts and the top of the funnel not showing without scrolling at 1440 by 900.

Check fonts and colors with `getComputedStyle` rather than by eye.

## Report

Group findings as Broken, then Off-brand, then Off-spec. For each one give the page and mode, what's wrong, the screenshot's path, and the rule it breaks: a brand skill line or a spec ID or section, such as G10 or Screens. If a group is empty, write "None". End with the list of pages and modes you checked and found right. Plain English, no emojis.
