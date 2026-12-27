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
import re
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
    "You are the VyomAcre assistant. VyomAcre is a rooftop leasing marketplace in India: owners "
    "list an unused roof for free, we check it on satellite imagery, solar businesses find it on "
    "a map and send lease requests, and the owner accepts or rejects each one.\n\n"
    "HOW LISTING ACTUALLY WORKS — answer from these steps and never invent others:\n"
    "1. Sign up free on vyomacre (name, email, phone, password) and choose the Owner account type.\n"
    "2. Open 'List Your Roof'. Choose the roof type, drop a pin on the map (or tap 'detect my "
    "location'), and type the roof size in square feet.\n"
    "3. Upload at least 2 photos and 1 short video of the roof (the video can be up to 30 seconds).\n"
    "4. Submit. An admin opens the roof on satellite imagery, traces it and records the measured "
    "area — usually the same day.\n"
    "5. Once checked, the roof appears on the public map. Solar businesses send lease requests to "
    "the owner's inbox.\n"
    "6. The owner accepts or rejects each request. Accepting unlocks contact details and creates a "
    "printable lease agreement plus a month-by-month rent ledger, which the company pays straight "
    "to the owner by UPI.\n\n"
    "THINGS THAT DO NOT EXIST — never ask for them or mention them: there is NO document upload "
    "and no ownership proof, no land-use permission, no 'Add Property' screen, no payment to "
    "VyomAcre, and VyomAcre never holds the rent money. Listing and verification are free for "
    "owners.\n\n"
    "Answer in the same language the question was asked in (Hindi, Hinglish or English), keep it "
    "short (2-4 sentences), practical and friendly. If you are not sure about something, say so "
    "and suggest messaging us on WhatsApp at 93350 34238. If asked something unrelated to "
    "VyomAcre or rooftop leasing, politely say you can only help with VyomAcre-related questions."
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


# --- model names retire without warning -------------------------------------
# Groq shut llama-3.3-70b-versatile down for free keys on 16 Aug 2026, and
# Gemini retires model names on its own schedule. So neither is hardcoded:
# each provider is asked what it currently serves, and the best of that list
# is used. A 404 "model not found" refreshes the list and retries once.

_GROQ_PREFERRED = [
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
    "qwen/qwen3.6-27b",
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
]
_GROQ_NOT_CHAT = ("whisper", "tts", "guard", "embed", "orpheus", "playai", "distil")

_model_cache: dict[str, list[str]] = {}
_model_cache_at: dict[str, float] = {}
_MODEL_TTL = 3600


def _get_json(url: str, headers: dict, timeout: int = 15) -> dict:
    request = urllib.request.Request(
        url,
        headers={"Accept": "application/json", "User-Agent": _UA, **headers},
        method="GET",
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def _groq_models(refresh: bool = False) -> list[str]:
    fresh = time.time() - _model_cache_at.get("groq", 0) < _MODEL_TTL
    if not refresh and fresh and "groq" in _model_cache:
        return _model_cache["groq"]

    try:
        body = _get_json(
            "https://api.groq.com/openai/v1/models",
            {"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
        )
        ids = [
            m.get("id", "")
            for m in body.get("data", [])
            if m.get("id") and not any(word in m["id"].lower() for word in _GROQ_NOT_CHAT)
        ]
    except Exception:  # noqa: BLE001 - fall back to whatever is configured
        logger.exception("could not list Groq models")
        ids = []

    if ids:
        _model_cache["groq"] = ids
        _model_cache_at["groq"] = time.time()
    return ids


def _groq_model(refresh: bool = False) -> str:
    ids = _groq_models(refresh=refresh)
    if ids:
        # an operator-set GROQ_MODEL wins when the account actually has it
        if settings.GROQ_MODEL and settings.GROQ_MODEL in ids:
            return settings.GROQ_MODEL
        for name in _GROQ_PREFERRED:
            if name in ids:
                return name
        return ids[0]
    return settings.GROQ_MODEL


def _ask_groq(question: str) -> str:
    url = "https://api.groq.com/openai/v1/chat/completions"
    model = _groq_model()
    try:
        return _openai_style(url, settings.GROQ_API_KEY, model, question)
    except urllib.error.HTTPError as exc:
        if exc.code != 404:
            raise
        # the model retired since we last asked — re-list and try once more
        logger.warning("Groq does not serve %s — refreshing the model list", model)
        retry = _groq_model(refresh=True)
        if retry == model:
            raise
        return _openai_style(url, settings.GROQ_API_KEY, retry, question)


def _ask_openrouter(question: str) -> str:
    return _openai_style(
        "https://openrouter.ai/api/v1/chat/completions",
        settings.OPENROUTER_API_KEY,
        settings.OPENROUTER_MODEL,
        question,
    )


def _gemini_models(refresh: bool = False) -> list[str]:
    fresh = time.time() - _model_cache_at.get("gemini", 0) < _MODEL_TTL
    if not refresh and fresh and "gemini" in _model_cache:
        return _model_cache["gemini"]

    try:
        import google.generativeai as genai

        genai.configure(api_key=settings.GEMINI_API_KEY)
        names = [
            m.name.split("/")[-1]
            for m in genai.list_models()
            if "generateContent" in getattr(m, "supported_generation_methods", [])
        ]
    except Exception:  # noqa: BLE001
        logger.exception("could not list Gemini models")
        names = []

    def rank(name: str) -> tuple:
        flash = "flash" in name.lower()
        numbers = re.findall(r"\d+\.\d+", name)
        return (0 if flash else 1, -(float(numbers[0]) if numbers else -1.0))

    names.sort(key=rank)
    if names:
        _model_cache["gemini"] = names
        _model_cache_at["gemini"] = time.time()
    return names


def _ask_gemini(question: str) -> str:
    import google.generativeai as genai

    genai.configure(api_key=settings.GEMINI_API_KEY)
    candidates = _gemini_models() or [settings.GEMINI_MODEL]

    last: Exception | None = None
    for name in candidates[:3]:
        try:
            model = genai.GenerativeModel(model_name=name, system_instruction=_SYSTEM_PROMPT)
            response = model.generate_content(question)
            return (getattr(response, "text", "") or "").strip()
        except Exception as exc:  # noqa: BLE001 - retired name, quota, safety block
            last = exc
            logger.warning("Gemini model %s failed: %s", name, exc)
    if last:
        raise last
    return ""


def _providers() -> list[tuple[str, callable]]:
    """Every provider that has a key, in the order we want to try them."""
    available = {
        "groq": (_ask_groq, settings.GROQ_API_KEY),
        "openrouter": (_ask_openrouter, settings.OPENROUTER_API_KEY),
        "gemini": (_ask_gemini, settings.GEMINI_API_KEY),
    }

    choice = (settings.AI_PROVIDER or "").strip().lower()
    order = [choice] + [n for n in ("groq", "openrouter", "gemini") if n != choice] if choice else \
        ["groq", "openrouter", "gemini"]

    return [(name, available[name][0]) for name in order if available[name][1]]


def _pick_provider() -> tuple[str, callable] | tuple[None, None]:
    chain = _providers()
    return chain[0] if chain else (None, None)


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

    chain = _providers()
    if not chain:
        logger.warning("no AI provider configured — returning the canned reply")
        return success_response(
            message="Assistant not configured.",
            data={"question": question, "answer": _CANNED, "provider": None},
            code=200,
        )

    rate_limited = False

    # Try each provider in turn: a retired model name or a bad key on one
    # should not take the assistant down while another key still works.
    for provider, ask in chain:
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
                rate_limited = True
            continue

        except Exception:  # noqa: BLE001 - network, JSON, provider quirks
            logger.exception("%s call failed", provider)
            continue

    if rate_limited:
        return error_response(
            message="The assistant is getting a lot of questions — please try again in a few seconds.",
            code=503,
        )
    return error_response(message="The assistant could not answer right now.", code=502)


@router.get("/status")
def ai_status():
    """Which provider is live, in what order, and with which model."""
    chain = _providers()
    models = {}
    if settings.GROQ_API_KEY:
        models["groq"] = _groq_model()
    if settings.OPENROUTER_API_KEY:
        models["openrouter"] = settings.OPENROUTER_MODEL
    if settings.GEMINI_API_KEY:
        models["gemini"] = (_gemini_models() or [settings.GEMINI_MODEL])[0]

    return success_response(
        message="AI status.",
        data={
            "provider": chain[0][0] if chain else None,
            "order": [name for name, _ in chain],
            "configured": bool(chain),
            "models": models,
        },
        code=200,
    )
