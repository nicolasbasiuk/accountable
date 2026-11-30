from fastapi import APIRouter, Depends
from pydantic import BaseModel
from starlette.exceptions import HTTPException

from accountable import settings, users
from accountable.auth import TEAMMATE, CurrentUser
from accountable.routes.checks import EXACT

# Needs a sign-in, as every route does.
router = APIRouter(prefix="/api")


@router.get("/me")
def get_me(user: CurrentUser):
    return {"name": user.name, "initials": users.initials(user.name), "email": user.email}


def _only_with_a_local_file() -> None:
    """Against Supabase, as if there were no such address (U8)."""
    if settings.uses_supabase():
        raise HTTPException(404)


# Signing in as a made-up teammate, which comes before any sign-in.
teammates = APIRouter(prefix="/api/teammates", dependencies=[Depends(_only_with_a_local_file)])


@teammates.get("")
def list_teammates():
    return [
        {"id": teammate.id, "name": teammate.name, "initials": users.initials(teammate.name)}
        for teammate in users.TEAMMATES.values()
    ]


class SignIn(BaseModel):
    """Nothing, but still JSON, as every change is."""

    model_config = EXACT


@teammates.post("/{teammate_id}/sign-in")
def sign_in(teammate_id: str, body: SignIn):
    if teammate_id not in users.TEAMMATES:
        raise HTTPException(404)
    return {"token": f"{TEAMMATE}{teammate_id}"}
