"""Bringing the database up to date, loading the sample data, and resetting to it (R4, R5, R10)."""

from pathlib import Path

from sqlalchemy import Connection, delete, insert, select

from accountable import clock, db, settings
from accountable.sample_data import SAMPLE_DATA, SAMPLE_DATA_USER, sample_rows
from accountable.tables import app_info, metadata, users

LOADED = "sample_data_loaded_at"


def prepare_database() -> None:
    """Runs the migrations. Loads the sample data unless an earlier start finished loading it."""
    db.create_tables()
    with db.write() as connection:
        finished = connection.execute(select(app_info.c.value).where(app_info.c.key == LOADED)).first()
        if not finished:
            _load(connection)


def reset() -> None:
    """Replaces everything with the sample data, or changes nothing if it fails."""
    db.create_tables()
    with db.write() as connection:
        _load(connection)


def _load(connection: Connection) -> None:
    """Keeps the users, since an app running meanwhile remembers whom it has saved (U5)."""
    for table in reversed(metadata.sorted_tables):
        if table is not users:
            connection.execute(delete(table))
    if not connection.execute(select(users.c.id).where(users.c.id == SAMPLE_DATA)).first():
        connection.execute(insert(users).values(SAMPLE_DATA_USER))
    rows = sample_rows(clock.today())
    for name, table_rows in rows.items():
        connection.execute(insert(metadata.tables[name]), table_rows)
    db.continue_ids(connection, [metadata.tables[name] for name in rows])
    connection.execute(insert(app_info).values(key=LOADED, value=clock.now().isoformat()))


def save_copy() -> Path | None:
    """A dated copy of the database in backups/ beside it, or None if there's no database yet."""
    source = settings.database_path()
    if not source.exists():
        return None
    name = f"{source.stem}-{clock.now().astimezone():%Y-%m-%d-%H%M%S}"
    target = source.parent / "backups" / f"{name}.db"
    number = 2
    while target.exists():  # Never replace an earlier copy.
        target = target.with_name(f"{name}-{number}.db")
        number += 1
    db.copy(target)
    return target
