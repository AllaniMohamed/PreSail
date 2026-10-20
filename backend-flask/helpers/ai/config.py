import os

# --- Config ---
OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY", "")

# Single model id instead of a maintained list. "openrouter/free" is
# OpenRouter's router alias for "best currently-available free model":
# it re-resolves per request, so a dead endpoint or a rate-limited
# provider doesn't poison every attempt the way one stale list entry
# did. If OpenRouter ever rejects the alias itself -- or you want to pin
# a specific model again ("provider/name:free") -- override via env;
# the code never changes.
OPENROUTER_MODEL = os.environ.get("OPENROUTER_MODEL", "openrouter/free")

# Retry budget for ONE openrouter_post() call. Every non-401 failure
# (rate limit, provider 5xx, truncation, empty content) spends one
# attempt. 6 roughly matches the old N-model rotation with its one
# full retry pass, without the list.
OPENROUTER_ATTEMPTS = int(os.environ.get("OPENROUTER_ATTEMPTS", "6"))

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