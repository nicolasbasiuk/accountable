"""The app: the API, behind a sign-in, and the built frontend when there is one (R8)."""

import json
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from starlette.exceptions import HTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

from accountable import auth, db, errors, seeding, settings
from accountable.routes import (
    activities,
    contacts,
    copilot,
    dashboard,
    deals,
    general,
    health,
    organizations,
    pipeline,
    search,
    users,
)

# The tests point this at nothing, so they give the same results with or without a build.
BUILT_APP = Path(os.environ.get("ACCOUNTABLE_BUILT_APP") or settings.ROOT / "frontend" / "dist")

SIGNED_IN_AREAS = (
    general,
    users,
    organizations,
    contacts,
    deals,
    pipeline,
    activities,
    dashboard,
    search,
    copilot,
)


class DatabaseProblem(Exception):
    """The database can't be reached. Says so plainly, with no settings in it."""


def check_before_start() -> None:
    """Stops with a plain message, and none of the settings' values, if the app couldn't work (R8, R9)."""
    try:
        settings.check()
        if settings.uses_supabase():
            auth.fetch_keys()
            _reach_database()
    except (settings.MissingSettings, auth.KeysProblem, DatabaseProblem) as problem:
        sys.exit(f"Accountable can't start. {problem}")


def _reach_database() -> None:
    try:
        with db.read() as connection:
            connection.execute(select(1))
    except OperationalError:
        raise DatabaseProblem(
            "The database can't be reached. Check DATABASE_URL, and that the Supabase project isn't paused."
        ) from None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    seeding.prepare_database()
    yield


def create_app(built_app: Path = BUILT_APP) -> FastAPI:
    app = FastAPI(title="Accountable", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=_host_names())
    app.middleware("http")(_no_store)  # Added last, so it also covers the host names refused.
    errors.add_handlers(app)
    app.include_router(health.router)
    app.include_router(users.teammates)
    for area in SIGNED_IN_AREAS:
        app.include_router(area.router, dependencies=[Depends(auth.current_user)])
    if built_app.is_dir():
        serve_built_app(app, built_app)
    return app


def _host_names() -> list[str]:
    """This computer's names. On Render its own too, but only against Supabase, so the teammates stay off it."""
    names = ["localhost", "127.0.0.1"]
    if settings.uses_supabase() and settings.render_host():
        names.append(settings.render_host())
    return names


def _in_api(path: str) -> bool:
    return path == "/api" or path.startswith("/api/")


async def _no_store(request: Request, call_next):
    """The browser keeps none of what the API answers, so nothing stays once you sign out (U4)."""
    response = await call_next(request)
    if _in_api(request.url.path):
        response.headers["Cache-Control"] = "no-store"
    return response


def serve_built_app(app: FastAPI, folder: Path) -> None:
    """The built frontend's files as they are, and its page at every other address outside /api (G2)."""
    app.mount("/assets", StaticFiles(directory=folder / "assets"), name="assets")
    page = (folder / "index.html").read_text(encoding="utf-8")

    # Every method, so an unknown /api address answers 404 whatever the method, as it does with no built app.
    @app.api_route(
        "/{address:path}", methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False
    )
    def built_app(address: str, request: Request):
        if _in_api(f"/{address}") or request.method not in ("GET", "HEAD"):
            raise HTTPException(404)
        file = folder / address
        # Files such as favicon.svg sit beside the page, and nothing outside the folder is ever served.
        if address and file.is_file() and file.resolve().is_relative_to(folder.resolve()):
            return FileResponse(file)
        return HTMLResponse(_with_sign_in(page))


def _with_sign_in(page: str) -> str:
    """Against Supabase, where the browser signs in, and the publishable key, which is public by design (U2)."""
    if not settings.uses_supabase():
        return page
    found = json.dumps({"url": settings.supabase_url(), "publishableKey": settings.supabase_publishable_key()})
    # Escaped, so nothing in a setting can end the script and start another.
    found = found.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    return page.replace("</head>", f'<script type="application/json" id="sign-in">{found}</script></head>', 1)


check_before_start()
app = create_app()
