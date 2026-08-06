import os
import requests

SPRING_BASE_URL = os.getenv("SPRING_INTERNAL_URL", "http://backend-spring:8081")
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "")

def _headers():
    return {"X-Internal-Key": INTERNAL_API_KEY, "Content-Type": "application/json"}

def get_remaining_tries(user_key: str) -> int | None:
    r = requests.get(f"{SPRING_BASE_URL}/api/internal/credits/{user_key}",
                      headers=_headers(), timeout=5)
    r.raise_for_status()
    return r.json()["remaining"]

def decrement_tries(user_key: str, job_id: str) -> bool:
    """Idempotent on job_id -- safe to retry after a timeout without double-charging."""
    r = requests.post(f"{SPRING_BASE_URL}/api/internal/credits/{user_key}/decrement",
                       json={"job_id": job_id}, headers=_headers(), timeout=5)
    r.raise_for_status()
    return r.json()["charged"]