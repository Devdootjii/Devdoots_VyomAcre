"""
config.py
Centralized application configuration.
All environment-dependent values are loaded via pydantic-settings from a `.env`
file (or real environment variables in production) — nothing is hardcoded.
"""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # --- Database ---
    # No default on purpose (Fix 3, Divyansh's fix list) — if .env or the
    # platform's env vars don't set this, the app should fail immediately
    # at startup with a clear "field required" error, not silently try to
    # connect to a fake localhost URL and produce a confusing
    # "connection refused" error later.
    DATABASE_URL: str

    # --- App ---
    APP_NAME: str = "VyomAcre Backend"
    APP_ENV: str = "development"  # development | staging | production
    DEBUG: bool = True

    # --- Gemini (Fix 8 — hackathon-mandatory Google AI integration) ---
    # No default — /api/ai/ask fails clearly if this isn't set, rather than
    # silently trying to call the Gemini API with an empty key.
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash"

    # --- AI assistant provider (Dec 2026) ---
    # Gemini's free tier rate-limits at 5 requests/minute and keeps retiring
    # model names, so the assistant now speaks to whichever free provider has
    # a key. Leave AI_PROVIDER empty to use the first one that is configured,
    # in this order: groq, openrouter, gemini.
    AI_PROVIDER: str = ""            # groq | openrouter | gemini | ""
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"   # llama-3.3-70b-versatile was retired 16 Aug 2026
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_MODEL: str = "meta-llama/llama-3.3-70b-instruct:free"

    # --- Auth (Phase 1 — T1/T2/T3) ---
    # Has a dev fallback (matches the PDF spec exactly) so local dev doesn't
    # break, but MUST be overridden with a real secret in .env on Render —
    # anyone who knows the default could forge valid tokens otherwise.
    JWT_SECRET: str = "vyomacre-dev-secret-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRY_DAYS: int = 7

    # --- CORS ---
    # Comma-separated list of allowed origins in the .env file, e.g.
    # CORS_ORIGINS=http://localhost:5173,https://vyomacre.vercel.app
    # Defaults to Vite's dev server ports so Balram/Harsh/Ritesh's local
    # frontends work immediately without extra .env setup. Add the
    # deployed Vercel URL here once it exists (Khushi — Day 5-7).
    # Note: browsers reject "*" combined with allow_credentials=True, so
    # keep this as an explicit origin list rather than a wildcard once
    # credentials (cookies/auth headers) are involved.
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # --- Google sign-in (optional) ---
    # The OAuth client id from Google Cloud Console. When empty, the
    # "Continue with Google" button is hidden and /api/auth/google returns a
    # clear "not configured" error instead of failing in a confusing way.
    GOOGLE_CLIENT_ID: str = ""

    # --- Password reset by email (optional) ---
    # SMTP credentials. Leave empty and the forgot-password endpoint still
    # answers politely but sends nothing — the UI then points people at
    # WhatsApp instead of pretending an email went out.
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_NAME: str = "VyomAcre"

    # --- Roof photo / video uploads (optional) ---
    # Files go straight from the browser to Cloudinary (an "unsigned" upload
    # preset), so no API secret ever touches this server. Empty values simply
    # disable the uploader — the rest of the app keeps working.
    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_UPLOAD_PRESET: str = ""
    MAX_PHOTOS_PER_ROOF: int = 10
    MAX_VIDEOS_PER_ROOF: int = 2

    # A listing without a photo and a walk-around video is a claim, not a
    # property. These are enforced before a roof can be verified.
    MIN_PHOTOS_PER_ROOF: int = 2
    MIN_VIDEOS_PER_ROOF: int = 1
    MAX_VIDEO_SECONDS: int = 30

    # Base URL used to build the reset link inside the email.
    APP_BASE_URL: str = "https://devdoots-vyom-acre-nine.vercel.app"
    PASSWORD_RESET_MINUTES: int = 30

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        if self.CORS_ORIGINS.strip() == "*":
            return ["*"]
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Cached settings instance — avoids re-parsing .env on every import."""
    return Settings()


settings = get_settings()