"""Alembic's setup. upgrade() in __init__.py hands it a connection already in its transaction."""

from alembic import context

from accountable.tables import metadata

config = context.config

if context.is_offline_mode():
    context.configure(dialect_name=config.attributes["dialect_name"], literal_binds=True)
else:
    connection = config.attributes["connection"]
    # A migration that Alembic writes from tables.py copies the table on SQLite, whose ALTER TABLE does little.
    context.configure(
        connection=connection, target_metadata=metadata, render_as_batch=connection.dialect.name == "sqlite"
    )

with context.begin_transaction():
    context.run_migrations()
