"""Configuration loaded from environment (and the repo-root .env for local dev)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import List

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[3]
API_ROOT = Path(__file__).resolve().parents[1]


def _load_env() -> None:
    # Repo-root .env first; real environment variables always win (override=False).
    for p in (REPO_ROOT / ".env", API_ROOT / ".env"):
        if p.exists():
            load_dotenv(p, override=False)


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, "") or default)
    except ValueError:
        return default


def _s(name: str, default: str = "") -> str:
    return (os.environ.get(name, "") or default).strip()


def _on_vercel() -> bool:
    return bool(_s("VERCEL") or _s("VERCEL_ENV"))


@dataclass
class Settings:
    env: str = "development"
    version: str = "0.1.0"
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    cors_origins: List[str] = field(default_factory=list)
    ai_provider: str = "anthropic"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-5-5"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o"
    embedding_provider: str = "openai"
    openai_embedding_model: str = "text-embedding-3-small"
    ncbi_api_key: str = ""
    ncbi_email: str = ""
    youtube_api_key: str = ""
    meta_oembed_token: str = ""
    store: str = "auto"  # auto | sqlite | memory | supabase
    sqlite_path: str = str(API_ROOT / ".data" / "truvexa.db")
    # limits
    max_transcript_chars: int = 200_000
    max_body_bytes: int = 10 * 1024 * 1024
    max_label_image_bytes: int = 6 * 1024 * 1024
    analyses_per_hour_user: int = 10
    analyses_per_hour_ip: int = 30
    checks_per_hour_user: int = 60
    public_posts_per_hour_ip: int = 10
    max_claims_per_analysis: int = 10
    new_account_hold_hours: float = 24.0
    cron_secret: str = ""
    site_url: str = "http://localhost:3000"
    scheduler_enabled: bool = False
    # Serverless hosts freeze the process after the response, so jobs must finish inside the request.
    inline_jobs: bool = False
    resend_api_key: str = ""
    email_from: str = ""
    expo_access_token: str = ""
    alert_active_days: int = 180
    ingest_max_attempts: int = 3
    ingest_backoff_base_s: float = 2.0
    ingest_timeout_s: float = 900.0
    max_supplements_per_run: int = 12
    delivery_max_attempts: int = 5
    watch_actions_per_hour_user: int = 120
    experiences_per_hour_user: int = 5
    experiences_per_hour_ip: int = 20
    community_actions_per_hour_user: int = 20
    citations_per_claim: int = 8
    ai_max_retries: int = 2

    @property
    def is_production(self) -> bool:
        return self.env.lower() == "production"

    @property
    def dev_auth_allowed(self) -> bool:
        return self.env.lower() == "development"

    @property
    def use_supabase(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_role_key) and self.store in ("auto", "supabase")

    @classmethod
    def from_env(cls) -> "Settings":
        _load_env()
        origins = [o.strip() for o in _s("CORS_ORIGINS", "http://localhost:3000,http://localhost:8081").split(",") if o.strip()]
        return cls(
            # A hosted (Vercel) deployment is ALWAYS production, so dev sign-in can never be reachable there.
            env="production" if _on_vercel() else (_s("TRUVELIQ_ENV") or _s("TRUVEXA_ENV", "development")).lower(),  # TRUVELIQ_ENV wins
            supabase_url=_s("SUPABASE_URL").rstrip("/"),
            supabase_service_role_key=_s("SUPABASE_SERVICE_ROLE_KEY"),
            supabase_jwt_secret=_s("SUPABASE_JWT_SECRET"),
            cors_origins=origins,
            ai_provider=_s("AI_PROVIDER", "anthropic").lower(),
            anthropic_api_key=_s("ANTHROPIC_API_KEY"),
            anthropic_model=_s("ANTHROPIC_MODEL", "claude-sonnet-5-5"),
            openai_api_key=_s("OPENAI_API_KEY"),
            openai_model=_s("OPENAI_MODEL", "gpt-4o"),
            embedding_provider=_s("EMBEDDING_PROVIDER", "openai").lower(),
            openai_embedding_model=_s("OPENAI_EMBEDDING_MODEL", "text-embedding-3-small"),
            ncbi_api_key=_s("NCBI_API_KEY"),
            ncbi_email=_s("NCBI_EMAIL"),
            youtube_api_key=_s("YOUTUBE_API_KEY"),
            meta_oembed_token=_s("META_OEMBED_TOKEN"),
            store=_s("TRUVEXA_STORE", "auto").lower(),
            sqlite_path=_s("TRUVEXA_SQLITE_PATH", str(API_ROOT / ".data" / "truvexa.db")),
            analyses_per_hour_user=_int("RATE_ANALYSES_PER_HOUR_USER", 10),
            cron_secret=_s("CRON_SECRET"),
            site_url=_s("NEXT_PUBLIC_SITE_URL", "http://localhost:3000").rstrip("/"),
            scheduler_enabled=_s("SCHEDULER_ENABLED").lower() == "true",
            inline_jobs=_s("INLINE_JOBS").lower() == "true" or _on_vercel(),
            resend_api_key=_s("RESEND_API_KEY"),
            email_from=_s("EMAIL_FROM"),
            expo_access_token=_s("EXPO_ACCESS_TOKEN"),
            alert_active_days=_int("ALERT_ACTIVE_DAYS", 180),
            new_account_hold_hours=float(_s("NEW_ACCOUNT_HOLD_HOURS", "24") or 24),
            analyses_per_hour_ip=_int("RATE_ANALYSES_PER_HOUR_IP", 30),
        )

    def validate_for_startup(self) -> List[str]:
        """Return warnings; raise for unsafe production configuration."""
        warnings: List[str] = []
        if self.env not in ("development", "production", "test"):
            warnings.append("TRUVELIQ_ENV / TRUVEXA_ENV should be 'development' or 'production'.")
        if self.is_production:
            if not (self.supabase_jwt_secret or self.supabase_url):
                raise RuntimeError("Set SUPABASE_URL (JWT signing keys) or SUPABASE_JWT_SECRET (legacy) when TRUVELIQ_ENV/TRUVEXA_ENV=production.")
            if not self.use_supabase:
                raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production.")
        return warnings
