import json
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from accountable.main import create_app

PAGE = '<!doctype html><html><head><title>Accountable</title></head><body><div id="root"></div></body></html>'


@pytest.fixture
def built(database) -> Path:
    """The frontend as vite build leaves it: the page, its assets, and the files from public/ beside it."""
    folder = database.parent / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text(PAGE)
    (folder / "assets" / "index-1a2b3c.js").write_text("console.log('Accountable')")
    (folder / "assets" / "index-1a2b3c.css").write_text("body { margin: 0 }")
    (folder / "favicon.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg"/>')
    return folder


def served(built: Path, api) -> TestClient:
    """The app as npm start and Render run it, with the built frontend."""
    return TestClient(create_app(built), base_url="http://localhost", headers=api.client.headers)


@pytest.mark.parametrize(
    "address", ["/", "/organizations", "/organizations/1", "/contacts/2", "/deals/3", "/pipeline", "/nowhere/at/all"]
)
def test_every_address_outside_the_api_gets_the_page(built, api, address):
    """G2, Architecture"""
    answer = served(built, api).get(address)
    assert answer.status_code == 200
    assert answer.headers["content-type"].startswith("text/html")
    assert answer.text == PAGE


@pytest.mark.parametrize("address", ["/api", "/api/nowhere", "/api/deals/1/nowhere"])
def test_an_unknown_api_address_still_gets_json(built, api, address):
    """Architecture"""
    answer = served(built, api).get(address)
    assert answer.status_code == 404
    assert answer.json() == {"message": "Not Found", "fields": {}}


@pytest.mark.parametrize("method", ["GET", "POST", "PATCH", "DELETE"])
def test_an_unknown_api_address_gets_json_404_whatever_the_method(built, api, method):
    """Architecture"""
    answer = served(built, api).request(method, "/api/stage_changes/1")
    assert answer.status_code == 404
    assert answer.json() == {"message": "Not Found", "fields": {}}


def test_the_tests_do_not_serve_a_build_that_happens_to_exist(api):
    assert api.client.get("/organizations").status_code == 404


def test_the_api_still_answers(built, api):
    app = served(built, api)
    assert app.get("/api/me").json()["name"] == "Alice Moreau"
    assert app.post("/api/organizations", json={"name": "Upland Water"}).status_code == 201


def sign_in_settings(page: str) -> dict | None:
    found = re.search(r'<script type="application/json" id="sign-in">(.*?)</script>', page)
    return found and json.loads(found.group(1))


def test_against_supabase_the_page_says_where_to_sign_in(built, supabase, monkeypatch, database):
    """U2, Architecture"""
    awkward = 'key</script><script>alert("&")</script>'
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", awkward)
    page = served(built, supabase.api()).get("/deals/1").text
    assert sign_in_settings(page) == {"url": supabase.url, "publishableKey": awkward}
    assert page.count("</script>") == 1
    assert page.index('id="sign-in"') < page.index("</head>")
    assert str(database) not in page
    assert "sqlite" not in page


def test_with_a_local_file_the_page_says_nothing_about_signing_in(built, api):
    """U8"""
    page = served(built, api).get("/").text
    assert sign_in_settings(page) is None
    assert "supabase" not in page


@pytest.mark.parametrize(
    ("address", "kind"),
    [
        ("/assets/index-1a2b3c.js", "text/javascript"),
        ("/assets/index-1a2b3c.css", "text/css"),
        ("/favicon.svg", "image/svg+xml"),
    ],
)
def test_the_files_are_served_with_their_types(built, api, address, kind):
    """R8"""
    answer = served(built, api).get(address)
    assert answer.status_code == 200
    assert answer.headers["content-type"].startswith(kind)
    assert answer.content == (built / address.lstrip("/")).read_bytes()


def test_a_missing_file_is_not_the_page(built, api):
    answer = served(built, api).get("/assets/index-9z9z9z.js")
    assert answer.status_code == 404


def test_nothing_outside_the_built_app_is_served(built, api):
    """The database file sits beside it in the tests."""
    answer = served(built, api).get("/%2e%2e/accountable.db")
    assert answer.text == PAGE
