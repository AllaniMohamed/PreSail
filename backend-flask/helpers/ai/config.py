import os

# --- Config ---
OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY", "")
OPENROUTER_MODELS = [
    m.strip() for m in os.environ.get(
        "OPENROUTER_MODELS",
        # Placeholder defaults -- verify these are still live at
        # openrouter.ai/models (filter price = 0) before deploying.
        "openrouter/free"
    ).split(",") if m.strip()
]

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")

OPENROUTER_RPM_BUDGET = int(os.environ.get("OPENROUTER_RPM_BUDGET", "18"))
MAX_TOKENS_CEILING = int(os.environ.get("MAX_TOKENS_CEILING", "16384"))
OPENROUTER_RETRY_DELAY_SECONDS = int(os.environ.get("OPENROUTER_RETRY_DELAY_SECONDS", "5"))

SUCCESS_COOLDOWN_SECONDS = int(os.environ.get("SUCCESS_COOLDOWN_SECONDS", "900"))   # 15 min
FAILURE_COOLDOWN_SECONDS = int(os.environ.get("FAILURE_COOLDOWN_SECONDS", "300"))   # 5 min

MAX_FILE_SIZE = 30_000
SOURCE_SAMPLE_MAX_CHARS = 6_000  # source samples get tighter cap to ensure diversity per service
MAX_TOTAL_CONTEXT = 300_000