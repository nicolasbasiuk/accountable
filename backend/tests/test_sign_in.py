import re
import time

import jwt
import pytest
from conftest import Supabase, client
from cryptography.hazmat.primitives.asymmetric import ec

from accountable import main
from accountable.main import app

# The only routes anyone may use signed out (U1, U8).
OPEN = {"/api/health", "/api/teammates", "/api/teammates/{teammate_id}/sign-in"}

SIGNED_OUT = {"message": "Sign in to continue.", "fields": {}}


def every_route() -> list[tuple[str, str]]:
    """Each method and address of the API, from the app's own routes, so a new one can't be missed."""
    paths = app.openapi()["paths"]
    return sorted((method.upper(), path) for path, methods in paths.items() for method in methods)


def test_every_api_route_is_in_the_schema():
    """So the routes above are all of them: one left out of the schema would escape the sign-in check."""
    listed = {path for _method, path in every_route()}
    included = [route for part in app.routes for route in getattr(part, "original_router", part).routes]
    routed = {route.path for route in included if route.path == "/api" or route.path.startswith("/api/")}
    assert len(routed) > 20
    assert routed <= listed


def call(api, method: str, path: str):
    """A request with an id wherever the address takes one, and an empty JSON body for a change."""
    address = re.sub(r"\{\w+\}", "1", path)
    body = {"json": {}} if method in ("POST", "PATCH") else {}
    return api.client.request(method, address, **body)


@pytest.mark.parametrize(("method", "path"), [route for route in every_route() if route[1] not in OPEN])
def test_signed_out_every_route_says_to_sign_in(signed_out, method, path):
    """U1"""
    answer = call(signed_out, method, path)
    assert answer.status_code == 401
    assert answer.json() == SIGNED_OUT


def test_signed_out_the_open_routes_answer(signed_out):
    """U1, U8"""
    assert len(every_route()) > 20
    assert signed_out.get("/health") == {"app": "accountable", "ready": True}
    assert len(signed_out.get("/teammates")) == 3
    assert signed_out.post("/teammates/alice/sign-in", {})["token"]


@pytest.mark.parametrize(
    "authorization", ["Bearer", "Bearer nonsense", "Bearer teammate:nobody", "Basic YWxpY2U6c2VjcmV0", "teammate:alice"]
)
def test_a_sign_in_that_is_not_one_is_refused(signed_out, authorization):
    """U1, U8"""
    answer = signed_out.client.get("/api/me", headers={"Authorization": authorization})
    assert answer.status_code == 401
    assert answer.json() == SIGNED_OUT


def test_a_teammates_sign_in_works_on_every_route(sample):
    """U8"""
    ben = sample.as_user("ben")
    for method, path in every_route():
        assert call(ben, method, path).status_code != 401, f"{method} {path}"
    assert ben.get("/me")["name"] == "Ben Carter"


def test_an_unknown_teammate_gets_no_sign_in(signed_out):
    """U8"""
    signed_out.post("/teammates/mallory/sign-in", {}, 404)


@pytest.mark.parametrize("algorithm", ["ES256", "RS256"])
def test_against_supabase_its_token_is_accepted(supabase, algorithm):
    """U2"""
    me = supabase.api(supabase.token(algorithm=algorithm)).get("/me")
    assert me == {"name": "Anna Kowalska", "initials": "AK", "email": "anna.kowalska@firm.example"}


def made_up_key():
    return ec.generate_private_key(ec.SECP256R1())


SHARED_SECRET = "a shared secret, long enough to sign with HS256"


@pytest.mark.parametrize(
    ("what", "made"),
    [
        ("expired", lambda supabase: supabase.token(exp=int(time.time()) - 1)),
        ("signed with another key", lambda supabase: supabase.token(key=made_up_key())),
        ("signed with a key Supabase never published", lambda supabase: supabase.token(key=made_up_key(), kid="old")),
        ("from another project", lambda supabase: supabase.token(iss="https://other.supabase.example/auth/v1")),
        ("for another audience", lambda supabase: supabase.token(aud="anon")),
        ("with no expiry", lambda supabase: supabase.token(exp=None)),
        ("with no email", lambda supabase: supabase.token(email=None)),
        ("with an empty email", lambda supabase: supabase.token(email="")),
        ("with no person", lambda supabase: supabase.token(user_id=None)),
        ("signed with a shared secret", lambda supabase: supabase.token(algorithm="HS256", key=SHARED_SECRET)),
        ("not signed", lambda supabase: supabase.token(algorithm="none")),
        ("a teammate's", lambda _supabase: "teammate:alice"),
    ],
)
def test_against_supabase_any_other_token_is_refused(supabase, what, made):
    """U2, U3, U8, Architecture"""
    answer = supabase.api(made(supabase)).client.get("/api/me")
    assert answer.status_code == 401, what
    assert answer.json() == SIGNED_OUT


def test_against_supabase_there_are_no_teammates(supabase):
    """U8"""
    signed_out = client()
    assert signed_out.get("/api/teammates").status_code == 404
    assert signed_out.post("/api/teammates/alice/sign-in", json={}).status_code == 404


def test_with_a_local_file_a_supabase_token_is_refused(signed_out, supabase_keys):
    """U8"""
    answer = client(Supabase(supabase_keys).token()).get("/api/me")
    assert answer.status_code == 401


def test_the_user_comes_from_the_token_and_nothing_else(api):
    """Architecture"""
    api.post("/organizations", {"name": "Upland Water", "created_by": "ben"}, 422)
    claims = {"X-User": "ben", "X-Forwarded-User": "ben", "X-User-Id": "ben", "Cookie": "user=ben"}
    organization = api.client.post("/api/organizations?user=ben", json={"name": "Upland Water"}, headers=claims)
    assert api.client.get("/api/me", headers=claims).json()["name"] == "Alice Moreau"
    assert api.get(f"/organizations/{organization.json()['id']}")["created_by"]["name"] == "Alice Moreau"


def test_against_supabase_the_start_fetches_its_keys(supabase):
    """R8"""
    main.check_before_start()


@pytest.mark.parametrize(
    ("what", "change", "message"),
    [
        ("keys out of reach", "unreachable", "Supabase can't be reached"),
        ("no keys", "no keys", "Supabase gave no keys"),
        ("no database", "no database", "The database can't be reached"),
        ("a setting missing", "no key setting", "These settings are missing or empty: SUPABASE_PUBLISHABLE_KEY"),
    ],
)
def test_the_start_stops_with_a_plain_message(supabase, monkeypatch, database, what, change, message):
    """R8, R11"""
    if change == "unreachable":
        monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", unreachable)
    elif change == "no keys":
        monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", lambda _client: {"keys": []})
    elif change == "no database":
        monkeypatch.setenv("DATABASE_URL", f"sqlite:///{database.parent / 'missing' / 'accountable.db'}")
    else:
        monkeypatch.delenv("SUPABASE_PUBLISHABLE_KEY")
    with pytest.raises(SystemExit) as stopped:
        main.check_before_start()
    said = str(stopped.value.code)
    assert said.startswith(f"Accountable can't start. {message}"), what
    for value in (supabase.url, supabase.publishable_key, str(database)):
        assert value not in said


def unreachable(_client):
    raise jwt.PyJWKClientConnectionError('Fail to fetch data from the url, err: "timed out"')
