# Spec: Copilot

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| How the copilot reaches the data | Through tools the backend gives the model, each one calling the same functions the API's routes use, with the same rules (D4, X1, U6). The model never sees the database, SQL or the API's addresses |
| Who decides that a change happens | The person, never the model. A tool that would change data only proposes the change. Nothing is saved until the person presses Confirm, which the browser sends to the server as a request of its own (K5) |
| Where "dangerous" is enforced | In code, not only in the model's instructions. There's no tool to delete, and every change tool takes exactly one record. If the model proposes more than one change in one answer, the server refuses them all (K6) |
| Where the conversation lives | In the browser's memory only. Each message sends the conversation so far, so the server keeps nothing between messages and nothing goes in the database |
| Which model | A free OpenRouter model that supports tool calling, named in the plan, unless `OPENROUTER_MODEL` names another (K9). The team's real data goes to it, so the plan picks one whose provider doesn't log prompts or train on them, and checks it calls tools reliably |
| `npm run dev` was fully offline and never read `.env` | Approved: it reads only `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` from `.env`, and calls OpenRouter only when someone messages the copilot. Everything else still works offline (R1, R2) |
| What the panel covers | It sits over the page, which keeps its width, so no table or board has to fit a narrower space at 1280 pixels (Q1) |

## Requirements

- **K1** A Copilot button in the top bar on every page, just left of your initials, opens and closes the panel. A screen reader names it "Copilot", and says whether the panel is open. Opening it puts the cursor in the message box. Escape, with the focus in the panel, closes it and puts the focus back on the button. Close in the panel's header does the same.
- **K2** The panel stays open, with its conversation, while moving between pages, and the page under it can still be used. The conversation is gone after a refresh or signing out (U4). New chat, in the panel's header, empties it, and cancels a change waiting for Confirm.
- **K3** A new conversation says "Ask about your organizations, contacts, deals and follow-ups, or ask for a change. I'll check with you before changing anything." Under it, three suggestions: "Which deals are late?", "What follow-ups are due this week?" and "How is the pipeline doing?". Pressing one sends it.
- **K4** Enter sends the message and Shift+Enter starts a new line. While the copilot is answering, the message box stays editable but Send waits, and the conversation shows "Thinking". An answer uses the data as it is when the message is sent, today as in G8, money and dates as in G7, and names who added or changed a record as U6 does. Every record it names is a link to its page. If it can't find what was asked, it says so, and never makes up a record or a figure.
- **K5** The copilot can change one record at a time: add or edit an organization, a contact or a deal, move a deal to another stage, log or edit an activity, and mark a follow-up done. It first shows the change in the conversation as a card: what it will do, such as "Move Northwind renewal from Proposal to Negotiation", then each field it will set, with the old value and the new one, then Confirm and Cancel. Confirm saves it as the person signed in (U6), with the same rules as the same change made by hand, such as D4's for a change of stage. The card then says "Done", with a link to the record, and the open pages show the change at once. Cancel saves nothing, and the card says "Cancelled". Only the latest card can be confirmed: sending another message, or New chat, cancels it.
- **K6** It refuses, explains why, and changes nothing when asked to delete anything, or to change more than one record at once, such as "Move every deal to Lost" or "Mark all follow-ups done". The explanation says what would be lost or hard to undo, and how to do it in the app instead, one record at a time. A request that's partly dangerous is refused whole. It also refuses anything outside Accountable, such as sending an email.
- **K7** When `OPENROUTER_API_KEY` is missing or empty, the panel says "The copilot isn't set up: OPENROUTER_API_KEY is missing. Add it to .env and start the app again." and sends nothing to OpenRouter. On Render, the message says to add it in Render's dashboard instead. The rest of the app works as before.
- **K8** When OpenRouter says the free limit is reached, the panel says "OpenRouter's free limit has been reached. Try again later, or add credits to your OpenRouter account." When OpenRouter refuses the key, it says the key was refused and to check `OPENROUTER_API_KEY`. When OpenRouter or the model fails in any other way, or takes longer than 60 seconds, it says the copilot couldn't answer and offers Try again, which sends the same message. In each case the conversation so far is kept, and nothing has changed.
- **K9** The backend calls OpenRouter; the browser never does, and the key never reaches it. `OPENROUTER_MODEL` names the model, or the plan's free one when it's missing. What's sent to OpenRouter is the conversation and what the tools found, and nothing about the person but their name.
- **K10** The tests never call OpenRouter. They point the copilot at a stand-in on the computer that gives scripted answers, including tool calls, a free-limit answer and a refused key, so `npm run check` and CI need no key and no internet.

## Screens

- **Copilot button:** in the top bar, left of your initials, a 32-pixel round button with Lucide's `sparkles` icon in the text color. While the panel is open it's Sea Green with a Midnight icon.
- **Panel:** on the right, under the top bar, 400 pixels wide, as tall as the window below the top bar less 16 pixels, and 16 pixels from the right edge, rounded, no outline, with a dialog's soft shadow over the page. White in light mode, black in dark mode. Header: "Copilot", then New chat and Close as icon buttons with their names for a screen reader. Then the conversation, which scrolls and keeps the newest message in view, then the message box, rounded, with Send beside it. It opens by sliding in from the right, briefly, or at once when the computer asks for reduced motion (Q4).
- **Messages:** the person's on the right, in a rounded block of the page's color with the text color. The copilot's on the left, with no block, in the text color, with short lists and bold where they help, and figures in JetBrains Mono. "Thinking" is in the secondary text color.
- **Change card:** inside the conversation, the page's color, rounded, no outline. The action in semi-bold, then the fields as "Stage: Proposal → Negotiation", values in JetBrains Mono where they're money, percentages or dates. Confirm is the main button, Sea Green, and Cancel a plain one. Once decided, the buttons are replaced by "Done" in the small green text, or "Cancelled" in the secondary text color.
- **Problems:** K7 and K8's messages show in the conversation as a message from the copilot, in the small coral text color, with Try again where K8 offers it.
