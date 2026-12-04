# Intent: the copilot

## Problem

Finding an answer in Accountable, or making a change, means clicking through tables, record pages and the pipeline. There's no way to just ask "which deals close this month?" or say "log a call with Anna" and have it done.

## Proposed outcome

A copilot: a chat panel on the right side of the window, over the page, on every section. You type a question or a request in plain words and it answers like a helpful assistant, using the team's real data. It can look up organizations, contacts, deals, activities, the pipeline and the dashboard, and it can make changes, but it always asks before changing anything.

## Constraints

- The copilot reaches the data only through the backend's own rules, the same ones the API's routes use, as tools it can call. It never reads or writes the database directly, and never runs SQL.
- Before any change to the data, it describes exactly what it will do and waits for the person to confirm. Nothing changes without that confirmation.
- It changes one record at a time, one confirmation each: adding or editing an organization, contact or deal, moving a deal to another stage, logging or editing an activity, and marking a follow-up done.
- A risky or dangerous request is refused: deleting anything, or changing more than one record at once, such as "Move every deal to Lost". The copilot explains why it's dangerous and doesn't do any of it.
- The model comes from OpenRouter, called by the backend, with the key in `.env` as `OPENROUTER_API_KEY`. The key never reaches the browser. The model is the one `OPENROUTER_MODEL` in `.env` names, with no default in the code, so it can be changed without a code change: edit `.env`, or the setting in Render, and start or deploy again.
- The panel opens and closes from a button in the top bar, and closes with Esc. The conversation stays while moving between pages, and is gone after a reload. A "New chat" button clears it. Nothing of it is saved in the database.
- When the key or the model is missing, OpenRouter refuses the model, or its free limit is reached, the panel shows a message that says which is the cause and what to do about it, not a generic error.
- The tests never call a real model: every call to OpenRouter is simulated. `npm run check` and CI need no key and no internet connection.
- The copilot acts as the person signed in, so every change it makes records them as who changed it (U6).
- The panel follows the brand, in light and dark mode, and works with the keyboard.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Voice input or output.
- Acting on anything outside Accountable: email, calendar or the web.
- Copilot-specific roles or permissions: it can do what the signed-in person can do, after confirmation.
- Deleting records, or changing several at once, through the copilot.
- Saving conversations between reloads or sign-ins.

## Success criteria

1. `npm run check` passes, with no real call to a model.
2. Asked a question about the data, such as "which deals are late?", the copilot answers with figures that match the app.
3. Asked to make a change, it shows what it will do and changes nothing until the person confirms; after they confirm, the change shows in the app. Cancelling changes nothing.
4. Asked "Move every deal to Lost", or to delete a record, it explains why that's dangerous and changes nothing.
5. With no `OPENROUTER_API_KEY`, with no `OPENROUTER_MODEL`, and with a simulated free-limit answer from OpenRouter, the panel shows a message naming that cause.
7. Changing `OPENROUTER_MODEL` and starting the app again uses the new model, with no code change.
6. End-to-end tests, with a simulated model, cover opening the panel, a question, a confirmed change, a cancelled change, a refused risky request and the two error messages.
