"""People: their names from their emails, saving them as they use the app, and the made-up teammates (U5, S5)."""

import re
from dataclasses import dataclass

from sqlalchemy import URL, insert, select, update

from accountable import db, settings
from accountable.tables import users


@dataclass(frozen=True)
class User:
    """Whoever is signed in."""

    id: str
    name: str
    email: str


def name_from_email(email: str) -> str:
    """anna.kowalska@firm.example is Anna Kowalska (U5)."""
    words = [word for word in re.split(r"[._-]+", email.partition("@")[0]) if word]
    return " ".join(word[0].upper() + word[1:] for word in words) or email


def initials(name: str) -> str:
    """The first letters of the first and last words, such as AK, or one letter for a one-word name (U5)."""
    words = name.split()
    return (words[0][0] + (words[-1][0] if len(words) > 1 else "")).upper()


def person(user_id: str, email: str) -> User:
    return User(user_id, name_from_email(email), email)


# The made-up teammates for npm run dev and the tests, with a local file only (U8, S5).
TEAMMATES = {
    teammate.id: teammate
    for teammate in (
        person("alice", "alice.moreau@accountable.example"),
        person("ben", "ben.carter@accountable.example"),
        person("joanna", "joanna.wright@accountable.example"),
    )
}

# Whom this process has saved as they are, in which database, so a request doesn't write each time.
_saved: set[tuple[URL, str, str]] = set()


def remember(user: User) -> None:
    """Adds the person, or updates their name and email, so their name shows on what they add (U5)."""
    key = (settings.database_url(), user.id, user.email)
    if key in _saved:
        return
    with db.write() as connection:  # One at a time, so two first requests at once add them once.
        saved = connection.execute(select(users.c.name, users.c.email).where(users.c.id == user.id)).first()
        if saved is None:
            connection.execute(insert(users).values(id=user.id, name=user.name, email=user.email))
        elif tuple(saved) != (user.name, user.email):
            connection.execute(update(users).where(users.c.id == user.id).values(name=user.name, email=user.email))
    _saved.add(key)
