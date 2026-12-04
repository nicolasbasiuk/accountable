"""The changes the copilot can propose, one record each, and saving one once the person confirms it (K5, K6).

Each kind is checked by the same model as the API's route, and saved by the same domain function, so a
confirmed change follows the same rules as the same change made by hand (D4, U6)."""

from dataclasses import dataclass
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ValidationError

from accountable import activities, clock, contacts, deals, organizations, stages
from accountable.errors import Invalid, NotFound, field_messages
from accountable.routes.activities import ActivityAdd, ActivityEdit
from accountable.routes.checks import EXACT
from accountable.routes.contacts import ContactAdd, ContactEdit
from accountable.routes.deals import DealAdd, DealEdit
from accountable.routes.organizations import OrganizationAdd, OrganizationEdit
from accountable.stages import STAGES


class StageMove(BaseModel):
    """A deal's edit of its stage only."""

    model_config = EXACT
    stage: Literal[STAGES]


class FollowUpDone(BaseModel):
    """An activity's edit that marks its follow-up done, and nothing else."""

    model_config = EXACT
    done: Literal[True]


@dataclass(frozen=True)
class Kind:
    model: type[BaseModel]
    record: str
    adds: bool


KINDS = {
    "add_organization": Kind(OrganizationAdd, "organization", adds=True),
    "edit_organization": Kind(OrganizationEdit, "organization", adds=False),
    "add_contact": Kind(ContactAdd, "contact", adds=True),
    "edit_contact": Kind(ContactEdit, "contact", adds=False),
    "add_deal": Kind(DealAdd, "deal", adds=True),
    "edit_deal": Kind(DealEdit, "deal", adds=False),
    "move_deal": Kind(StageMove, "deal", adds=False),
    "log_activity": Kind(ActivityAdd, "activity", adds=True),
    "edit_activity": Kind(ActivityEdit, "activity", adds=False),
    "mark_follow_up_done": Kind(FollowUpDone, "activity", adds=False),
}

DOMAINS = {"organization": organizations, "contact": contacts, "deal": deals, "activity": activities}

LINKS = {"organization_id": "organization", "contact_id": "contact", "deal_id": "deal"}

LABELS = {
    "name": "Name",
    "website": "Website",
    "industry": "Industry",
    "notes": "Notes",
    "email": "Email",
    "phone": "Phone",
    "job_title": "Job title",
    "organization_id": "Organization",
    "status": "Status",
    "stage": "Stage",
    "value": "Value",
    "probability": "Probability",
    "close_date": "Close date",
    "type": "Type",
    "description": "Description",
    "happened_at": "When",
    "follow_up_on": "Follow-up",
    "done": "Done",
    "deal_id": "Deal",
}

FORMATS = {
    "value": "money",
    "probability": "percent",
    "close_date": "date",
    "follow_up_on": "date",
    "happened_at": "time",
}

STATUS_NAMES = {"lead": "Lead", "qualified": "Qualified", "customer": "Customer"}
TYPE_NAMES = {"note": "Note", "call": "Call", "email": "Email"}
CHOICES = {"stage": stages.NAMES, "status": STATUS_NAMES, "type": TYPE_NAMES}


def propose(kind: str, record_id: int | None, values: dict) -> dict:
    """The card for a change: what it will do and each field's old and new value. Saves nothing.

    Raises Invalid or NotFound, with a message for the model to fix or ask about."""
    spec = _kind(kind)
    checked = _checked(spec, record_id, values)
    current = None if spec.adds else _current(spec.record, record_id)
    if kind == "mark_follow_up_done":
        _must_have_follow_up(current)
    will_set = _deal_effects(current, checked) if spec.record == "deal" else checked
    fields = _fields(spec.record, current, will_set)
    if not fields:
        raise Invalid({"values": "This changes nothing: every value is already as asked."})
    return {
        "kind": kind,
        "record_id": record_id,
        "values": _as_sent(spec, values),
        "action": _action(kind, spec, current, checked),
        "fields": fields,
    }


def confirm(kind: str, record_id: int | None, values: dict, by: str) -> dict:
    """Saves the change as the person who confirmed it (U6). Checked again, since the browser sends it back."""
    spec = _kind(kind)
    checked = _checked(spec, record_id, values)
    domain = DOMAINS[spec.record]
    if kind == "mark_follow_up_done":
        _must_have_follow_up(activities.get(record_id))
    if spec.adds:
        record_id = domain.add(checked, by)
    else:
        domain.edit(record_id, checked, by)
    return {"kind": kind, "id": record_id, "address": _address(spec.record, record_id)}


def _kind(kind: str) -> Kind:
    if kind not in KINDS:
        raise Invalid({"kind": "The copilot can't make this change."})
    return KINDS[kind]


def _checked(spec: Kind, record_id: int | None, values: object) -> dict:
    if spec.adds and record_id is not None:
        raise Invalid({"id": "A new record has no id yet."})
    if not spec.adds and record_id is None:
        raise Invalid({"id": "Give the id of the record to change."})
    try:
        body = spec.model.model_validate(values)
    except ValidationError as error:
        raise Invalid(field_messages(error.errors())) from None
    # As the routes do: an addition with every field, an edit with only those given.
    return body.model_dump(exclude_unset=not spec.adds)


def _as_sent(spec: Kind, values: dict) -> dict:
    """The values as JSON, with only those given, so confirming checks them as the route would."""
    return spec.model.model_validate(values).model_dump(mode="json", exclude_unset=True)


def _current(record: str, record_id: int) -> dict:
    """The record's values, by the same names as the change's fields."""
    found = DOMAINS[record].get(record_id)
    if record in ("contact", "deal"):
        found = {**found, **{f"{link}_id": (found.get(link) or {}).get("id") for link in ("organization", "contact")}}
    return found


def _must_have_follow_up(activity: dict) -> None:
    if not activity["follow_up_on"]:
        raise Invalid({"id": "This activity has no follow-up to mark done."})
    if activity["done"]:
        raise Invalid({"id": "This follow-up is already done."})


def _deal_effects(current: dict | None, values: dict) -> dict:
    """What a deal's change will also set: a stage's usual probability, and a close date of today for Won or Lost (D3, D4)."""
    stage = values.get("stage", current["stage"] if current else "new")
    effects = dict(values)
    if current is None or stage != current["stage"]:
        effects["probability"] = stages.probability_for(stage, values.get("probability"))
        if current and stage in stages.CLOSED and "close_date" not in values:
            effects["close_date"] = clock.today()
    elif stage in stages.CLOSED:
        effects.pop("probability", None)  # Fixed (D3).
    return effects


def _fields(record: str, current: dict | None, will_set: dict) -> list[dict]:
    fields = []
    for field, new in will_set.items():
        old = current.get(field) if current else None
        if new is None and old is None or _comparable(new) == _comparable(old):
            continue
        fields.append(
            {
                "label": _label(record, field),
                "old": _shown(field, old),
                "new": _shown(field, new),
                "format": FORMATS.get(field, "text"),
            }
        )
    return fields


def _label(record: str, field: str) -> str:
    if field == "contact_id":
        return "Main contact" if record == "deal" else "Contact"
    return LABELS.get(field, field)


def _comparable(value: object) -> object:
    return clock.as_text(value) if isinstance(value, datetime) else value


def _shown(field: str, value: object) -> object:
    """A value as the card shows it: a name for a link or a choice, and dates as text for the panel to format."""
    if value is None:
        return None
    if field in LINKS:
        return _name(LINKS[field], value)
    if field in CHOICES:
        return CHOICES[field][value]
    if field == "done":
        return "Yes" if value else "No"
    if isinstance(value, datetime):
        return clock.as_text(value)
    if isinstance(value, date):
        return value.isoformat()
    return value


def _name(record: str, record_id: int) -> str:
    try:
        return DOMAINS[record].get(record_id)["name"]
    except NotFound:
        raise Invalid({f"{record}_id": f"There's no {record} with the id {record_id}."}) from None


def _action(kind: str, spec: Kind, current: dict | None, values: dict) -> str:
    """What the change will do, in one line, such as "Move Northwind renewal from Proposal to Negotiation"."""
    if kind == "move_deal":
        return f"Move {current['name']} from {stages.NAMES[current['stage']]} to {stages.NAMES[values['stage']]}"
    if kind == "mark_follow_up_done":
        return f"Mark the follow-up on {current['record']['name']} done"
    if spec.record == "activity":
        if current:
            return f"Edit the {current['type']} on {current['record']['name']}"
        on = "deal_id" if values.get("deal_id") else "contact_id"
        return f"Log {'an' if values['type'] == 'email' else 'a'} {values['type']} on {_name(LINKS[on], values[on])}"
    if current:
        return f"Edit {current['name']}"
    return f"Add the {spec.record} {values['name']}"


def _address(record: str, record_id: int) -> str:
    """The page that shows the record. An activity shows on the contact's or deal's it was logged on."""
    if record == "activity":
        on = activities.get(record_id)["record"]
        record, record_id = on["kind"], on["id"]
    return f"/{record}s/{record_id}"
