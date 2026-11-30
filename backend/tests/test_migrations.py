import re
import sqlite3
from collections.abc import Callable, Iterator
from contextlib import closing, contextmanager
from pathlib import Path

import pytest
from alembic.operations import Operations
from fastapi.testclient import TestClient
from sqlalchemy import URL, Connection, MetaData, create_engine, delete, func, insert, inspect, or_, select

from accountable import clock, db, migrations, seeding
from accountable.main import app
from accountable.sample_data import sample_rows
from accountable.tables import activities, app_info, contacts, deals, metadata, organizations, stage_changes, users

WHO = ("created_by", "updated_by")


@contextmanager
def opened(path: Path) -> Iterator[Connection]:
    engine = create_engine(URL.create("sqlite", database=str(path)))
    try:
        with engine.connect() as connection:
            yield connection
    finally:
        engine.dispose()


def schema(path: Path) -> dict:
    """Everything the app relies on about each table, read back from the file."""
    with opened(path) as connection:
        inspector = inspect(connection)
        return {
            name: _table_schema(inspector, name) for name in inspector.get_table_names() if name != "alembic_version"
        }


def _table_schema(inspector, name: str) -> dict:
    return {
        "columns": [
            (column["name"], str(column["type"]), column["nullable"], column["default"])
            for column in inspector.get_columns(name)
        ],
        "primary key": inspector.get_pk_constraint(name)["constrained_columns"],
        "links": sorted(
            (link["constrained_columns"], link["referred_table"], link["referred_columns"], link["options"])
            for link in inspector.get_foreign_keys(name)
        ),
        "indexes": sorted(
            (index["name"], index["column_names"], index["unique"]) for index in inspector.get_indexes(name)
        ),
        "checks": sorted(
            (check["name"], " ".join(check["sqltext"].split())) for check in inspector.get_check_constraints(name)
        ),
        "unique": inspector.get_unique_constraints(name),
    }


def tables_py_schema(folder: Path) -> dict:
    path = folder / "made-from-tables-py.db"
    engine = create_engine(URL.create("sqlite", database=str(path)))
    metadata.create_all(engine)
    engine.dispose()
    return schema(path)


def dump(path: Path) -> list[str]:
    """The whole file, tables and rows, as SQL."""
    with closing(sqlite3.connect(path)) as connection:
        return list(connection.iterdump())


def start_the_app() -> None:
    with TestClient(app, base_url="http://localhost"):
        pass


def make_mvp_file(path: Path) -> None:
    """A file as the MVP left it, before migrations, holding the sample data."""
    with closing(sqlite3.connect(path)) as connection:
        connection.executescript(MVP_TABLES)
    with db.write() as connection:
        for name, rows in sample_rows(clock.today()).items():
            before_users = [{key: value for key, value in row.items() if key not in WHO} for row in rows]
            connection.execute(insert(metadata.tables[name]), before_users)
        connection.execute(insert(app_info).values(key=seeding.LOADED, value="2026-11-20T09:00:00+00:00"))


def contents(path: Path, tables: MetaData) -> dict[str, list[tuple]]:
    with opened(path) as connection:
        return {name: connection.execute(select(table)).all() for name, table in tables.tables.items()}


def mvp_tables(path: Path) -> MetaData:
    tables = MetaData()
    with opened(path) as connection:
        tables.reflect(connection)
    return tables


def new_file(path: Path) -> None:
    seeding.prepare_database()


def mvp_file(path: Path) -> None:
    make_mvp_file(path)
    seeding.prepare_database()


@pytest.fixture(params=[new_file, mvp_file], ids=["new file", "file made by the MVP"])
def migrated(request) -> Callable[[Path], None]:
    """A file brought up to date by the migrations, either way."""
    return request.param


def test_a_new_file_gets_exactly_the_tables_in_tables_py(database):
    """R10"""
    db.create_tables()
    assert schema(database) == tables_py_schema(database.parent)


def test_a_file_made_by_the_mvp_is_brought_up_to_date_keeping_every_record_and_link(database):
    """R4, U6"""
    make_mvp_file(database)
    before_tables = mvp_tables(database)
    before = contents(database, before_tables)
    assert before["deals"] and before["activities"]

    start_the_app()

    assert schema(database) == tables_py_schema(database.parent)
    assert contents(database, before_tables) == before
    with closing(sqlite3.connect(database)) as connection:
        assert connection.execute("pragma foreign_key_check").fetchall() == []
    with db.read() as connection:
        assert connection.scalar(select(func.count()).select_from(users)) == 0
        for table in (organizations, contacts, deals, activities, stage_changes):
            who = [table.c[name] for name in WHO if name in table.c]
            assert connection.scalar(select(func.count()).where(or_(*(column.is_not(None) for column in who)))) == 0


def test_running_the_migrations_again_changes_nothing(database, migrated):
    """R10"""
    migrated(database)
    before = dump(database)
    db.create_tables()
    start_the_app()
    assert dump(database) == before


def test_a_migration_that_fails_halfway_leaves_the_file_as_it_was_and_the_start_fails(database, monkeypatch):
    """R10"""
    make_mvp_file(database)
    before = dump(database)
    add_column = Operations.add_column

    def fails_at_activities(self, table_name: str, *args, **options):
        if table_name == "activities":
            raise RuntimeError("Stopped halfway")
        return add_column(self, table_name, *args, **options)

    with monkeypatch.context() as patch:
        patch.setattr(Operations, "add_column", fails_at_activities)
        with pytest.raises(RuntimeError, match="Stopped halfway"):
            start_the_app()
    assert dump(database) == before

    start_the_app()
    assert schema(database) == tables_py_schema(database.parent)


@pytest.mark.parametrize("table", [organizations, contacts, deals, activities, stage_changes], ids=lambda t: t.name)
def test_an_id_is_never_used_again(database, migrated, table):
    """Architecture: an old link or Undo can't reach a newer record."""
    migrated(database)
    with db.write() as connection:
        last = connection.execute(select(table).order_by(table.c.id.desc())).mappings().first()
        connection.execute(delete(table).where(table.c.id == last["id"]))
        added = connection.execute(insert(table).values({**last, "id": None})).inserted_primary_key.id
    assert added > last["id"]


def test_on_postgres_every_table_made_has_row_level_security():
    """R11"""
    sql = migrations.sql_for("postgresql")
    made = set(re.findall(r"CREATE TABLE (\w+)", sql))
    secured = set(re.findall(r"ALTER TABLE (\w+) ENABLE ROW LEVEL SECURITY", sql))
    assert made == {*metadata.tables, "alembic_version"}
    assert secured == made
    assert "ROW LEVEL SECURITY" not in migrations.sql_for("sqlite")


# The tables exactly as the MVP's create_all made them, before there were migrations.
MVP_TABLES = """
CREATE TABLE organizations (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    name VARCHAR NOT NULL,
    website VARCHAR,
    industry VARCHAR,
    notes TEXT
);
CREATE TABLE app_info (
    "key" VARCHAR NOT NULL,
    value VARCHAR NOT NULL,
    PRIMARY KEY ("key")
);
CREATE TABLE contacts (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    name VARCHAR NOT NULL,
    email VARCHAR,
    phone VARCHAR,
    job_title VARCHAR,
    status VARCHAR NOT NULL,
    organization_id INTEGER,
    CONSTRAINT known_status CHECK (status IN ('lead', 'qualified', 'customer')),
    FOREIGN KEY(organization_id) REFERENCES organizations (id) ON DELETE SET NULL
);
CREATE INDEX ix_contacts_organization_id ON contacts (organization_id);
CREATE TABLE deals (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    name VARCHAR NOT NULL,
    organization_id INTEGER,
    contact_id INTEGER,
    stage VARCHAR NOT NULL,
    value BIGINT NOT NULL,
    probability INTEGER NOT NULL,
    close_date DATE NOT NULL,
    position INTEGER NOT NULL,
    CONSTRAINT known_stage CHECK (stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')),
    CONSTRAINT value_not_negative CHECK (value >= 0),
    CONSTRAINT probability_is_a_percentage CHECK (probability BETWEEN 0 AND 100),
    FOREIGN KEY(organization_id) REFERENCES organizations (id) ON DELETE SET NULL,
    FOREIGN KEY(contact_id) REFERENCES contacts (id) ON DELETE SET NULL
);
CREATE INDEX ix_deals_contact_id ON deals (contact_id);
CREATE INDEX ix_deals_organization_id ON deals (organization_id);
CREATE TABLE activities (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    type VARCHAR NOT NULL,
    description TEXT NOT NULL,
    happened_at DATETIME NOT NULL,
    follow_up_on DATE,
    done BOOLEAN NOT NULL,
    contact_id INTEGER,
    deal_id INTEGER,
    deal_contact_id INTEGER,
    CONSTRAINT known_type CHECK (type IN ('note', 'call', 'email')),
    CONSTRAINT logged_on_one_record CHECK (
        contact_id IS NOT NULL AND deal_id IS NULL OR contact_id IS NULL AND deal_id IS NOT NULL
    ),
    FOREIGN KEY(contact_id) REFERENCES contacts (id) ON DELETE CASCADE,
    FOREIGN KEY(deal_id) REFERENCES deals (id) ON DELETE CASCADE,
    FOREIGN KEY(deal_contact_id) REFERENCES contacts (id) ON DELETE SET NULL
);
CREATE INDEX ix_activities_contact_id ON activities (contact_id);
CREATE INDEX ix_activities_deal_id ON activities (deal_id);
CREATE INDEX ix_activities_deal_contact_id ON activities (deal_contact_id);
CREATE TABLE stage_changes (
    id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    deal_id INTEGER NOT NULL,
    contact_id INTEGER,
    from_stage VARCHAR NOT NULL,
    to_stage VARCHAR NOT NULL,
    changed_at DATETIME NOT NULL,
    from_probability INTEGER NOT NULL,
    from_close_date DATE NOT NULL,
    from_position INTEGER NOT NULL,
    from_status VARCHAR,
    CONSTRAINT known_from_stage CHECK (
        from_stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')
    ),
    CONSTRAINT known_to_stage CHECK (to_stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')),
    CONSTRAINT from_probability_is_a_percentage CHECK (from_probability BETWEEN 0 AND 100),
    CONSTRAINT known_from_status CHECK (from_status IS NULL OR from_status IN ('lead', 'qualified', 'customer')),
    FOREIGN KEY(deal_id) REFERENCES deals (id) ON DELETE CASCADE,
    FOREIGN KEY(contact_id) REFERENCES contacts (id) ON DELETE SET NULL
);
CREATE INDEX ix_stage_changes_deal_id ON stage_changes (deal_id);
CREATE INDEX ix_stage_changes_contact_id ON stage_changes (contact_id);
"""
