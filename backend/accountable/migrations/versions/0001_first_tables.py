"""The MVP's six tables, exactly as create_all made them before there were migrations."""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None

# As they were then, so a later change to the app can't change this migration.
STATUSES = ("lead", "qualified", "customer")
STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
ACTIVITY_TYPES = ("note", "call", "email")


def one_of(name: str, allowed: tuple[str, ...]) -> sa.CheckConstraint:
    return sa.CheckConstraint(sa.column(name).in_(allowed), name=f"known_{name}")


def percentage(name: str) -> sa.CheckConstraint:
    return sa.CheckConstraint(sa.column(name).between(0, 100), name=f"{name}_is_a_percentage")


def link(target: str, when_deleted: str) -> sa.ForeignKey:
    return sa.ForeignKey(f"{target}.id", ondelete=when_deleted)


def upgrade() -> None:
    # An id is never used again, so an old link or Undo can't reach a newer record. Postgres does this by itself.
    never_reuse_ids = {"sqlite_autoincrement": True}

    op.create_table(
        "organizations",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("website", sa.String),
        sa.Column("industry", sa.String),
        sa.Column("notes", sa.Text),
        **never_reuse_ids,
    )
    op.create_table(
        "app_info",
        sa.Column("key", sa.String, primary_key=True),
        sa.Column("value", sa.String, nullable=False),
    )
    op.create_table(
        "contacts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("email", sa.String),
        sa.Column("phone", sa.String),
        sa.Column("job_title", sa.String),
        sa.Column("status", sa.String, nullable=False),
        sa.Column("organization_id", sa.Integer, link("organizations", "SET NULL"), index=True),
        one_of("status", STATUSES),
        **never_reuse_ids,
    )
    op.create_table(
        "deals",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("organization_id", sa.Integer, link("organizations", "SET NULL"), index=True),
        sa.Column("contact_id", sa.Integer, link("contacts", "SET NULL"), index=True),
        sa.Column("stage", sa.String, nullable=False),
        sa.Column("value", sa.BigInteger, nullable=False),
        sa.Column("probability", sa.Integer, nullable=False),
        sa.Column("close_date", sa.Date, nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        one_of("stage", STAGES),
        sa.CheckConstraint(sa.column("value") >= 0, name="value_not_negative"),
        percentage("probability"),
        **never_reuse_ids,
    )
    op.create_table(
        "activities",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("type", sa.String, nullable=False),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("happened_at", sa.DateTime, nullable=False),
        sa.Column("follow_up_on", sa.Date),
        sa.Column("done", sa.Boolean, nullable=False),
        sa.Column("contact_id", sa.Integer, link("contacts", "CASCADE"), index=True),
        sa.Column("deal_id", sa.Integer, link("deals", "CASCADE"), index=True),
        sa.Column("deal_contact_id", sa.Integer, link("contacts", "SET NULL"), index=True),
        one_of("type", ACTIVITY_TYPES),
        sa.CheckConstraint(
            sa.or_(
                sa.and_(sa.column("contact_id").is_not(None), sa.column("deal_id").is_(None)),
                sa.and_(sa.column("contact_id").is_(None), sa.column("deal_id").is_not(None)),
            ),
            name="logged_on_one_record",
        ),
        **never_reuse_ids,
    )
    op.create_table(
        "stage_changes",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("deal_id", sa.Integer, link("deals", "CASCADE"), nullable=False, index=True),
        sa.Column("contact_id", sa.Integer, link("contacts", "SET NULL"), index=True),
        sa.Column("from_stage", sa.String, nullable=False),
        sa.Column("to_stage", sa.String, nullable=False),
        sa.Column("changed_at", sa.DateTime, nullable=False),
        sa.Column("from_probability", sa.Integer, nullable=False),
        sa.Column("from_close_date", sa.Date, nullable=False),
        sa.Column("from_position", sa.Integer, nullable=False),
        sa.Column("from_status", sa.String),
        one_of("from_stage", STAGES),
        one_of("to_stage", STAGES),
        percentage("from_probability"),
        sa.CheckConstraint(
            sa.or_(sa.column("from_status").is_(None), sa.column("from_status").in_(STATUSES)),
            name="known_from_status",
        ),
        **never_reuse_ids,
    )
