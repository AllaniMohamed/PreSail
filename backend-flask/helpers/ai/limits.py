import time
import redis as _redis_lib
from .config import REDIS_URL, OPENROUTER_RPM_BUDGET

_redis = _redis_lib.from_url(REDIS_URL)

def throttle_openrouter():
    """Shared per-minute budget across all RQ worker processes -- without
    this, 4 concurrent workers each fire independently and can collectively
    blow past 20/min even with zero errors on any single call."""
    while True:
        window = int(time.time() // 60)
        key = f"openrouter:rpm:{window}"
        count = _redis.incr(key)
        if count == 1:
            _redis.expire(key, 60)
        if count <= OPENROUTER_RPM_BUDGET:
            return
        time.sleep(1)

def _cooldown_key(user_key, kind, repo=None):
    return f"cooldown:{user_key}:{kind}:{repo}" if repo else f"cooldown:{user_key}:{kind}"

def is_in_cooldown(user_key, kind, repo=None):
    return _redis.exists(_cooldown_key(user_key, kind, repo)) == 1

def set_cooldown(user_key, kind, seconds, repo=None):
    # NX -- first call wins. Without this, repeated status polls on an
    # already-finished job would keep pushing the TTL out forever.
    _redis.set(_cooldown_key(user_key, kind, repo), "1", ex=seconds, nx=True)