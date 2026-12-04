"""Activities (A1 to A3)."""

from sqlalchemy import Connection, Row, insert, select, update
from sqlalchemy import delete as delete_from

from accountable import clock, db
from accountable.errors import Invalid, NotFound
from accountable.tables import activities, contacts, deals


def get(activity_id: int) -> dict:
    """Its fields, and the contact or deal it was logged on."""
    query = (
        select(activities, deals.c.name.label("deal_name"), contacts.c.name.label("contact_name"))
        .outerjoin(deals, deals.c.id == activities.c.deal_id)
        .outerjoin(contacts, contacts.c.id == activities.c.contact_id)
        .where(activities.c.id == activity_id)
    )
    with db.read() as connection:
        row = connection.execute(query).first()
    if not row:
        raise NotFound
    kind = "deal" if row.deal_id else "contact"
    return {
        "id": row.id,
        "type": row.type,
        "description": row.description,
        "happened_at": clock.as_text(row.happened_at),
        "follow_up_on": row.follow_up_on,
        "done": row.done,
        "record": {"kind": kind, "id": row._mapping[f"{kind}_id"], "name": row._mapping[f"{kind}_name"]},
    }


def add(values: dict, by: str) -> int:
    """Logged on a contact or a deal. On a deal, it remembers the main contact (A5)."""
    values = {
        **values,
        "happened_at": values.get("happened_at") or clock.now(),
        "done": False,
        "created_by": by,
        "updated_by": by,
    }
    _check_time(values)
    with db.write() as connection:
        if values.get("deal_id"):
            deal = _linked(connection, deals, "deal_id", values["deal_id"])
            values["deal_contact_id"] = deal.contact_id
        else:
            _linked(connection, contacts, "contact_id", values["contact_id"])
        return connection.execute(insert(activities).values(values)).inserted_primary_key[0]


def edit(activity_id: int, values: dict, by: str) -> None:
    """An edit, or marking a follow-up done or not done (A2, A3)."""
    _check_time(values)
    values = {**values, "updated_by": by} if values else {}
    with db.write() as connection:
        activity = _row(connection, activity_id)
        if not values.get("follow_up_on", activity.follow_up_on):
            values["done"] = False  # There's nothing to have done.
        if values:
            connection.execute(update(activities).where(activities.c.id == activity_id).values(values))


def delete(activity_id: int) -> None:
    with db.write() as connection:
        _row(connection, activity_id)
        connection.execute(delete_from(activities).where(activities.c.id == activity_id))


def _row(connection: Connection, activity_id: int) -> Row:
    row = connection.execute(select(activities).where(activities.c.id == activity_id)).first()
    if not row:
        raise NotFound
    return row


def _linked(connection: Connection, table, field: str, record_id: int) -> Row:
    row = connection.execute(select(table).where(table.c.id == record_id)).first()
    if not row:
        raise Invalid({field: f"This {field.removesuffix('_id')} no longer exists."})
    return row


def _check_time(values: dict) -> None:
    if values.get("happened_at") and values["happened_at"].replace(microsecond=0) > clock.now():
        raise Invalid({"happened_at": "This can't be in the future."})
