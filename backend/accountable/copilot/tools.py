"""The tools the model can ask for. Read tools call the same functions as the API's routes; change tools only
name a change for changes.propose, and never save it (K5). There's no tool to delete (K6)."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Literal

from pydantic import ValidationError, validate_call

from accountable import clock, contacts, dashboard, db, deals, organizations, pipeline, search, timelines
from accountable.copilot import changes
from accountable.errors import Invalid, NotFound, field_messages
from accountable.routes.checks import RecordId

FOLLOW_UP_DAYS = 14

# Where a record found under each key has its page, so every record the model sees carries its address (K4).
FOLDERS = {
    "organization": "organizations",
    "organizations": "organizations",
    "contact": "contacts",
    "contacts": "contacts",
    "deal": "deals",
    "deals": "deals",
    "cards": "deals",
}


class ToolProblem(Exception):
    """A request the model can fix, such as a missing argument or an id that doesn't exist."""


@dataclass(frozen=True)
class Tool:
    name: str
    arguments: str
    does: str
    run: Callable


def _today() -> dict:
    today = clock.today()
    return {"today": today, "weekday": today.strftime("%A")}


def _search(text: str) -> dict:
    return addressed(search.search(text))


def _organizations() -> list[dict]:
    return addressed(organizations.list_all(), "organizations")


def _contacts() -> list[dict]:
    return addressed(contacts.list_all(), "contacts")


def _deals() -> list[dict]:
    return addressed(deals.list_all(), "deals")


def _organization(id: RecordId) -> dict:
    return addressed(organizations.get(id), "organizations")


def _contact(id: RecordId) -> dict:
    return addressed(contacts.get(id), "contacts")


def _deal(id: RecordId) -> dict:
    return addressed(deals.get(id), "deals")


TIMELINES = {"organization": timelines.for_organization, "contact": timelines.for_contact, "deal": timelines.for_deal}


def _timeline(record: Literal["organization", "contact", "deal"], id: RecordId) -> list[dict]:
    return addressed(TIMELINES[record](id))


def _follow_ups(until: date | None = None) -> list[dict]:
    with db.read() as connection:
        return addressed(timelines.follow_ups(connection, until or clock.today() + timedelta(days=FOLLOW_UP_DAYS)))


def _board() -> dict:
    return addressed(pipeline.board())


def _dashboard() -> dict:
    return addressed(dashboard.dashboard())


READS = {
    tool.name: tool
    for tool in (
        Tool("today", "{}", "Today's date and weekday.", _today),
        Tool(
            "search",
            '{"text": str}',
            "Organizations, contacts and deals whose name has the text: up to 5 of each, and how many there are.",
            _search,
        ),
        Tool(
            "list_organizations",
            "{}",
            "Every organization, with its contacts, open deals and open value.",
            _organizations,
        ),
        Tool(
            "list_contacts",
            "{}",
            "Every contact, with their organization, status, last activity and next follow-up.",
            _contacts,
        ),
        Tool(
            "list_deals",
            "{}",
            "Every deal, with its stage, value, probability, close date and days late (0 if not late).",
            _deals,
        ),
        Tool("get_organization", '{"id": int}', "One organization, with its contacts and deals.", _organization),
        Tool(
            "get_contact",
            '{"id": int}',
            "One contact, with their deals, and who added and last changed them.",
            _contact,
        ),
        Tool("get_deal", '{"id": int}', "One deal, and who added and last changed it.", _deal),
        Tool(
            "get_timeline",
            '{"record": "organization" | "contact" | "deal", "id": int}',
            "A record's timeline, newest first: activities, follow-ups and changes of stage, with who did each.",
            _timeline,
        ),
        Tool(
            "follow_ups",
            '{"until": "YYYY-MM-DD"} (optional, 14 days from today if left out)',
            "The follow-ups not done and due by that day, including overdue ones, soonest first.",
            _follow_ups,
        ),
        Tool("pipeline", "{}", "The pipeline's six columns, their totals and their deals in order.", _board),
        Tool(
            "dashboard",
            "{}",
            "The dashboard: won this month and in 12 months, open value, expected revenue, each month, "
            "each stage, the funnel, follow-ups due in 14 days, recent activity, and how many deals are late.",
            _dashboard,
        ),
    )
}

ORGANIZATION_FIELDS = '"name": str, "website": str, "industry": str, "notes": str'
CONTACT_FIELDS = (
    '"name": str, "email": str, "phone": str, "job_title": str, "organization_id": int, '
    '"status": "lead" | "qualified" | "customer"'
)
DEAL_FIELDS = (
    '"name": str, "organization_id": int, "contact_id": int, '
    '"stage": "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost", '
    '"value": int (whole dollars), "probability": int (0 to 100), "close_date": "YYYY-MM-DD"'
)
ACTIVITY_FIELDS = (
    '"type": "note" | "call" | "email", "description": str, '
    '"happened_at": "YYYY-MM-DDTHH:MM:SSZ", "follow_up_on": "YYYY-MM-DD"'
)

# Each change tool is named after its kind in changes.KINDS.
CHANGES = {
    "add_organization": f"{{{ORGANIZATION_FIELDS}}}. Only name is required.",
    "edit_organization": f'{{"id": int, {ORGANIZATION_FIELDS}}}. Only the fields that change.',
    "add_contact": f"{{{CONTACT_FIELDS}}}. Only name is required.",
    "edit_contact": f'{{"id": int, {CONTACT_FIELDS}}}. Only the fields that change.',
    "add_deal": f"{{{DEAL_FIELDS}}}. name, value and close_date are required.",
    "edit_deal": f'{{"id": int, {DEAL_FIELDS}}}. Only the fields that change.',
    "move_deal": '{"id": int, "stage": "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost"}',
    "log_activity": (
        f'{{{ACTIVITY_FIELDS}, "contact_id": int, "deal_id": int}}. type, description and exactly one of '
        "contact_id or deal_id are required. happened_at is now if left out."
    ),
    "edit_activity": f'{{"id": int, {ACTIVITY_FIELDS}, "done": bool}}. Only the fields that change.',
    "mark_follow_up_done": '{"id": int}, the activity\'s id',
}


def describe() -> str:
    """The tools, one a line, for the model's instructions."""
    reads = [f"- {tool.name} {tool.arguments}: {tool.does}" for tool in READS.values()]
    proposals = [f"- {name} {arguments}" for name, arguments in CHANGES.items()]
    return "Tools that read:\n" + "\n".join(reads) + "\n\nTools that propose a change:\n" + "\n".join(proposals)


def read(name: str, arguments: object) -> object:
    """What a read tool found. Raises ToolProblem."""
    if not isinstance(arguments, dict):
        raise ToolProblem("arguments must be a JSON object.")
    try:
        return validate_call(READS[name].run)(**arguments)
    except ValidationError as error:
        explained = _explained(field_messages(error.errors()))
        raise ToolProblem(f"{explained} {name} takes {READS[name].arguments}.") from None
    except NotFound:
        raise ToolProblem("No record has that id. Search for it first.") from None


def propose(name: str, arguments: object) -> dict:
    """The card for a change tool's request. Raises ToolProblem."""
    if not isinstance(arguments, dict):
        raise ToolProblem("arguments must be a JSON object.")
    values = dict(arguments)
    record_id = values.pop("id", None)
    if name == "mark_follow_up_done":
        values = {"done": True, **values}
    try:
        return changes.propose(name, record_id, values)
    except Invalid as error:
        raise ToolProblem(_explained(error.fields)) from None
    except NotFound:
        raise ToolProblem("No record has that id. Search for it first.") from None


def _explained(fields: dict[str, str]) -> str:
    return " ".join(f"{field}: {message}" for field, message in fields.items()) or "These arguments aren't valid."


def addressed(value: object, folder: str | None = None) -> object:
    """The value with an address, such as /deals/12, on every organization, contact and deal in it (K4)."""
    if isinstance(value, list):
        return [addressed(item, folder) for item in value]
    if not isinstance(value, dict):
        return value
    folder = FOLDERS.get(value.get("kind"), folder)  # A timeline entry's record says what it is.
    found = {key: addressed(item, folder if key == "results" else FOLDERS.get(key)) for key, item in value.items()}
    if folder and "id" in value and "name" in value:
        found["address"] = f"/{folder}/{value['id']}"
    return found
