"""
ratelimit.py
A small in-memory rate limiter for the endpoints that cost something — a
password guess, an account, an AI call.

Why in-memory: the backend runs as a single Render instance, so a dict is
enough and adds no dependency. If this ever scales to more than one instance
each one would count separately — at that point this should move to Redis.
The docstring says so on purpose, because "we have rate limiting" would
otherwise be a half-truth.

What it protects:
    login / signup / forgot-password / reset-password / google / ai
"""

import time
from collections import defaultdict, deque
from typing import Deque

# path -> (max requests, window in seconds)
RULES = {
    "/api/auth/login": (10, 60),
    "/api/auth/signup": (5, 60),
    "/api/auth/forgot-password": (3, 60),
    "/api/auth/reset-password": (5, 60),
    "/api/auth/google": (10, 60),
    "/api/auth/google/complete": (5, 60),
    "/api/auth/change-password": (5, 60),
    "/api/ai/ask": (20, 60),
}

_hits: dict[tuple[str, str], Deque[float]] = defaultdict(deque)


def client_ip(headers: dict, fallback: str = "unknown") -> str:
    """
    The real caller behind Render's proxy.

    request.client.host is the proxy's address, so X-Forwarded-For is the only
    useful value — and only its first entry, because the rest are appended by
    proxies and can be set by the client.
    """
    forwarded = headers.get("x-forwarded-for") or headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return fallback


def check(path: str, ip: str) -> tuple[bool, int]:
    """
    Returns (allowed, retry_after_seconds).

    Slides a window over the hits for this (path, ip) pair and drops anything
    older than the window, so memory does not grow without bound.
    """
    rule = RULES.get(path)
    if rule is None:
        return True, 0

    limit, window = rule
    now = time.monotonic()
    bucket = _hits[(path, ip)]

    while bucket and now - bucket[0] > window:
        bucket.popleft()

    if len(bucket) >= limit:
        retry_after = int(window - (now - bucket[0])) + 1
        return False, max(retry_after, 1)

    bucket.append(now)
    return True, 0


def reset() -> None:
    """Test helper — clears every counter."""
    _hits.clear()
