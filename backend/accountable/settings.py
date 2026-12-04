"""Settings from the environment. DATABASE_URL decides the rest: set, it's Supabase; unset, the local file."""

import os
from datetime import date
from pathlib import Path

from sqlalchemy import URL, make_url

ROOT = Path(__file__).resolve().parents[2]

SUPABASE_SETTINGS = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")


class MissingSettings(Exception):
    """Names the settings, never their values."""


def _setting(name: str) -> str:
    return os.environ.get(name, "").strip()


def database_path() -> Path:
    """The local file, used when DATABASE_URL isn't set."""
    return Path(os.environ.get("ACCOUNTABLE_DB") or ROOT / "data" / "accountable.db")


def database_url() -> URL:
    if not uses_supabase():
        return URL.create("sqlite", database=str(database_path()))
    url = make_url(_setting("DATABASE_URL"))
    # Supabase gives a postgresql:// address, which SQLAlchemy would open with psycopg2.
    if url.drivername in ("postgres", "postgresql"):
        url = url.set(drivername="postgresql+psycopg")
    return url


def uses_supabase() -> bool:
    return bool(_setting("DATABASE_URL"))


def supabase_url() -> str:
    return _setting("SUPABASE_URL").rstrip("/")


def supabase_publishable_key() -> str:
    return _setting("SUPABASE_PUBLISHABLE_KEY")


def render_host() -> str | None:
    """The onrender.com host name, on Render only."""
    return _setting("RENDER_EXTERNAL_HOSTNAME") or None


def check() -> None:
    """Raises MissingSettings if a setting is missing or empty.

    On Render Supabase is required, so the made-up teammates' sign-in can never be on the internet.
    """
    if not (uses_supabase() or _setting("RENDER")):
        return
    missing = [name for name in SUPABASE_SETTINGS if not _setting(name)]
    if missing:
        raise MissingSettings(
            f"These settings are missing or empty: {', '.join(missing)}. "
            "Set them in .env, or on Render in its dashboard."
        )


def on_render() -> bool:
    return bool(_setting("RENDER"))


# The copilot's model (K7, K9), from the environment the app started with, so a new value needs a new start.

OPENROUTER_URL = "https://openrouter.ai/api/v1"


def openrouter_key() -> str:
    return _setting("OPENROUTER_API_KEY")


def openrouter_model() -> str:
    """No default: the team picks the model (K9)."""
    return _setting("OPENROUTER_MODEL")


def openrouter_url() -> str:
    """Changed only by the tests, to their stand-in (K10)."""
    return (_setting("OPENROUTER_URL") or OPENROUTER_URL).rstrip("/")


def fixed_today() -> date | None:
    text = os.environ.get("ACCOUNTABLE_TODAY")
    return date.fromisoformat(text) if text else None
