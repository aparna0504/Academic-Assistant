"""The one place that talks to Claude, or to the local model when AI_PROVIDER=ollama (see local_ai.py)."""
import json
import os

import anthropic

from . import local_ai

DEFAULT_MODEL = "claude-opus-5-5"


class AIUnavailable(Exception):
    """The message is shown to the person using the app."""


def ask_claude(system: str, content: str | list, output_config: dict, history: list[dict] = []):
    """`history` is the conversation so far, as Claude messages."""
    try:
        # Streaming, because a long answer can outlast the time limit of a normal request.
        with anthropic.Anthropic().beta.messages.stream(
            model=os.environ.get("ANSWER_MODEL") or DEFAULT_MODEL,
            max_tokens=64000,
            system=system,
            output_config=output_config,
            # If a safety filter wrongly declines a question, another model answers it.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            messages=[*history, {"role": "user", "content": content}],
        ) as stream:
            response = stream.get_final_message()
    except TypeError as error:
        # The SDK raises a plain TypeError when no API key is set.
        if "authentication" not in str(error):
            raise
        raise AIUnavailable("The AI isn't set up yet: the server has no Claude API key.")
    except anthropic.AuthenticationError:
        raise AIUnavailable("The AI isn't set up correctly: the Claude API key was rejected.")
    except anthropic.RateLimitError:
        raise AIUnavailable("The AI is busy right now. Try again in a minute.")
    except anthropic.APIStatusError as error:
        raise AIUnavailable(f"The AI couldn't answer: {error.message}")
    except anthropic.APIConnectionError:
        raise AIUnavailable("The server couldn't reach the AI. Check its internet connection.")
    if response.stop_reason == "refusal":
        raise AIUnavailable("The AI declined this request.")
    return response


def ask_local(system: str, messages: list[dict], schema: dict | None = None) -> str:
    try:
        return local_ai.chat(system, messages, schema)
    except local_ai.LocalAIError as error:
        raise AIUnavailable(str(error))


def ask_claude_for_json(system: str, content: str, schema: dict, effort: str):
    if local_ai.in_use():
        reply = ask_local(system, [{"role": "user", "content": content}], schema)
        try:
            return json.loads(reply)
        except ValueError:
            raise AIUnavailable("The local AI gave an answer that couldn't be read. Please try again.")
    response = ask_claude(system, content, {"effort": effort, "format": {"type": "json_schema", "schema": schema}})
    if response.stop_reason == "max_tokens":
        raise AIUnavailable("That was too much for one go. Ask for fewer questions.")
    return json.loads("".join(block.text for block in response.content if block.type == "text"))
