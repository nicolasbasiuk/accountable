"""The database: the local SQLite file, or Postgres on Supabase. The only file that knows which."""

import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager
from functools import cache
from pathlib import Path
from threading import Lock

from sqlalchemy import URL, Connection, Engine, Table, create_engine, delete, event, false, func, select
from sqlalchemy.pool import NullPool

from accountable import migrations, settings
from accountable.tables import app_info

# How long to wait for another program, such as the reset command, to finish with the file.
WAIT_SECONDS = 30

# Postgres's lock for writing, by number. Any number will do, as long as every process uses the same one.
WRITE_LOCK = 162

_write_lock = Lock()


def _on_sqlite(url: URL) -> bool:
    return url.get_backend_name() == "sqlite"


@cache
def _engine_for(url: URL) -> Engine:
    if not _on_sqlite(url):
        # Supabase's pooler allows few connections, and drops those left idle while Render sleeps.
        return create_engine(url, pool_size=3, max_overflow=2, pool_pre_ping=True)
    engine = create_engine(
        url,
        # IMMEDIATE takes the file's write lock when a transaction starts, not halfway through it.
        connect_args={"timeout": WAIT_SECONDS, "isolation_level": "IMMEDIATE"},
    )

    @event.listens_for(engine, "connect")
    def turn_on_foreign_keys(connection: sqlite3.Connection, _record):
        connection.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY, True)

    return engine


@cache
def _sqlite_engine_for_migrations(url: URL) -> Engine:
    """Connections of their own, never shared with the app's, since they're set up differently."""
    engine = create_engine(url, poolclass=NullPool, connect_args={"timeout": WAIT_SECONDS})

    @event.listens_for(engine, "connect")
    def set_up(connection: sqlite3.Connection, _record):
        # Off, because copying a table to change it drops the old one, which would unlink or delete records.
        connection.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY, False)
        # Always in a transaction, so a CREATE or ALTER TABLE is undone with the rest if a migration fails.
        connection.autocommit = False

    return engine


def engine() -> Engine:
    return _engine_for(settings.database_url())


@contextmanager
def read() -> Iterator[Connection]:
    with engine().connect() as connection:
        yield connection


@contextmanager
def write() -> Iterator[Connection]:
    """One transaction, kept whole or not at all. Only one runs at a time, so two changes can't mix."""
    with _write_lock, engine().begin() as connection:
        _wait_for_other_writes(connection)
        yield connection


def _wait_for_other_writes(connection: Connection) -> None:
    """From here on, nothing another program writes can change what this transaction reads."""
    if connection.dialect.name == "sqlite":
        # Deletes nothing, but starts the transaction, which takes the file's write lock.
        connection.execute(delete(app_info).where(false()))
    else:
        # Held until the transaction ends, so the writes of npm start and Render can't mix either.
        connection.execute(select(func.pg_advisory_xact_lock(WRITE_LOCK)))


def create_tables() -> None:
    """Runs the migrations (R10), all in one transaction, so one that fails changes nothing."""
    with _for_migrations() as connection:
        migrations.upgrade(connection)


@contextmanager
def _for_migrations() -> Iterator[Connection]:
    url = settings.database_url()
    if not _on_sqlite(url):
        with write() as connection:
            yield connection
        return
    settings.database_path().parent.mkdir(parents=True, exist_ok=True)
    with _write_lock, _sqlite_engine_for_migrations(url).begin() as connection:
        yield connection


def continue_ids(connection: Connection, tables: list[Table]) -> None:
    """After rows were added with their ids, the next id follows on from the highest. SQLite does this itself."""
    if connection.dialect.name == "sqlite":
        return
    for table in tables:
        sequence = func.pg_get_serial_sequence(table.name, table.c.id.name)
        connection.execute(select(func.setval(sequence, select(func.max(table.c.id)).scalar_subquery())))


def copy(target: Path) -> None:
    """Copies the local file to a new one. Safe while the app is using it."""
    target.parent.mkdir(parents=True, exist_ok=True)
    source = settings.database_path()
    with (
        closing(sqlite3.connect(source, timeout=WAIT_SECONDS)) as from_file,
        closing(sqlite3.connect(target)) as to_file,
    ):
        from_file.backup(to_file)
