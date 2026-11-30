"""Search (F2, F3). Matching is done here, not in SQL, so it's the same on SQLite and Postgres."""

from sqlalchemy import select

from accountable import db, stages
from accountable.tables import contacts, deals, organizations

SHOWN = 5


def search(text: str) -> dict:
    """Up to five of each kind, and the full counts. A blank text finds nothing."""
    needle = text.strip().casefold()
    with db.read() as connection:
        names = {row.id: row.name for row in connection.execute(select(organizations.c.id, organizations.c.name))}
        kinds = {
            "organizations": [
                (row.id, row.name, row.industry)
                for row in connection.execute(
                    select(organizations.c.id, organizations.c.name, organizations.c.industry)
                )
            ],
            "contacts": [
                (row.id, row.name, _join(row.job_title, names.get(row.organization_id)))
                for row in connection.execute(
                    select(contacts.c.id, contacts.c.name, contacts.c.job_title, contacts.c.organization_id)
                )
            ],
            "deals": [
                (row.id, row.name, _join(names.get(row.organization_id), stages.NAMES[row.stage]))
                for row in connection.execute(select(deals.c.id, deals.c.name, deals.c.organization_id, deals.c.stage))
            ],
        }
    return {kind: _match(rows, needle) for kind, rows in kinds.items()}


def _join(*parts: str | None) -> str | None:
    return " · ".join(part for part in parts if part) or None


def _match(rows: list[tuple], needle: str) -> dict:
    if not needle:
        return {"count": 0, "results": []}
    found = [(name.casefold(), id_, name, detail) for id_, name, detail in rows if needle in name.casefold()]
    found.sort(key=lambda row: (not row[0].startswith(needle), row[0], row[1]))
    return {
        "count": len(found),
        "results": [{"id": id_, "name": name, "detail": detail} for _, id_, name, detail in found[:SHOWN]],
    }
