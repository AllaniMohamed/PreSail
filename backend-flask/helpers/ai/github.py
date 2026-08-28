import base64
import requests
from urllib.parse import urlparse
from .config import MAX_FILE_SIZE

def parse_github_url(url: str) -> tuple[str, str]:
    url = url.strip().rstrip("/")
    if url.endswith(".git"):
        url = url[:-4]
    parts = urlparse(url).path.strip("/").split("/")
    if len(parts) < 2:
        raise ValueError("Cannot parse owner/repo from URL")
    return parts[0], parts[1]


def gh_headers(token: str | None = None) -> dict:
    h = {"Accept": "application/vnd.github+json"}
    if token:
        h["Authorization"] = f"Bearer {token}"
    return h


def fetch_tree(owner: str, repo: str, token: str | None = None) -> list[dict]:
    url = f"https://api.github.com/repos/{owner}/{repo}/git/trees/HEAD?recursive=1"
    r = requests.get(url, headers=gh_headers(token), timeout=15)
    r.raise_for_status()
    return [item for item in r.json().get("tree", []) if item["type"] == "blob"]


def fetch_file_content(owner: str, repo: str, path: str, max_size: int = MAX_FILE_SIZE, token: str | None = None) -> str | None:
    try:
        url = f"https://api.github.com/repos/{owner}/{repo}/contents/{path}"
        r = requests.get(url, headers=gh_headers(token), timeout=10)
        if r.status_code != 200:
            return None
        data = r.json()
        if data.get("encoding") != "base64":
            return None
        raw = base64.b64decode(data["content"])

        # A NUL byte is the cheapest, most reliable binary signal -- real
        # text essentially never contains one, and it catches binaries an
        # extension list would miss (extensionless executables, keystores,
        # .wasm, .DS_Store, etc.) without maintaining a blacklist.
        if b"\x00" in raw:
            return None

        try:
            content = raw.decode("utf-8")
        except UnicodeDecodeError:
            # Not UTF-8, but not necessarily binary either -- Latin-1/
            # Windows-1252 text is common and legitimate. latin-1 never
            # raises (it maps every byte 0-255), so this preserves that
            # content instead of discarding it outright.
            content = raw.decode("latin-1")

        return content[:max_size]
    except Exception:
        # A single malformed file should never take down the whole
        # analyze() request -- this used to be able to raise unhandled
        # from inside build_context, which sits outside app.py's try/except.
        return None