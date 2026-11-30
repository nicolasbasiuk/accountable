"""Who added each record and who last changed it, and who made each change of stage (U6)."""

from datetime import UTC, date, datetime

import pytest
from sqlalchemy import insert, select

from accountable import db
from accountable.tables import activities, contacts, deals, organizations, stage_changes

ALICE = {"id": "alice", "name": "Alice Moreau"}
BEN = {"id": "ben", "name": "Ben Carter"}
JOANNA = {"id": "joanna", "name": "Joanna Wright"}


def who(api, kind: str, record_id: int) -> tuple[str | None, str | None]:
    """The ids of who added a record and who last changed it. An activity has no page, so it's read from the database."""
    if kind == "activities":
        with db.read() as connection:
            row = connection.execute(
                select(activities.c.created_by, activities.c.updated_by).where(activities.c.id == record_id)
            ).one()
        return row.created_by, row.updated_by
    record = api.get(f"/{kind}/{record_id}")
    return tuple(person and person["id"] for person in (record["created_by"], record["updated_by"]))


def makers(api, path: str) -> list[dict | None]:
    return [entry["by"] for entry in api.get(f"{path}/timeline")]


def test_who_added_it_shows_on_the_record_and_in_every_timeline(api):
    """U6, B5, B6"""
    ben = api.as_user("ben")
    organization = ben.organization()
    contact = ben.contact(organization_id=organization)
    deal = ben.deal(organization_id=organization, contact_id=contact)
    on_contact = ben.activity(contact_id=contact, follow_up_on="2026-11-30")
    on_deal = ben.activity(deal_id=deal)
    ben.move(deal, "qualified")

    for kind, record_id in (("organizations", organization), ("contacts", contact), ("deals", deal)):
        record = api.get(f"/{kind}/{record_id}")
        assert (record["created_by"], record["updated_by"]) == (BEN, BEN)
    for activity in (on_contact, on_deal):
        assert who(api, "activities", activity) == ("ben", "ben")

    assert makers(api, f"/deals/{deal}") == [BEN, BEN]
    assert makers(api, f"/contacts/{contact}") == [BEN, BEN, BEN]
    assert makers(api, f"/organizations/{organization}") == [BEN, BEN, BEN]
    dashboard = api.get("/dashboard")
    assert [entry["by"] for entry in dashboard["recent"]] == [BEN, BEN, BEN]
    assert [entry["by"] for entry in dashboard["follow_ups"]] == [BEN]


# Each change in U6: Alice adds what it needs, Ben makes the change, and says which records it changed.


def edit_organization(alice, ben):
    organization = alice.organization()
    ben.patch(f"/organizations/{organization}", {"notes": "Met them in Gdańsk"})
    return [("organizations", organization)]


def edit_contact(alice, ben):
    contact = alice.contact()
    ben.patch(f"/contacts/{contact}", {"job_title": "CTO"})
    return [("contacts", contact)]


def edit_deal(alice, ben):
    deal = alice.deal()
    ben.patch(f"/deals/{deal}", {"value": 20_000})
    return [("deals", deal)]


def edit_activity(alice, ben):
    activity = alice.activity(contact_id=alice.contact())
    ben.patch(f"/activities/{activity}", {"description": "Second call"})
    return [("activities", activity)]


def follow_up_done(alice, ben):
    activity = alice.activity(contact_id=alice.contact(), follow_up_on="2026-11-30")
    ben.patch(f"/activities/{activity}", {"done": True})
    return [("activities", activity)]


def follow_up_not_done(alice, ben):
    activity = alice.activity(contact_id=alice.contact(), follow_up_on="2026-11-30")
    alice.patch(f"/activities/{activity}", {"done": True})
    ben.patch(f"/activities/{activity}", {"done": False})
    return [("activities", activity)]


def move_to_another_column(alice, ben):
    deal = alice.deal()
    ben.move(deal, "qualified")
    return [("deals", deal)]


def move_within_its_column(alice, ben):
    deal = alice.deal()
    alice.deal("Below")
    ben.move(deal, "new")
    return [("deals", deal)]


def undo(alice, ben):
    deal = alice.deal()
    ben.undo(deal, alice.move(deal, "qualified"))
    return [("deals", deal)]


def won_deal_added(alice, ben):
    contact = alice.contact()
    ben.deal(stage="won", contact_id=contact)
    return [("contacts", contact)]


def deal_edited_to_won(alice, ben):
    contact = alice.contact()
    deal = alice.deal(contact_id=contact)
    ben.patch(f"/deals/{deal}", {"stage": "won"})
    return [("deals", deal), ("contacts", contact)]


def deal_moved_to_won(alice, ben):
    contact = alice.contact()
    deal = alice.deal(contact_id=contact)
    ben.move(deal, "won")
    return [("deals", deal), ("contacts", contact)]


def status_put_back(alice, ben):
    contact = alice.contact()
    deal = alice.deal(contact_id=contact)
    ben.undo(deal, alice.move(deal, "won"))
    assert alice.get(f"/contacts/{contact}")["status"] == "lead"
    return [("deals", deal), ("contacts", contact)]


@pytest.mark.parametrize(
    "change",
    [
        edit_organization,
        edit_contact,
        edit_deal,
        edit_activity,
        follow_up_done,
        follow_up_not_done,
        move_to_another_column,
        move_within_its_column,
        undo,
        won_deal_added,
        deal_edited_to_won,
        deal_moved_to_won,
        status_put_back,
    ],
)
def test_whoever_saves_a_change_last_changed_it(api, change):
    """U6, C4, P8"""
    for kind, record_id in change(api, api.as_user("ben")):
        assert who(api, kind, record_id) == ("alice", "ben"), kind


def test_an_edit_with_nothing_in_it_changes_no_one(api):
    """Nothing was saved, so it isn't a change."""
    ben = api.as_user("ben")
    activity = api.activity(contact_id=api.contact())
    for kind, record_id in (
        ("organizations", api.organization()),
        ("contacts", api.contact()),
        ("deals", api.deal()),
        ("activities", activity),
    ):
        ben.patch(f"/{kind}/{record_id}", {})
        assert who(api, kind, record_id) == ("alice", "alice"), kind


def test_who_added_it_never_changes(api):
    """U6"""
    ben, joanna = api.as_user("ben"), api.as_user("joanna")
    organization = api.organization()
    contact = api.contact(organization_id=organization)
    deal = api.deal(organization_id=organization, contact_id=contact)
    activity = api.activity(deal_id=deal, follow_up_on="2026-11-30")

    for person, name in ((ben, "Ben's"), (joanna, "Joanna's")):
        person.patch(f"/organizations/{organization}", {"name": f"{name} organization"})
        person.patch(f"/contacts/{contact}", {"name": f"{name} contact"})
        person.patch(f"/deals/{deal}", {"name": f"{name} deal"})
        person.patch(f"/activities/{activity}", {"description": f"{name} call"})
    joanna.undo(deal, ben.move(deal, "won"))

    for kind, record_id in (("organizations", organization), ("contacts", contact), ("deals", deal)):
        assert api.get(f"/{kind}/{record_id}")["created_by"] == ALICE
    assert who(api, "activities", activity) == ("alice", "joanna")
    # The timeline names who added the activity, not who last changed it.
    for path in (f"/deals/{deal}", f"/contacts/{contact}", f"/organizations/{organization}"):
        assert makers(api, path) == [ALICE]
    assert [entry["by"] for entry in api.get("/dashboard")["follow_ups"]] == [ALICE]


def test_renumbering_a_column_changes_no_one_elses_cards(api):
    """U6: a card that only moved up or down because another one moved wasn't changed by anyone."""
    ben = api.as_user("ben")
    left_alone = api.deal("Left alone")
    moved_within, moved_out, deleted = api.deal("Moved within"), api.deal("Moved out"), api.deal("Deleted")
    in_qualified = api.deal("In Qualified", stage="qualified")

    added = ben.deal("Added on top")
    ben.move(moved_within, "new")
    ben.undo(moved_out, ben.move(moved_out, "qualified", in_qualified))
    ben.move(moved_out, "qualified", in_qualified)
    ben.delete(f"/deals/{deleted}")

    assert api.column("new") == [added, left_alone, moved_within]
    assert api.column("qualified") == [moved_out, in_qualified]
    for deal in (left_alone, in_qualified):
        assert who(api, "deals", deal) == ("alice", "alice")
    for deal in (moved_within, moved_out):
        assert who(api, "deals", deal) == ("alice", "ben")


def test_a_link_lost_because_another_record_was_deleted_is_not_a_change(api):
    """U6, X1"""
    ben = api.as_user("ben")
    organization = api.organization()
    contact = api.contact(organization_id=organization)
    colleague = api.contact("Wen Zhao", organization_id=organization)
    deal = api.deal(organization_id=organization, contact_id=contact)
    activity = api.activity(deal_id=deal)

    ben.delete(f"/contacts/{contact}")
    ben.delete(f"/organizations/{organization}")

    saved = api.get(f"/deals/{deal}")
    assert (saved["organization"], saved["contact"]) == (None, None)
    assert api.get(f"/contacts/{colleague}")["organization"] is None
    for kind, record_id in (("deals", deal), ("contacts", colleague), ("activities", activity)):
        assert who(api, kind, record_id) == ("alice", "alice"), kind


def test_each_change_of_stage_names_who_made_it(api):
    """U6, P8"""
    ben, joanna = api.as_user("ben"), api.as_user("joanna")
    contact = api.contact()
    deal = api.deal(contact_id=contact)
    ben.patch(f"/deals/{deal}", {"stage": "qualified"})
    undone = joanna.move(deal, "proposal")
    assert makers(api, f"/deals/{deal}") == [JOANNA, BEN]

    api.undo(deal, undone)

    # Undo removes the move it undid, and the change of stage before it still names who made it.
    for path in (f"/deals/{deal}", f"/contacts/{contact}"):
        assert makers(api, path) == [BEN]
    assert [entry["by"] for entry in api.get("/dashboard")["recent"]] == [BEN]
    assert api.get(f"/deals/{deal}")["updated_by"] == ALICE


def test_a_record_from_before_there_were_users_shows_no_one(api):
    """U6, R4: such a record has no one in created_by or updated_by."""
    moment = datetime(2026, 11, 20, 12, tzinfo=UTC)
    with db.write() as connection:
        organization = connection.execute(insert(organizations).values(name="Upland Water")).inserted_primary_key[0]
        contact = connection.execute(
            insert(contacts).values(name="Priya Nair", status="lead", organization_id=organization)
        ).inserted_primary_key[0]
        deal = connection.execute(
            insert(deals).values(
                name="Cloud migration",
                organization_id=organization,
                contact_id=contact,
                stage="qualified",
                value=10_000,
                probability=25,
                close_date=date(2026, 12, 1),
                position=0,
            )
        ).inserted_primary_key[0]
        connection.execute(
            insert(activities).values(
                type="call", description="First call", happened_at=moment, deal_id=deal, deal_contact_id=contact
            )
        )
        connection.execute(
            insert(stage_changes).values(
                deal_id=deal,
                contact_id=contact,
                from_stage="new",
                to_stage="qualified",
                changed_at=moment,
                from_probability=10,
                from_close_date=date(2026, 12, 1),
                from_position=0,
            )
        )

    for kind, record_id in (("organizations", organization), ("contacts", contact), ("deals", deal)):
        record = api.get(f"/{kind}/{record_id}")
        assert (record["created_by"], record["updated_by"]) == (None, None)
        assert makers(api, f"/{kind}/{record_id}") == [None, None]

    # A change saved to it now names who saved it, and still no one added it.
    api.as_user("ben").patch(f"/organizations/{organization}", {"notes": "Met them"})
    assert who(api, "organizations", organization) == (None, "ben")
