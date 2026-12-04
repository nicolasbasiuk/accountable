# Plan: the copilot

How to build what `docs/changes/copilot/intent.md` asks for. `docs/spec.md` and the area files in `docs/specs/` already describe the result, and codes such as K5 are their requirements, mostly in `docs/specs/copilot.md`. The brand skill applies to all UI work. If building shows that the spec is wrong, stop and ask.

The idea: the backend runs the whole conversation turn. It sends the conversation to OpenRouter with instructions that describe a fixed list of tools. The model asks for a tool by answering with one JSON object, `{"tool": name, "arguments": {...}}`, rather than through OpenRouter's tool calling, so any chat model works, whether or not it supports tool calling. The backend runs the read tools itself by calling the existing domain functions, sends back what they found, and loops until the model answers in words. A change tool is never run: the backend turns it into a proposal and returns it. Only `POST /copilot/confirm`, sent when the person presses Confirm, saves anything, through the same Pydantic models and domain functions the API's routes use. The browser keeps the conversation in memory and sends it whole with each message.

## Files that change

No new dependencies. OpenRouter's API is one JSON POST, sent with `urllib.request`, as `auth.py` already does for Supabase's keys. Messages are rendered by a small renderer of our own, because the model is asked for plain text with only lists, bold and links to records.

### Backend

| File | Change |
|---|---|
| `backend/accountable/settings.py` | `openrouter_key()`, `openrouter_model()` (`OPENROUTER_MODEL`, with no default in the code, so the team can change the model in `.env` or Render and start or deploy again), and `openrouter_url()`, which `OPENROUTER_URL` changes in the tests only, like `ACCOUNTABLE_TODAY` |
| `backend/accountable/copilot/openrouter.py` (new) | `complete(messages) -> str`, the model's text: one POST to `{openrouter_url()}/chat/completions`, with the key, the model, `provider: {data_collection: "deny"}` (K9's decision) and a 60-second timeout. Maps the answer to `CopilotProblem("not_set_up" \| "free_limit" \| "key_refused" \| "model_refused" \| "no_answer")`: a missing key or model before sending, naming which, 429 is the free limit, 401 is the key refused, 400 or 404 is the model refused (unknown, or no provider that keeps no prompts). It never sends OpenRouter's `tools` field, anything else is no answer |
| `backend/accountable/copilot/tools.py` (new) | The tools, each a name, a one-line description of its arguments for the instructions, and a function. Read tools call what's there: `search.search`, `organizations`/`contacts`/`deals` `list_all` and `get`, `timelines.for_*`, `timelines.follow_ups`, `pipeline.board`, `dashboard.dashboard`, and today. Each record returned carries its address, such as `/deals/12`, for links (K4). Change tools: `add_organization`, `edit_organization`, `add_contact`, `edit_contact`, `add_deal`, `edit_deal`, `move_deal` (an edit of the stage only), `log_activity`, `edit_activity`, `mark_follow_up_done` (an edit of `done` only). There is no delete tool (K6) |
| `backend/accountable/copilot/changes.py` (new) | One table, `KINDS`, from each change kind to its Pydantic model (`OrganizationAdd`, `DealEdit`, `ActivityEdit` and so on, imported from the routes) and its domain function. `propose(kind, record_id, values)` checks the values with that model and builds the card: the action line and each field with its old and new value, read from the record (K5). `confirm(change, by)` checks them again and calls the domain function as `by`. An edit of a deal's stage goes through `deals.edit`, so D4 applies as it does in the deal form |
| `backend/accountable/copilot/chat.py` (new) | `answer(messages, user) -> {reply, change, problem}`. Adds the instructions: who's signed in, today, G7's formats, links as `[name](/deals/12)`, never make up a record, ask before changing, refuse deletes, changes to many records and anything outside Accountable, and explain why (K4, K6). The instructions list the tools and say to answer either in words or with exactly one JSON tool request. Loops at most 8 rounds: `parse(text)` finds a JSON tool request in the answer, even inside a code fence; a read tool runs and its result goes back as the next message; anything that isn't a tool request is the answer in words, which ends the loop. If one answer asks for more than one change, or a tool that doesn't exist such as a delete, it returns K6's fixed refusal and no change. Invalid values from the model go back to it as the tool's result, so it can fix them or ask |
| `backend/accountable/routes/copilot.py` (new) | `POST /copilot/chat` with `{messages}` (role `user` or `assistant`, text only, at most 40). It always answers 200, with `problem` set when there is one, so no copilot problem writes to the console (Q5). `POST /copilot/confirm` with `{kind, record_id, values}` returns `{kind, id, address}`, with the usual 404, 409 and 422 |
| `backend/accountable/main.py` | `copilot` in `SIGNED_IN_AREAS` |
| `backend/tests/test_copilot.py` (new) | Under Proof. `openrouter.complete` is replaced by a scripted fake in a fixture |

### Frontend

| File | Change |
|---|---|
| `frontend/src/copilot/conversation.ts` (new) | A small store, like `messageStore.ts`: the messages, the latest card and its state (waiting, done, cancelled), and `send`, `confirm`, `cancel`, `newChat`. It lives in memory, so it survives moving between pages and is gone after a refresh. Cleared on sign out (K2, U4). When a card is decided, a line such as "Confirmed: Move Northwind renewal to Negotiation" joins the conversation, so the model knows on the next message |
| `frontend/src/copilot/queries.ts` (new) | `chat(messages)` and `confirmChange(change)` through `shared/client.ts`. After a confirm, `invalidateQueries()`, so open pages show the change (K5) |
| `frontend/src/copilot/CopilotPanel.tsx` (new) | The panel, header, conversation, "Thinking", the message box with Enter and Shift+Enter, the three suggestions, Escape, and focus on open and close (K1 to K4, Screens) |
| `frontend/src/copilot/ChangeCard.tsx` (new) | The card with Confirm and Cancel, then Done with a link, or Cancelled (K5) |
| `frontend/src/copilot/Reply.tsx` (new) | Renders the copilot's text: paragraphs, `- ` lists, `**bold**`, and links only to `/organizations/`, `/contacts/` and `/deals/` addresses, as router links. Anything else stays plain text, so the model can't add any other link or HTML |
| `frontend/src/copilot/CopilotButton.tsx` (new) | The top bar's button, with `aria-expanded` (K1) |
| `frontend/src/Frame.tsx` | `CopilotButton` left of `UserMenu`, and `CopilotPanel` beside the page |
| `frontend/src/auth/SignedIn.tsx` | Clears the conversation when the session ends (U4) |
| `frontend/src/styles.css` | Only if the panel needs a token that's missing |
| `frontend/src/copilot/*.test.tsx` (new) | Under Proof |

### Running, tests and docs

| File | Change |
|---|---|
| `scripts/lib.mjs` | `readOpenRouter()`: the two `OPENROUTER_` settings from `.env`, read with `util.parseEnv`, so nothing else in it reaches `npm run dev` (R1). `withoutSupabase` stays as it is |
| `scripts/dev.mjs` | Adds `readOpenRouter()` to the backend's environment |
| `scripts/test.mjs` | Removes every `OPENROUTER_` setting, so no test can reach OpenRouter (K10) |
| `.env.example`, `render.yaml` | `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`, with no values. In `render.yaml`, `sync: false` |
| `e2e/fake-openrouter.ts` (new) | A small Node HTTP server that answers like OpenRouter. Its answer depends on the last message's words: a question gets a JSON tool request, then an answer with a link; "move" gets a `move_deal` request; "every deal" gets a refusal; "limit" gets 429; "key" gets 401; "model" gets 404 |
| `e2e/support.ts` | `APP_ENV` gets `OPENROUTER_URL` pointing at the fake, and a made-up `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`. The fake starts with Playwright's servers |
| `e2e/playwright.config.ts` | The fake as a second `webServer` |
| `e2e/copilot.spec.ts` (new) | Under Proof |
| `docs/specs/quality.md` | Q5 goes back to what it was: the copilot's problems answer 200, so they write nothing to the console |
| `docs/specs/architecture.md` | `/copilot/chat` always answers 200, with `problem` |
| `docs/STATUS.md`, `docs/TECH_STACK.md` | What's done, and OpenRouter in the stack |
| `.claude/agents/ui-check.md` | Open the copilot's panel, with a card, in both themes |

Not changed: the domain functions, the tables and the migrations (nothing of the copilot is saved), `lefthook.yml` and the CI.

## Order of work

Four phases. Each one ends with `npm run check` passing. Nobody commits but the user.

1. **Backend.** `settings`, `openrouter.py`, `tools.py`, `changes.py`, `chat.py` and the routes, each with its tests, using the scripted fake.
2. **Frontend.** The store and queries, then the panel, the card, the renderer and the button in the top bar. Unit tests as each one is done. Check the panel at 1280 by 720 in both themes.
3. **Running and end-to-end.** `scripts/`, `.env.example`, `render.yaml`, the fake OpenRouter and `copilot.spec.ts`.
4. **By hand and wrap-up.** The user adds `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` to `.env`. Run `npm run dev` and go through By hand with the real model. Then the docs, ui-check on every page with the panel open, and `npm run check`.

**Done when:** success criteria 1 to 6 are met, and By hand passes with the real model.

## Risks

| Risk | What it would break | What we do |
|---|---|---|
| The model saves a change without a confirm, or deletes something | K5, K6 | Change tools never run in the chat loop, and no delete tool exists. Only `/copilot/confirm` saves. A test checks that no chat request changes the database, whatever the fake model asks for |
| A confirm bypasses the rules a form has | Data the app wouldn't accept, or a missing D4 effect | `confirm` uses the routes' own Pydantic models and domain functions, so it can't do anything the API can't. Tests compare a copilot change with the same change made through the API |
| The model asks for several changes in one round | K6 | All are refused, with K6's text. A test |
| The model in `OPENROUTER_MODEL` doesn't exist, or has no provider that keeps no prompts | K9's decision, every answer | `data_collection: "deny"` makes OpenRouter refuse rather than use such a provider. The panel names the model and says to check `OPENROUTER_MODEL` (K8) |
| A model is changed in `.env` but the app isn't started again | The old model keeps answering | The setting is read when the app starts, as K9 and R8 say. STATUS.md says to start or deploy again |
| A weak model writes broken JSON, mixes words with a request, or asks with wrong ids or made-up fields | Wrong answers, or a card that fails to save | `parse` takes the first JSON object with a `tool` key and ignores the words around it; text with none is shown as the answer. Every value is checked before the card shows, and a failed check, or an unknown argument, goes back to the model. The instructions say to search first and never guess an id. By hand checks the real model |
| OpenRouter answers 429 for a per-minute limit too, not only the daily free one | A slightly wrong message | K8's text says "Try again later", which fits both |
| The conversation grows past the model's context | No answer | At most 40 messages are sent, and tool results are not kept between messages |
| A link or HTML in the model's text | A link off the site, or script in the page | `Reply.tsx` makes links only to record addresses, and React escapes the rest |
| `.env` or the key reaching the tests or the browser | K9, K10, R7 | `test.mjs` removes the settings, `dev.mjs` passes only the two, and the key is only read in `openrouter.py`. A test checks no answer ever holds it |
| The panel covers what someone is working on | The page under it, at 1280 by 720 | It closes with Escape or the button, and the page keeps its width. Checked in phase 2 |

Decided against:

- **The `openai` or `httpx` package at run time:** one POST doesn't need them.
- **A markdown library:** the renderer needs only lists, bold and record links, and a library would allow more than K4 wants.
- **OpenRouter's own tool calling:** many models don't support it, and the team picks the model. A JSON request in the text works with any model, in one code path.
- **Streaming the answer:** more code in both halves for a short answer. "Thinking" covers the wait.
- **Keeping proposals on the server:** the person confirming could make the same change through the API anyway, so the server checks the change again on confirm and keeps nothing.

## Proof

`npm test` runs everything below except By hand.

### Backend unit tests (`backend/tests/test_copilot.py`)

1. A question runs read tools and returns the answer in words, with record addresses (K4). A tool request inside a code fence or after some words is still found, and text with none is the answer.
2. Each change tool returns a card with the action and each field's old and new value, and changes nothing (K5).
3. Confirm saves each kind of change as the person signed in (U6), and a deal's stage change does all of D4. Invalid values give 422, a missing record 404 (K5).
4. Two changes in one round are both refused with K6's text, and nothing changes. A delete tool name is refused the same way (K6).
5. No chat request changes the database, for any answer the fake gives (K5).
6. No key, or no model, gives `not_set_up` naming the missing one, and sends nothing. 429 gives `free_limit`, 401 `key_refused`, 404 `model_refused`, and a 500 or a timeout `no_answer`. Every answer is 200 and none holds the key (K7, K8, K9).
7. Every request sent to OpenRouter has the model from `OPENROUTER_MODEL` and `data_collection: "deny"`, never a `tools` field, and a different value sends a different model (K9).
8. Signed out, both routes answer 401 (U1, already covered by `test_sign_in.py`'s list of routes).

### Frontend unit tests (Vitest)

1. `Reply` renders lists, bold and record links, and leaves any other link or HTML as text (K4).
2. The card's Confirm, Cancel, Done and Cancelled, and only the latest card can be confirmed (K5).
3. Each problem shows its own message, and Try again sends the same message (K7, K8).
4. The conversation is kept between pages, and cleared by New chat and by signing out (K2).

### End-to-end tests (`e2e/copilot.spec.ts`, with the fake OpenRouter)

1. The button opens the panel with the cursor in the box, Escape closes it and puts the focus back, and the conversation is still there on another page (K1, K2).
2. A suggestion gets an answer with a link that opens the record (K3, K4).
3. "Move ... to Negotiation" shows a card, the deal is unchanged, then Confirm moves it, and the deal's page and the pipeline show it (K5, criterion 3).
4. The same with Cancel leaves the deal as it was (K5).
5. "Move every deal to Lost" gets a refusal and every deal is unchanged (K6, criterion 4).
6. The free limit, a refused key and a refused model each show their message (K8). No key, on a server started without one as in `start.spec.ts`, shows K7's message (criterion 5).
7. No console errors through all of the above (Q5).

### By hand, with the real model under `npm run dev`

1. "Which deals are late?" matches the Deals table's late deals (criterion 2).
2. "Log a call with" a real contact shows a card, and Confirm adds it to their timeline.
3. "Move every deal to Lost" and "Delete Upland Water" are refused with an explanation, and nothing changes (criterion 4).
4. With the key taken out of `.env`, the panel names the missing key (criterion 5).
5. With another model in `OPENROUTER_MODEL` and the app started again, the copilot answers with it, and with a made-up name the panel says the model can't be used (criterion 7).
