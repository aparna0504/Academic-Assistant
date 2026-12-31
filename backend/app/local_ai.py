"""A free AI model that runs on this computer through Ollama, used instead of Claude when AI_PROVIDER=ollama.

No API key or internet is needed. Start it with `ollama serve` and download a model with `ollama pull qwen2.5:3b`.
"""
import json
import os
import urllib.error
import urllib.request

DEFAULT_MODEL = "qwen2.5:3b"


class LocalAIError(Exception):
    """claude.py turns this into AIUnavailable, so the app shows the message."""


def in_use() -> bool:
    return os.environ.get("AI_PROVIDER", "").strip().lower() == "ollama"


def chat(system: str, messages: list[dict], schema: dict | None = None) -> str:
    """Messages are {"role", "content"} with plain-text content. With `schema`, the reply is JSON that matches it."""
    model = os.environ.get("OLLAMA_MODEL") or DEFAULT_MODEL
    body = {
        "model": model,
        "messages": [{"role": "system", "content": system}, *messages],
        "stream": False,
        # Low temperature keeps a small model close to the notes. 8192 tokens fits 8 excerpts and a short chat.
        "options": {"temperature": 0.2, "num_ctx": 8192},
    }
    if schema:
        body["format"] = schema
    host = (os.environ.get("OLLAMA_HOST") or "http://127.0.0.1:11434").rstrip("/")
    if not host.startswith("http"):
        host = f"http://{host}"
    request = urllib.request.Request(
        f"{host}/api/chat", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"}
    )
    try:
        # A small model on a laptop can take a minute or two for a long answer or a quiz.
        with urllib.request.urlopen(request, timeout=600) as response:
            reply = json.load(response)
    except urllib.error.HTTPError as error:
        try:
            detail = json.loads(error.read()).get("error", "")
        except ValueError:
            detail = ""
        if "not found" in detail:
            raise LocalAIError(f"The local AI model {model} isn't downloaded. Run: ollama pull {model}")
        raise LocalAIError(f"The local AI couldn't answer: {detail or error.reason}")
    except (urllib.error.URLError, ConnectionError):
        raise LocalAIError("The local AI isn't running. Start it with: ollama serve")
    except TimeoutError:
        raise LocalAIError("The local AI took too long. Try a shorter question or fewer quiz questions.")
    return reply["message"]["content"]
