"""Who added and last changed each record (U6), and row-level security on Postgres (R11)."""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"

ADDED_AND_CHANGED = {
    "organizations": ("created_by", "updated_by"),
    "contacts": ("created_by", "updated_by"),
    "deals": ("created_by", "updated_by"),
    "activities": ("created_by", "updated_by"),
    "stage_changes": ("created_by",),
}

# Every table there is from here on, Alembic's own included.
EVERY_TABLE = ("alembic_version", "app_info", "users", *ADDED_AND_CHANGED)


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("email", sa.String),
    )
    for table, columns in ADDED_AND_CHANGED.items():
        for column in columns:
            # Added in place, never by copying the table, and blank on the records already there.
            op.add_column(table, sa.Column(column, sa.String, sa.ForeignKey("users.id")), inline_references=True)
    if op.get_context().dialect.name == "postgresql":
        _turn_on_row_level_security()


def _turn_on_row_level_security() -> None:
    """With no rules, so Supabase's Data API, open to anyone with the publishable key, can't read or change a row.

    The app connects as the tables' owner, which row-level security doesn't hold back. SQLAlchemy has no way
    to say this, so it's the one statement in the app written as SQL.
    """
    for table in EVERY_TABLE:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
