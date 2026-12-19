"""Settings. Every value can be set in backend/.env (see .env.example). Secrets never live in the code."""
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
    upload_dir: str = "./uploads"
    outbox_dir: str = "./outbox"                 # e-mail/SMS are planned; codes are written here as text files
    max_upload_mb: int = 5

    # development only: the API returns verification / reset codes so the UI can show them
    dev_expose_codes: bool = False

    code_minutes: int = 15                       # verification and reset codes
    max_code_attempts: int = 5
    max_failed_logins: int = 5
    lock_minutes: int = 15

    payment_provider: str = ""                   # empty = no gateway configured; payments stay "initiated"

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


settings = Settings()

if len(settings.jwt_secret) < 32:
    raise RuntimeError("JWT_SECRET is missing or shorter than 32 characters. Run backend/setup.ps1 or set it in backend/.env")
if settings.is_production and settings.dev_expose_codes:
    raise RuntimeError("DEV_EXPOSE_CODES must be false in production")
