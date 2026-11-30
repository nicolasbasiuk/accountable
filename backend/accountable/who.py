"""Who added a record and who last changed it, and who made each change of stage (U6)."""

from collections.abc import Mapping

from sqlalchemy import Column, Select

from accountable.tables import users


def with_names(query: Select, *columns: Column) -> Select:
    """Adds the name of whoever is in each column, as "<column>_name"."""
    for column in columns:
        person = users.alias()
        query = query.add_columns(person.c.name.label(f"{column.name}_name")).outerjoin(person, person.c.id == column)
    return query


def named(row: Mapping, column: str) -> dict | None:
    """Whoever is in a column, as {id, name}. None for a record from before there were users."""
    return {"id": row[column], "name": row[f"{column}_name"]} if row[column] else None


def added_and_changed(row: Mapping) -> dict:
    """A record read with_names of its created_by and updated_by."""
    return {"created_by": named(row, "created_by"), "updated_by": named(row, "updated_by")}
