import os
import shutil
import tempfile
import time
from datetime import date
from pathlib import Path

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from fastapi.testclient import TestClient
from jwt.algorithms import get_default_algorithms

from accountable import db, seeding

TODAY = date(2026, 11, 24)

# Made up: nothing answers there, and the tests never ask it anything.
SUPABASE_URL = "https://accountable-tests.supabase.example"


def pytest_configure():
    """Refuses the user's data, and Supabase, before anything can reach either (R7)."""
    folder = Path(os.environ.get("ACCOUNTABLE_DB") or "unset").parent
    in_temp = folder.parent.resolve() == Path(tempfile.gettempdir()).resolve()
    if not in_temp or not folder.name.startswith("accountable-tests-"):
        raise pytest.UsageError("The tests need a database of their own. Run them with: npm test")
    # The app never serves a build that happens to be in the repository, so the tests don't depend on one.
    os.environ["ACCOUNTABLE_BUILT_APP"] = str(folder / "no-built-app")
    if os.environ.get("DATABASE_URL"):
        raise pytest.UsageError(
            "The tests never use Supabase, so they don't run with DATABASE_URL set. Run them with: npm test"
        )


@pytest.fixture(autouse=True)
def database(monkeypatch) -> Path:
    """Each test has its own database file and a fixed day."""
    folder = Path(tempfile.mkdtemp(dir=Path(os.environ["ACCOUNTABLE_DB"]).parent))
    monkeypatch.setenv("ACCOUNTABLE_DB", str(folder / "accountable.db"))
    monkeypatch.setenv("ACCOUNTABLE_TODAY", TODAY.isoformat())
    return folder / "accountable.db"


@pytest.fixture(scope="session")
def template() -> Path:
    """A database with the tables and no records, migrated once per run and copied for each test, as that's quicker."""
    path = Path(os.environ["ACCOUNTABLE_DB"]).parent / "template.db"
    with pytest.MonkeyPatch.context() as monkeypatch:
        monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
        db.create_tables()
    return path


def client(token: str | None = None, **options) -> TestClient:
    """The API, signed in with the token, or signed out without one."""
    from accountable.main import app  # Here, so that pytest_configure has refused Supabase first.

    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return TestClient(app, base_url="http://localhost", headers=headers, **options)


class Api:
    """Calls the API, checking the status."""

    def __init__(self, client: TestClient):
        self.client = client

    def as_user(self, teammate: str) -> "Api":
        """The same API, signed in as one of the made-up teammates: alice, ben or joanna (U8)."""
        return Api(client(self.post(f"/teammates/{teammate}/sign-in", {})["token"]))

    def get(self, path: str, status: int = 200):
        return self._call("GET", path, status)

    def post(self, path: str, body: dict, status: int | None = None):
        return self._call("POST", path, status, json=body)

    def patch(self, path: str, body: dict, status: int = 200):
        return self._call("PATCH", path, status, json=body)

    def delete(self, path: str, status: int = 200):
        return self._call("DELETE", path, status)

    def _call(self, method: str, path: str, status: int | None, **options):
        answer = self.client.request(method, f"/api{path}", **options)
        expected = (200, 201) if status is None else (status,)
        assert answer.status_code in expected, f"{method} {path}: {answer.status_code} {answer.text}"
        return answer.json()

    # Records, with only what a test cares about

    def organization(self, name: str = "Upland Water", **values) -> int:
        return self.post("/organizations", {"name": name, **values})["id"]

    def contact(self, name: str = "Priya Nair", **values) -> int:
        return self.post("/contacts", {"name": name, **values})["id"]

    def deal(self, name: str = "Cloud migration", **values) -> int:
        return self.post("/deals", {"name": name, "value": 10_000, "close_date": "2026-11-24", **values})["id"]

    def activity(self, description: str = "First call", **values) -> int:
        return self.post("/activities", {"type": "call", "description": description, **values})["id"]

    def move(self, deal_id: int, stage: str, before_id: int | None = None) -> dict | None:
        return self.post(f"/deals/{deal_id}/move", {"stage": stage, "before_id": before_id})["stage_change"]

    def undo(self, deal_id: int, change: dict, status: int = 200):
        return self.post(f"/deals/{deal_id}/undo", {"stage_change_id": change["id"]}, status)

    def column(self, stage: str) -> list[int]:
        """The ids of the cards shown in a column, in order."""
        columns = {column["stage"]: column for column in self.get("/board")["columns"]}
        return [card["id"] for card in columns[stage]["cards"]]


@pytest.fixture
def api(database, template) -> Api:
    """The API on a database with no records, signed in as Alice."""
    shutil.copyfile(template, database)
    return Api(client()).as_user("alice")


@pytest.fixture
def signed_out(api) -> Api:
    """The API on the same database, with no sign-in."""
    return Api(client())


@pytest.fixture
def sample(api) -> Api:
    """The API on the sample data."""
    seeding.prepare_database()
    return api


@pytest.fixture
def on_day(monkeypatch):
    """Changes the day."""

    def change(day: date) -> None:
        monkeypatch.setenv("ACCOUNTABLE_TODAY", day.isoformat())

    return change


# Supabase, made up


@pytest.fixture(scope="session")
def supabase_keys() -> dict[str, object]:
    """Supabase's private keys, by the name it publishes each under. Made once per run, since that's slow."""
    return {"ES256": ec.generate_private_key(ec.SECP256R1()), "RS256": rsa.generate_private_key(65537, 2048)}


class Supabase:
    """Stands in for Supabase: signs tokens as it would, and publishes the keys that check them."""

    url = SUPABASE_URL
    publishable_key = "made-up-publishable-key"

    def __init__(self, keys: dict[str, object]):
        self.keys = keys

    def published(self) -> dict:
        """What Supabase serves at its JWKS address."""
        found = []
        for name, key in self.keys.items():
            public = get_default_algorithms()[name].to_jwk(key.public_key(), as_dict=True)
            found.append({**public, "kid": name, "alg": name, "use": "sig"})
        return {"keys": found}

    def token(
        self,
        user_id: str = "5b1e7c1a-anna",
        email: str | None = "anna.kowalska@firm.example",
        algorithm: str = "ES256",
        key=None,
        kid: str | None = None,
        **claims,
    ) -> str:
        """A token as Supabase signs one, for an hour. A claim given as None is left out."""
        now = int(time.time())
        claims = {
            "sub": user_id,
            "email": email,
            "aud": "authenticated",
            "iss": f"{self.url}/auth/v1",
            "role": "authenticated",
            "iat": now,
            "exp": now + 3600,
            **claims,
        }
        signed = {name: value for name, value in claims.items() if value is not None}
        return jwt.encode(
            signed, key or self.keys.get(algorithm), algorithm=algorithm, headers={"kid": kid or algorithm}
        )

    def api(self, token: str | None = None) -> Api:
        """The API signed in with the token, or as Anna Kowalska with none given."""
        return Api(client(token or self.token()))


@pytest.fixture
def supabase(monkeypatch, database, template, supabase_keys) -> Supabase:
    """The app against Supabase, but with the test's own SQLite file, and Supabase's keys served from here."""
    stand_in = Supabase(supabase_keys)
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{database}")
    monkeypatch.setenv("SUPABASE_URL", stand_in.url)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", stand_in.publishable_key)
    published = stand_in.published()
    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", lambda _client: published)
    shutil.copyfile(template, database)
    return stand_in
