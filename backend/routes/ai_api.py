"""
routes/ai_api.py
The landing-page assistant.

Provider-agnostic on purpose. Gemini's free tier rate-limits hard (5 requests
a minute) and its model names keep retiring, so the same code now speaks to
whichever free provider has a key:

    groq        — fastest, generous free tier, OpenAI-compatible
    openrouter  — free Llama models, OpenAI-compatible
    gemini      — kept as a fallback for the key that is already on Render

Pick one with AI_PROVIDER, or leave it empty and the first configured key wins
in that order. With no key at all the endpoint still answers, politely, with a
canned reply instead of a 500.

Everything here uses the standard library for HTTP — no extra dependency to
install on Render.
"""

import json
import logging
import threading
import time
import urllib.error
import urllib.request

from fastapi import APIRouter
from pydantic import BaseModel, Field

from config import settings
from utils.response_helper import error_response, success_response

logger = logging.getLogger("vyomacre.ai_api")

router = APIRouter(prefix="/api/ai", tags=["AI"])

_SYSTEM_PROMPT = (
    "You are the VyomAcre assistant. VyomAcre is a rooftop and plot leasing marketplace in India: "
    "property owners list their unused rooftops, a person checks the roof on high-resolution "
    "satellite imagery and records the real usable area, an admin approves the listing, and "
    "companies (solar, telecom, logistics) browse verified listings on a map and send lease "
    "requests that owners can accept or reject. Accepted leases get a printable agreement and a "
    "month-by-month rent ledger paid directly between the two parties by UPI. Listing is free for "
    "owners. Answer questions from owners or companies about how listing, verification, or leasing "
    "works on VyomAcre. Keep answers short (2-4 sentences), practical, and friendly. If asked "
    "something unrelated to VyomAcre or property leasing, politely say you can only help with "
    "VyomAcre-related questions."
)

_CANNED = (
    "The assistant is not switched on for this deployment yet. You can still list your roof from "
    "the List Your Roof page, or message us on WhatsApp at 93350 34238 and we will answer directly."
)

# --- tiny in-memory cache: the same questions get asked a lot on a landing page
_CACHE: dict[str, tuple[str, float]] = {}
_CACHE_TTL = 600
_CACHE_LOCK = threading.Lock()


def _cache_get(question: str) -> str | None:
    with _CACHE_LOCK:
        hit = _CACHE.get(question)
        if not hit:
            return None
        answer, expires = hit
        if time.time() > expires:
            _CACHE.pop(question, None)
            return None
        return answer


def _cache_set(question: str, answer: str) -> None:
    with _CACHE_LOCK:
        if len(_CACHE) > 300:
            _CACHE.clear()
        _CACHE[question] = (answer, time.time() + _CACHE_TTL)


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000, examples=["Roof list karne se kya milega?"])
    context: str = Field(default="vyomacre", max_length=200)


# Groq sits behind Cloudflare, which blocks the default "Python-urllib/3.x"
# agent with HTTP 403 and error code 1010 before the request ever reaches the
# API. A plain, honest agent name gets through.
_UA = "VyomAcre-Assistant/1.0 (+https://devdoots-vyom-acre-nine.vercel.app)"


def _post_json(url: str, payload: dict, headers: dict, timeout: int = 25) -> dict:
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": _UA,
            **headers,
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def _openai_style(url: str, api_key: str, model: str, question: str) -> str:
    """Groq and OpenRouter both speak the OpenAI chat-completions shape."""
    body = _post_json(
        url,
        {
            "model": model,
            "messages": [
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": question},
            ],
            "temperature": 0.4,
            "max_tokens": 350,
        },
        {"Authorization": f"Bearer {api_key}"},
    )
    return (body.get("choices") or [{}])[0].get("message", {}).get("content", "").strip()


def _ask_groq(question: str) -> str:
    return _openai_style(
        "https://api.groq.com/openai/v1/chat/completions",
        settings.GROQ_API_KEY,
        settings.GROQ_MODEL,
        question,
    )


def _ask_openrouter(question: str) -> str:
    return _openai_style(
        "https://openrouter.ai/api/v1/chat/completions",
        settings.OPENROUTER_API_KEY,
        settings.OPENROUTER_MODEL,
        question,
    )


def _ask_gemini(question: str) -> str:
    """Fallback for the key that is already on Render."""
    import google.generativeai as genai

    genai.configure(api_key=settings.GEMINI_API_KEY)
    model = genai.GenerativeModel(
        model_name=settings.GEMINI_MODEL, system_instruction=_SYSTEM_PROMPT
    )
    response = model.generate_content(question)
    return (getattr(response, "text", "") or "").strip()


def _pick_provider() -> tuple[str, callable] | tuple[None, None]:
    choice = (settings.AI_PROVIDER or "").strip().lower()

    available = {
        "groq": (_ask_groq, settings.GROQ_API_KEY),
        "openrouter": (_ask_openrouter, settings.OPENROUTER_API_KEY),
        "gemini": (_ask_gemini, settings.GEMINI_API_KEY),
    }

    if choice in available:
        fn, key = available[choice]
        return (choice, fn) if key else (None, None)

    for name in ("groq", "openrouter", "gemini"):
        fn, key = available[name]
        if key:
            return name, fn

    return None, None


@router.post("/ask")
def ask_ai(payload: AskRequest):
    """
    One question, one short answer.

    Falls back to a canned reply rather than an error when no provider is
    configured — a landing page chatbot that 500s looks broken.
    """
    question = payload.question.strip()

    cached = _cache_get(question)
    if cached:
        return success_response(
            message="Answer from cache.",
            data={"question": question, "answer": cached, "cached": True},
            code=200,
        )

    provider, ask = _pick_provider()
    if provider is None:
        logger.warning("no AI provider configured — returning the canned reply")
        return success_response(
            message="Assistant not configured.",
            data={"question": question, "answer": _CANNED, "provider": None},
            code=200,
        )

    try:
        answer = ask(question)
        if not answer:
            raise ValueError("empty answer")

        _cache_set(question, answer)
        return success_response(
            message="Answer generated.",
            data={"question": question, "answer": answer, "provider": provider},
            code=200,
        )

    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "ignore")[:300]
        logger.warning("%s returned HTTP %s: %s", provider, exc.code, detail)

        if exc.code == 429:
            return error_response(
                message="The assistant is getting a lot of questions — please try again in a few seconds.",
                code=503,
            )
        return error_response(message="The assistant could not answer right now.", code=502)

    except Exception:  # noqa: BLE001 - network, JSON, provider quirks
        logger.exception("%s call failed", provider)
        return error_response(message="The assistant could not answer right now.", code=502)


@router.get("/status")
def ai_status():
    """Which provider is actually live — handy while switching keys."""
    provider, _ = _pick_provider()
    return success_response(
        message="AI status.",
        data={
            "provider": provider,
            "configured": provider is not None,
            "model": {
                "groq": settings.GROQ_MODEL,
                "openrouter": settings.OPENROUTER_MODEL,
                "gemini": settings.GEMINI_MODEL,
            }.get(provider or "", None),
        },
        code=200,
    )
