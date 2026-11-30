import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import select

from accountable import db, users
from accountable.tables import users as users_table


@pytest.mark.parametrize(
    ("email", "name", "initials"),
    [
        ("anna.kowalska@firm.example", "Anna Kowalska", "AK"),
        ("ben-carter@firm.example", "Ben Carter", "BC"),
        ("joanna_maria.wright@firm.example", "Joanna Maria Wright", "JW"),
        ("priya@firm.example", "Priya", "P"),
        ("o.mcDonald@firm.example", "O McDonald", "OM"),
    ],
)
def test_names_and_initials_come_from_the_email(email, name, initials):
    """U5"""
    assert users.name_from_email(email) == name
    assert users.initials(name) == initials


def test_me(api):
    """U5, U7"""
    assert api.get("/me") == {"name": "Alice Moreau", "initials": "AM", "email": "alice.moreau@accountable.example"}


def saved_people() -> list[tuple]:
    with db.read() as connection:
        return [tuple(row) for row in connection.execute(select(users_table).order_by(users_table.c.id))]


def test_a_person_is_saved_when_they_first_use_the_app(supabase):
    """U5"""
    assert saved_people() == []
    supabase.api().get("/me")
    assert saved_people() == [("5b1e7c1a-anna", "Anna Kowalska", "anna.kowalska@firm.example")]


def test_a_changed_email_changes_their_name_on_what_they_added(supabase):
    """U5"""
    organization = supabase.api().organization()
    renamed = supabase.api(supabase.token(email="anna.nowak@firm.example"))
    assert renamed.get("/me")["name"] == "Anna Nowak"
    assert renamed.get(f"/organizations/{organization}")["created_by"]["name"] == "Anna Nowak"
    assert saved_people() == [("5b1e7c1a-anna", "Anna Nowak", "anna.nowak@firm.example")]


def test_two_first_requests_at_once_save_the_person_once(supabase, monkeypatch):
    """U5"""
    both_there = threading.Barrier(2, timeout=5)
    write = db.write

    def at_once():
        both_there.wait()  # Each has looked for the person, and found no one, before either saves them.
        return write()

    monkeypatch.setattr(db, "write", at_once)
    token = supabase.token(user_id="first-time", email="sam.ortiz@firm.example")
    with ThreadPoolExecutor(2) as threads:
        answers = list(threads.map(lambda _: supabase.api(token).client.get("/api/me"), range(2)))
    assert [answer.status_code for answer in answers] == [200, 200]
    assert saved_people() == [("first-time", "Sam Ortiz", "sam.ortiz@firm.example")]


def test_the_teammates(signed_out):
    """S5, U8"""
    assert signed_out.get("/teammates") == [
        {"id": "alice", "name": "Alice Moreau", "initials": "AM"},
        {"id": "ben", "name": "Ben Carter", "initials": "BC"},
        {"id": "joanna", "name": "Joanna Wright", "initials": "JW"},
    ]
