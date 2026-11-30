import pytest

from accountable import db, settings

SUPABASE = {
    "DATABASE_URL": "postgresql://postgres.project@pooler.supabase.example:5432/postgres",
    "SUPABASE_URL": "https://project.supabase.example",
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_made_up",
}


@pytest.fixture
def supabase(monkeypatch):
    """Supabase's three settings, as npm start and Render set them."""
    for name, value in SUPABASE.items():
        monkeypatch.setenv(name, value)
    return monkeypatch


def missing_settings() -> str:
    with pytest.raises(settings.MissingSettings) as error:
        settings.check()
    return str(error.value)


@pytest.mark.parametrize("scheme", ["postgresql", "postgres"])
def test_a_postgres_address_uses_psycopg(supabase, scheme):
    """R8"""
    supabase.setenv("DATABASE_URL", SUPABASE["DATABASE_URL"].replace("postgresql", scheme, 1))
    assert settings.uses_supabase()
    assert settings.database_url().drivername == "postgresql+psycopg"
    assert db.engine().dialect.name == "postgresql"
    assert db.engine().dialect.driver == "psycopg"


@pytest.mark.parametrize("value", [None, "", "  "], ids=["unset", "empty", "blank"])
def test_with_no_database_url_the_app_uses_the_local_file(monkeypatch, database, value):
    """R1"""
    if value is None:
        monkeypatch.delenv("DATABASE_URL", raising=False)
    else:
        monkeypatch.setenv("DATABASE_URL", value)
    assert not settings.uses_supabase()
    assert settings.database_url().get_backend_name() == "sqlite"
    assert settings.database_url().database == str(database)
    settings.check()


@pytest.mark.parametrize(
    "names", [["SUPABASE_URL"], ["SUPABASE_PUBLISHABLE_KEY"], ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"]]
)
@pytest.mark.parametrize("value", [None, "", "  "], ids=["missing", "empty", "blank"])
def test_with_database_url_set_a_missing_or_empty_supabase_setting_is_named(supabase, names, value):
    """R8"""
    for name in names:
        if value is None:
            supabase.delenv(name)
        else:
            supabase.setenv(name, value)
    message = missing_settings()
    for name in SUPABASE:
        assert (name in message) == (name in names)
    assert not any(value in message for value in SUPABASE.values())


def test_with_every_setting_there_the_app_starts(supabase):
    """R8"""
    settings.check()
    assert settings.supabase_url() == SUPABASE["SUPABASE_URL"]
    assert settings.supabase_publishable_key() == SUPABASE["SUPABASE_PUBLISHABLE_KEY"]


def test_on_render_without_supabase_the_app_refuses_to_start(monkeypatch):
    """R9: the made-up teammates' sign-in can never be on the internet."""
    monkeypatch.setenv("RENDER", "true")
    for name in SUPABASE:
        monkeypatch.delenv(name, raising=False)
    message = missing_settings()
    assert all(name in message for name in SUPABASE)


def test_on_render_with_supabase_the_app_starts(supabase):
    """R9"""
    supabase.setenv("RENDER", "true")
    supabase.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    settings.check()
    assert settings.render_host() == "accountable.onrender.com"
