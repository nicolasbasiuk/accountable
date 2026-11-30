"""Who's signed in, from the token on each request and nothing else it says (U1, U2, U3, U8)."""

from functools import cache
from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from accountable import settings, users
from accountable.errors import SignedOut
from accountable.users import User

# Supabase's signing keys are ES256, or RS256. Nothing else, so a token can't choose a weaker check.
ALGORITHMS = ["ES256", "RS256"]
TEAMMATE = "teammate:"

_bearer = HTTPBearer(auto_error=False)


class KeysProblem(Exception):
    """Supabase's keys couldn't be fetched. Says so plainly, with no settings in it."""


def current_user(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]) -> User:
    """A FastAPI dependency: the person signed in, saved as they are now (U5), or 401 if no one is."""
    if credentials is None:
        raise SignedOut
    token = credentials.credentials
    user = _from_supabase(token) if settings.uses_supabase() else _teammate(token)
    users.remember(user)
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def _teammate(token: str) -> User:
    """With a local file, only a made-up teammate's sign-in counts (U8)."""
    teammate = users.TEAMMATES.get(token.removeprefix(TEAMMATE)) if token.startswith(TEAMMATE) else None
    if teammate is None:
        raise SignedOut
    return teammate


def _from_supabase(token: str) -> User:
    """A token Supabase signed for this project, still in date, for a person with an email (U2, U3)."""
    issuer = f"{settings.supabase_url()}/auth/v1"
    try:
        key = _keys(issuer).get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            key,
            algorithms=ALGORITHMS,
            audience="authenticated",
            issuer=issuer,
            options={"require": ["exp", "aud", "iss", "sub", "email"]},
        )
    except jwt.PyJWTError:
        raise SignedOut from None
    if not isinstance(claims["sub"], str) or not isinstance(claims["email"], str) or "@" not in claims["email"]:
        raise SignedOut
    return users.person(claims["sub"], claims["email"])


@cache
def _keys(issuer: str) -> jwt.PyJWKClient:
    """Supabase's public keys, kept for a few minutes, and fetched again for a key it has just added."""
    return jwt.PyJWKClient(f"{issuer}/.well-known/jwks.json", timeout=10)


def fetch_keys() -> None:
    """At start, so a Supabase that can't be reached, or that signs with no keys, stops it (R8, R11)."""
    try:
        _keys(f"{settings.supabase_url()}/auth/v1").get_signing_keys(refresh=True)
    except jwt.PyJWKClientConnectionError:
        raise KeysProblem(
            "Supabase can't be reached, so no one could sign in. Check SUPABASE_URL and the internet connection."
        ) from None
    except (jwt.PyJWTError, ValueError):
        raise KeysProblem(
            "Supabase gave no keys for checking sign-ins. Check SUPABASE_URL, "
            "and that the project's JWT signing keys are turned on."
        ) from None
