"""The one call to OpenRouter, and what each way it can fail means to the person (K7, K8, K9)."""

import json
import urllib.error
import urllib.request

from accountable import settings

# For the whole answer, however many rounds the model takes (K8).
TIMEOUT_SECONDS = 150

FREE_LIMIT = (402, 429)
KEY_REFUSED = (401, 403)
MODEL_REFUSED = (400, 404)


class CopilotProblem(Exception):
    """Why the copilot can't answer, as a cause the panel knows and a message it shows. Never holds the key."""

    def __init__(self, cause: str, message: str):
        super().__init__(message)
        self.cause = cause
        self.message = message

    def as_answer(self) -> dict:
        return {"cause": self.cause, "message": self.message}


def not_set_up(missing: list[str]) -> CopilotProblem:
    names = " and ".join(missing)
    verb = "is" if len(missing) == 1 else "are"
    it = "it" if len(missing) == 1 else "them"
    where = (
        f"Add {it} in Render's dashboard and deploy again."
        if settings.on_render()
        else f"Add {it} to .env and start the app again."
    )
    return CopilotProblem("not_set_up", f"The copilot isn't set up: {names} {verb} missing. {where}")


def free_limit() -> CopilotProblem:
    return CopilotProblem(
        "free_limit",
        "OpenRouter's free limit has been reached. Try again later, or add credits to your OpenRouter account.",
    )


def key_refused() -> CopilotProblem:
    return CopilotProblem("key_refused", "OpenRouter refused the key. Check OPENROUTER_API_KEY.")


def model_refused(model: str) -> CopilotProblem:
    return CopilotProblem(
        "model_refused",
        f"The model {model} can't be used: OpenRouter doesn't know it, or none of its providers keeps no prompts. "
        "Check OPENROUTER_MODEL.",
    )


def no_answer() -> CopilotProblem:
    return CopilotProblem("no_answer", "The copilot couldn't answer.")


def complete(messages: list[dict], timeout: float) -> str:
    """The model's answer to the conversation, as text, within timeout seconds. Raises CopilotProblem."""
    key, model = settings.openrouter_key(), settings.openrouter_model()
    missing = [name for name, value in (("OPENROUTER_API_KEY", key), ("OPENROUTER_MODEL", model)) if not value]
    if missing:
        raise not_set_up(missing)
    try:
        with urllib.request.urlopen(_request(key, model, messages), timeout=timeout) as response:
            answer = json.load(response)
    except urllib.error.HTTPError as error:
        raise _problem_for(error.code, model) from None
    except (OSError, ValueError):  # No connection, a timeout, or an answer that isn't JSON.
        raise no_answer() from None
    return _text_of(answer, model)


def _request(key: str, model: str, messages: list[dict]) -> urllib.request.Request:
    body = {
        "model": model,
        "messages": messages,
        # The team's real data: only providers that neither keep prompts nor train on them (K9).
        "provider": {"data_collection": "deny"},
    }
    return urllib.request.Request(
        f"{settings.openrouter_url()}/chat/completions",
        data=json.dumps(body).encode(),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        method="POST",
    )


def _problem_for(status: object, model: str) -> CopilotProblem:
    if status in FREE_LIMIT:
        return free_limit()
    if status in KEY_REFUSED:
        return key_refused()
    if status in MODEL_REFUSED:
        return model_refused(model)
    return no_answer()


def _text_of(answer: object, model: str) -> str:
    """OpenRouter can also answer 200 with an error in the body."""
    if not isinstance(answer, dict):
        raise no_answer()
    if isinstance(answer.get("error"), dict):
        raise _problem_for(answer["error"].get("code"), model)
    try:
        text = answer["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        raise no_answer() from None
    if not isinstance(text, str) or not text.strip():
        raise no_answer()
    return text
