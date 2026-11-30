"""The numbered migrations that make and change the tables (R10), run by Alembic from code, with no alembic.ini."""

import io
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, inspect

FOLDER = Path(__file__).parent

# What every file made before migrations has: the tables of 0001_first_tables.py.
FIRST = "0001"


def upgrade(connection: Connection, revision: str = "head") -> None:
    """Brings the tables up to date, on a connection whose transaction the caller ends."""
    config = _config(connection=connection)
    if _made_before_migrations(connection):
        command.stamp(config, FIRST)
    command.upgrade(config, revision)


def sql_for(dialect_name: str) -> str:
    """The SQL of every migration for that kind of database, made without one, to read what they'd do."""
    output = io.StringIO()
    command.upgrade(_config(output_buffer=output, dialect_name=dialect_name), "head", sql=True)
    return output.getvalue()


def _config(output_buffer: io.StringIO | None = None, **attributes) -> Config:
    config = Config(output_buffer=output_buffer)
    config.set_main_option("script_location", str(FOLDER))
    config.attributes.update(attributes)
    return config


def _made_before_migrations(connection: Connection) -> bool:
    inspector = inspect(connection)
    return inspector.has_table("organizations") and not inspector.has_table("alembic_version")
