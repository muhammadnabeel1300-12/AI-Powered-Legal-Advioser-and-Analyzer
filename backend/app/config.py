"""Settings. Every value can be set in backend/.env (see .env.example). Secrets never live in the code."""
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"                 # development | test | production
    mongodb_uri: str = "mongodb://127.0.0.1:27017"
    mongodb_db: str = "pakistan_legal_advisor"
    mongodb_timeout_ms: int = 4000

    jwt_secret: str = ""                         # required, 32+ random characters
    jwt_issuer: str = "ala-api"
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    cookie_secure: bool = False                  # true behind HTTPS
    refresh_cookie: str = "ala_rt"

    cors_origins: str = "http://localhost:5173,http://localhost:4173"
    data_key: str = ""                           # 32 random bytes in base64; encrypts stored files and two-factor secrets. Losing it loses the files
    storage_provider: str = "local"              # local (files on disk) | gridfs (inside MongoDB, for hosts whose disk is wiped)
    upload_dir: str = "./uploads"
    outbox_dir: str = "./outbox"                 # e-mail/SMS are planned; codes are written here as text files
    max_upload_mb: int = 4                       # Vercel accepts requests up to 4.5 MB
    auto_setup: bool = True                      # create collections, indexes and roles at start (off on Vercel: run scripts.init_db once)

    # development only: the API returns verification / reset codes so the UI can show them
    dev_expose_codes: bool = False

    # E-mail over HTTPS (Brevo), because free hosts block the normal mail ports. Empty = no e-mail is sent.
    brevo_api_key: str = ""
    email_from: str = ""                         # a sender address confirmed in Brevo

    # Simple-word explanations by a language model (any OpenAI-compatible service). Empty key = only quoted sections.
    llm_api_key: str = ""
    llm_base_url: str = "https://api.groq.com/openai/v1"
    llm_model: str = "openai/gpt-oss-120b"
    llm_daily_total: int = 95                    # the free plan allows 100 requests a day
    llm_daily_user: int = 15

    # "Continue with Google". The client ID is public; empty = the button says it is not available yet.
    google_client_id: str = ""

    # Search by meaning (Qdrant). Empty address = the Qdrant engine runs inside this server.
    search_by_meaning: bool = True
    qdrant_url: str = ""
    qdrant_api_key: str = ""

    code_minutes: int = 15                       # verification and reset codes
    max_code_attempts: int = 5
    max_failed_logins: int = 5
    lock_minutes: int = 15

    # The first Super Admin: SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD, SUPER_ADMIN_NAME (the older names INITIAL_ADMIN_* still work).
    # Made once by scripts.seed_super_admin, or at start-up when the database has no Super Admin. Then remove the password from .env.
    initial_admin_email: str = Field("", validation_alias=AliasChoices("super_admin_email", "initial_admin_email"))
    initial_admin_password: str = Field("", validation_alias=AliasChoices("super_admin_password", "initial_admin_password"))
    initial_admin_name: str = Field("Super Admin", validation_alias=AliasChoices("super_admin_name", "initial_admin_name"))

    # How many reverse proxies append to X-Forwarded-For in front of the API (0 = none, use the socket address).
    # Too low: all visitors share one rate limit. Too high: a visitor can choose the address we see.
    trusted_proxy_hops: int = 0

    payment_provider: str = ""                   # empty = no gateway configured; payments stay "initiated"

    @property
    def mongodb_host(self) -> str:
        """The server name only. The full address can hold a password, so it is never logged or printed."""
        return self.mongodb_uri.split("://", 1)[-1].rsplit("@", 1)[-1].split("/", 1)[0].split("?", 1)[0]

    @property
    def explains(self) -> bool:
        return bool(self.llm_api_key)

    @property
    def sends_email(self) -> bool:
        return bool(self.brevo_api_key and self.email_from)

    @property
    def can_deliver_codes(self) -> bool:
        """In production a code is useless unless it can be e-mailed; elsewhere it is in backend/outbox."""
        return self.sends_email or not self.is_production

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


settings = Settings()

if settings.storage_provider not in ("local", "gridfs"):
    raise RuntimeError("STORAGE_PROVIDER must be local or gridfs")

if len(settings.jwt_secret) < 32:
    raise RuntimeError("JWT_SECRET is missing or shorter than 32 characters. Run backend/setup.ps1 or set it in backend/.env")
if settings.is_production and not settings.data_key:
    raise RuntimeError("DATA_KEY is missing: stored files must be encrypted in production")
if settings.is_production and settings.dev_expose_codes:
    raise RuntimeError("DEV_EXPOSE_CODES must be false in production")
