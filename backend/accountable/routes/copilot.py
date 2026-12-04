from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from accountable.auth import CurrentUser
from accountable.copilot import changes, chat
from accountable.routes.checks import EXACT, RecordId

router = APIRouter(prefix="/api/copilot")

MESSAGES = 40
LONGEST_MESSAGE = 8000


class Message(BaseModel):
    model_config = EXACT
    role: Literal["user", "assistant"]
    content: Annotated[str, Field(min_length=1, max_length=LONGEST_MESSAGE)]


class Conversation(BaseModel):
    model_config = EXACT
    messages: Annotated[list[Message], Field(min_length=1, max_length=MESSAGES)]


class Change(BaseModel):
    model_config = EXACT
    kind: Literal[tuple(changes.KINDS)]
    record_id: RecordId | None = None
    values: dict


@router.post("/chat")
def post_chat(body: Conversation, user: CurrentUser):
    """Always 200, with problem set when there is one, so a copilot problem writes nothing to the console (Q5)."""
    return chat.answer(body.model_dump()["messages"], user)


@router.post("/confirm")
def post_confirm(body: Change, user: CurrentUser):
    return changes.confirm(body.kind, body.record_id, body.values, user.id)
