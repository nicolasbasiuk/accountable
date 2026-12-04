"""One turn of the conversation: the model reads through tools until it answers in words or proposes one change.

The model asks for a tool with a JSON object in its answer, rather than OpenRouter's tool calling, so any chat
model works. Nothing here saves anything: a change only becomes a card for the person to confirm (K5)."""

import json
import time
from datetime import date

from accountable import clock
from accountable.copilot import openrouter, tools
from accountable.users import User

MAX_ROUNDS = 8

# K6: fixed, so whatever the model wrote, a dangerous request gets the same plain refusal.
REFUSAL = (
    "I can't do that. Deleting a record, or changing many at once, can lose data that can't be brought back, "
    "such as a deal's history of stages or a contact's timeline, and one mistake would reach every record it "
    "touched. I change one record at a time, and only after you confirm it. To do this, open each record in "
    "the app and change or delete it there, one at a time."
)

CHANGE_PROPOSED = "Here's the change. Nothing is saved until you confirm it."


def instructions(user: User) -> str:
    today = clock.today()
    return f"""You are the copilot in Accountable, a sales CRM for a small team. You help {user.name}, who is signed in, \
by answering questions about the team's organizations, contacts, deals, activities, follow-ups, pipeline and \
dashboard, and by proposing changes to them. Today is {today.strftime("%A")}, {_shown(today)}.

To use a tool, answer with exactly one JSON object and nothing else: {{"tool": "<name>", "arguments": {{...}}}}. \
You'll get its result in the next message. Otherwise answer in words, for the person.

{tools.describe()}

Rules:
- Use only what the tools return. Never make up a record, an id or a figure. If you can't find something, say so.
- Never guess an id: search or list first.
- Money is whole US dollars, such as $125,000. Dates read like Nov 24, 2026.
- Name every organization, contact and deal you mention as a link to its address, such as [Northwind renewal](/deals/12).
- Answer briefly, in plain text. You may use "- " lists and **bold**, and nothing else.
- To change data, ask for exactly one change tool. It doesn't save anything: the person sees the change and \
confirms or cancels it. Never say a change was made unless the conversation says it was confirmed.
- Change one record at a time. Refuse to delete anything, to change more than one record at once (such as \
"move every deal to Lost" or "mark all follow-ups done"), and anything outside Accountable, such as sending \
an email. Explain what would be lost or hard to undo, and how to do it in the app instead, one record at a time.
- A deal's stage changes D4's way: it takes the stage's usual probability, and Won or Lost sets its close date \
to today. Moving to Won makes its main contact a customer."""


def answer(messages: list[dict], user: User) -> dict:
    """{reply, change, problem}: the answer in words, at most one proposed change, or why there's no answer."""
    conversation = [{"role": "system", "content": instructions(user)}, *messages]
    deadline = time.monotonic() + openrouter.TIMEOUT_SECONDS
    try:
        for _ in range(MAX_ROUNDS):
            left = deadline - time.monotonic()
            if left <= 0:
                raise openrouter.no_answer()
            text = openrouter.complete(conversation, timeout=left)
            requests, words = parse(text)
            if not requests:
                return _answered(text.strip())
            if _dangerous(requests):
                return _answered(REFUSAL)
            change = next((request for request in requests if request["tool"] in tools.CHANGES), None)
            if change:
                try:
                    return _answered(words or CHANGE_PROPOSED, tools.propose(change["tool"], change["arguments"]))
                except tools.ToolProblem as problem:
                    results = _result(change["tool"], problem=str(problem))
            else:
                results = "\n\n".join(_read(request) for request in requests)
            conversation += [{"role": "assistant", "content": text}, {"role": "user", "content": results}]
        raise openrouter.no_answer()
    except openrouter.CopilotProblem as problem:
        return {"reply": None, "change": None, "problem": problem.as_answer()}


def parse(text: str) -> tuple[list[dict], str]:
    """The tool requests in a model's answer, even in a code fence or among words, and the words left around them."""
    decoder = json.JSONDecoder()
    requests, words, start, at = [], [], 0, text.find("{")
    while at != -1:
        try:
            found, end = decoder.raw_decode(text, at)
        except json.JSONDecodeError:
            at = text.find("{", at + 1)
            continue
        if isinstance(found, dict) and isinstance(found.get("tool"), str):
            requests.append({"tool": found["tool"], "arguments": found.get("arguments", {})})
            words.append(text[start:at])
            start = end
        at = text.find("{", end)
    words.append(text[start:])
    return requests, _without_fences("".join(words))


def _without_fences(text: str) -> str:
    lines = [line for line in text.splitlines() if not line.strip().startswith("```")]
    return "\n".join(lines).strip()


def _dangerous(requests: list[dict]) -> bool:
    """A tool that doesn't exist, such as a delete, or more than one change at once, refuses the whole request (K6)."""
    known = tools.READS.keys() | tools.CHANGES.keys()
    if any(request["tool"] not in known for request in requests):
        return True
    return sum(request["tool"] in tools.CHANGES for request in requests) > 1


def _read(request: dict) -> str:
    try:
        return _result(request["tool"], found=tools.read(request["tool"], request["arguments"]))
    except tools.ToolProblem as problem:
        return _result(request["tool"], problem=str(problem))


def _result(tool: str, found: object = None, problem: str | None = None) -> str:
    if problem:
        return f"{tool} failed: {problem}"
    return f"Result of {tool}:\n{json.dumps(found, default=_as_text, separators=(',', ':'))}"


def _as_text(value: object) -> str:
    return value.isoformat() if isinstance(value, date) else str(value)


def _shown(day: date) -> str:
    return f"{day.strftime('%b')} {day.day}, {day.year}"


def _answered(reply: str, change: dict | None = None) -> dict:
    return {"reply": reply, "change": change, "problem": None}
