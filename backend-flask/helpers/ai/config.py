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

SUCCESS_COOLDOWN_SECONDS = int(os.environ.get("SUCCESS_COOLDOWN_SECONDS", "600"))   # 10 min
FAILURE_COOLDOWN_SECONDS = int(os.environ.get("FAILURE_COOLDOWN_SECONDS", "300"))   # 5 min

# /scan is GitHub-only (no LLM round trip), so it gets a much tighter worker
# timeout than /analyze. result_ttl controls how long a finished scan's
# cached tree/service_roles/manifest_cache stay in Redis for /analyze to
# reuse via scan_job_id -- long enough for a user to sit on the service
# picker, short enough not to accumulate stale repo snapshots.
SCAN_JOB_TIMEOUT_SECONDS = int(os.environ.get("SCAN_JOB_TIMEOUT_SECONDS", "90"))
SCAN_RESULT_TTL_SECONDS = int(os.environ.get("SCAN_RESULT_TTL_SECONDS", "900"))     # 15 min

MAX_FILE_SIZE = 30_000
SOURCE_SAMPLE_MAX_CHARS = 6_000  # source samples get tighter cap to ensure diversity per service
MAX_TOTAL_CONTEXT = 300_000