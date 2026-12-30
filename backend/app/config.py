# from logging import DEBUG

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV = Path(__file__).resolve().parents[1] / ".env"


class Settings(BaseSettings):
    APP_NAME: str = "Ship Happens"
    DATABASE_URL: str
    DEBUG: bool = True

    # Optional LLM configuration (supports API, GROQ_API_KEY, etc.)
    API: str | None = None
    GROQ_API_KEY: str | None = None
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    LLM_TIMEOUT_SECONDS: int = 12

    model_config = SettingsConfigDict(
        env_file=str(_BACKEND_ENV),
        extra="ignore"
    )

    @property
    def llm_api_key(self) -> str | None:
        raw = self.GROQ_API_KEY or self.API
        if not raw:
            return None
        return raw.strip().strip('"').strip("'") or None


settings = Settings()


#basesetting bascailly lets you import env vars and setting = Setting() allows other modules to import setting
# right now SQLite will create a local database named shit_happens.db cause its a assignment proejct setting complete database with postgress does not make any sense