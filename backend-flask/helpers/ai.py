import os
import base64
import itertools
import json
import re
import requests
from urllib.parse import urlparse
from json_repair import repair_json
import time
import redis as _redis_lib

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

_redis = _redis_lib.from_url(os.environ.get("REDIS_URL", "redis://localhost:6379/0"))
# Stay a couple requests under OpenRouter's hard 20/min ceiling. This cap
# doesn't move regardless of account balance -- it's the actual concurrency
# limiter, not the $10 daily-quota bump.
OPENROUTER_RPM_BUDGET = int(os.environ.get("OPENROUTER_RPM_BUDGET", "18"))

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

SUCCESS_COOLDOWN_SECONDS = int(os.environ.get("SUCCESS_COOLDOWN_SECONDS", "900"))   # 15 min
FAILURE_COOLDOWN_SECONDS = int(os.environ.get("FAILURE_COOLDOWN_SECONDS", "300"))   # 5 min

def _cooldown_key(user_key, kind, repo=None):
    return f"cooldown:{user_key}:{kind}:{repo}" if repo else f"cooldown:{user_key}:{kind}"

def is_in_cooldown(user_key, kind, repo=None):
    return _redis.exists(_cooldown_key(user_key, kind, repo)) == 1

def set_cooldown(user_key, kind, seconds, repo=None):
    # NX -- first call wins. Without this, repeated status polls on an
    # already-finished job would keep pushing the TTL out forever.
    _redis.set(_cooldown_key(user_key, kind, repo), "1", ex=seconds, nx=True)

PRIORITY_FILES = [
    "Dockerfile", "docker-compose.yml", "docker-compose.yaml", ".dockerignore",
    ".github/workflows", ".gitlab-ci.yml", "Jenkinsfile", ".circleci/config.yml",
    "package.json", ".nvmrc", ".node-version",
    "requirements.txt", "Pipfile", "pyproject.toml", "setup.py", "setup.cfg",
    ".env.example", ".env.sample", "config.py", "config.js", "config.yml",
    "Procfile", "railway.json", "render.yaml", "fly.toml", "vercel.json",
    "netlify.toml", "app.yaml", "serverless.yml", "pom.xml", "build.gradle",
    "build.gradle.kts", "settings.gradle", "application.properties",
    "application.yml", "src/main/resources/application.properties",
    "src/main/resources/application.yml", "README.md", "README.rst",
]

# Existence matters for these (has_package_lock check etc.) but content never
# does — fetching them would burn most of MAX_TOTAL_CONTEXT on dependency
# trees with zero audit signal. Track presence without fetching content.
EXISTENCE_ONLY_FILES = {
    "package-lock.json", "yarn.lock", "pnpm-lock.yaml",
    "Gemfile.lock", "composer.lock", "poetry.lock",
}

MAX_FILE_SIZE = 30_000
SOURCE_SAMPLE_MAX_CHARS = 6_000  # source samples get tighter cap to ensure diversity per service
MAX_TOTAL_CONTEXT = 300_000

# Required keys and their expected types
REQUIRED_KEYS = {
    "deployability_score": int,
    "score_breakdown": dict,
    "deploy_risk": str,
    "detected_stack": dict,
    "missing_configs": list,
    "issues": list,
    "dockerfile_recommendation": str,
    "top_fixes": list,
    "summary": str,
}

# Canonical categories for score_breakdown (each scored 0-20)
SCORE_CATEGORIES = ["Containerization", "Security", "Configuration", "Code Quality", "CI/CD"]


# -- helpers ------------------------------------------------------------------
LANGUAGE_EXTENSIONS = {
    "python": {".py"},
    "node":   {".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".ejs", ".hbs", ".pug", ".njk"},
    "java":   {".java", ".kt"},
    "go":     {".go"},
    "ruby":   {".rb", ".erb"},
    "php":    {".php"},
}

# Vendored/generated code shouldn't count toward "what language is this repo"
IGNORED_DIR_SEGMENTS = {
    "node_modules", "vendor", "dist", "build", ".venv", "venv", ".idea",
    "__pycache__", "target", ".next", "coverage", ".vscode"
}

def is_vendored_path(path: str) -> bool:
    """True if path lives under a vendored/generated directory -- excluded
    from language detection, coverage stats, and file selection alike."""
    return any(f"/{seg}/" in f"/{path}/" for seg in IGNORED_DIR_SEGMENTS)

def detect_vendored_dirs(tree: list[dict]) -> list[str]:
    """Which known vendored/generated directory names are actually present
    in the raw tree -- a name-level boolean signal, never a path list, and
    computed before anything is stripped or fetched."""
    present = set()
    for item in tree:
        parts = item["path"].split("/")[:-1]  # directory components only
        present.update(seg for seg in parts if seg in IGNORED_DIR_SEGMENTS)
    return sorted(present)

def strip_vendored(tree: list[dict]) -> list[dict]:
    """Drop every file under a vendored/generated directory before it can
    reach service detection, priority matching, or fetching. Presence is
    recorded via detect_vendored_dirs() -- content is never scanned."""
    return [item for item in tree if not is_vendored_path(item["path"])]

def gitignore_issue(vendored_dirs: list[str]) -> dict | None:
    """Python-confirmed, not LLM-inferred -- we already know this for a fact."""
    if not vendored_dirs:
        return None
    names  = ", ".join(vendored_dirs)
    plural = "ies" if len(vendored_dirs) > 1 else "y"
    return {
        "title": "Missing or Faulty .gitignore",
        "severity": "HIGH",
        "context": (
            f"Vendored/generated director{plural} ({names}) are committed to the "
            f"repository. These should never be tracked in git — add them to "
            f".gitignore and purge them from history (`git rm -r --cached <dir>`, "
            f"or BFG Repo-Cleaner for large histories)."
        ),
    }

def gitignore_fix(vendored_dirs: list[str]) -> str | None:
    if not vendored_dirs:
        return None
    names = ", ".join(f"{d}/" for d in vendored_dirs)
    return f"Add {names} to .gitignore and purge them from git history."

def detect_language_from_tree(tree: list[dict]) -> str:
    """
    Deterministically detect the dominant language by summing blob sizes
    per extension family across the repo's file tree (GitHub's trees API
    returns 'size' for each blob). Replaces keyword-scanning Gemma's
    free-text output, which always resolved to whichever language was
    checked first in a fixed if/elif chain -- wrong for polyglot repos.
    """
    weight = {lang: 0 for lang in LANGUAGE_EXTENSIONS}
    for item in tree:
        path = item["path"]
        if is_vendored_path(path):
            continue
        ext = "." + path.rsplit(".", 1)[-1].lower() if "." in path else ""
        for lang, exts in LANGUAGE_EXTENSIONS.items():
            if ext in exts:
                weight[lang] += item.get("size", 1)
                break
    if not any(weight.values()):
        return "other"
    return max(weight, key=weight.get)

def count_analyzable_files(tree: list[dict]) -> int:
    """Total file count excluding vendored/generated directories -- used as
    the coverage denominator so committed node_modules/vendor/etc. don't
    inflate 'total_files_in_repo' and produce a misleadingly low
    coverage_ratio on repos that are already being flagged for that bloat."""
    return sum(1 for item in tree if not is_vendored_path(item["path"]))

SERVICE_MANIFESTS = {
    "package.json", "requirements.txt", "pyproject.toml", "pom.xml",
    "build.gradle", "build.gradle.kts", "go.mod", "Gemfile", "composer.json",
}

# Config-file fingerprints, same approach Vercel/Nx/Turborepo use to decide
# what a monorepo subfolder *is* -- deterministic, no LLM guessing needed.
FRONTEND_MARKERS = {
    "next.config.js", "next.config.mjs", "next.config.ts",
    "angular.json", "vite.config.js", "vite.config.ts",
    "vue.config.js", "nuxt.config.js", "nuxt.config.ts",
    "svelte.config.js", "index.html",
}
BACKEND_MARKERS = {
    "manage.py", "wsgi.py", "asgi.py", "main.go", "Program.cs",
}
# Only package.json is ecosystem-ambiguous (Node can be a SPA or an API).
# Every other manifest in SERVICE_MANIFESTS belongs to a language Preflight
# has no frontend story for, so it's backend by default.
AMBIGUOUS_MANIFESTS = {"package.json"}
FRONTEND_DEPS = {"react", "react-dom", "vue", "@angular/core", "svelte", "next", "vite", "gatsby"}
BACKEND_DEPS = {"express", "fastify", "koa", "@nestjs/core", "hapi", "restify"}

SOURCE_CODE_EXTENSIONS = {
    ".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
    ".java", ".kt", ".go", ".rb", ".php",
}
SOURCE_SAMPLES_PER_SERVICE = 1  # keep small; scales with service count

# Any dir segment used by common migration tooling -- Prisma, Django,
# Rails, Alembic, Knex, Flyway, Laravel, etc. -- regardless of language
# or which service it lives under. Not tied to Prisma specifically.
MIGRATION_DIR_SEGMENTS = {"migrations", "migration", "versions", "migrate"}
MIGRATION_SAMPLE_CAP = 2  # earliest + latest per migration dir is enough signal
# Files that ride alongside every migration history but carry zero schema
# content -- excluded outright so they can never win the earliest/latest
# slot away from an actual migration (alphabetically "m" > "2026...", so
# without this a lock file silently displaces the newest real migration).
MIGRATION_META_FILES = {"migration_lock.toml", "__init__.py"}

def _assign_service_dir(path: str, service_dirs: list[str]) -> str:
    """Map a file to its owning service dir -- the deepest matching prefix,
    so a nested service's files don't get attributed to the root service."""
    best = ""
    for d in service_dirs:
        if d and (path == d or path.startswith(d + "/")) and len(d) > len(best):
            best = d
    return best

def _sample_bucket(path: str, service_dirs: list[str]) -> str:
    """Grouping key used for BOTH guaranteed sampling and round-robin fill.
    Files inside a detected service group by that service, same as before.
    Files outside any detected service -- ad-hoc scripts/, tools/, ops
    helpers, or any other un-manifested directory -- group by their own
    top-level segment instead of collapsing into one shared "" bucket.
    These unmanaged directories are a common home for hardcoded
    credentials and deploy scripts in any repo, not just this one, and a
    flat catch-all let them get starved out by whichever service or
    migration folder happened to sort first."""
    d = _assign_service_dir(path, service_dirs)
    if d:
        return d
    parts = path.split("/")
    return f"~orphan:{parts[0]}" if len(parts) > 1 else "~orphan:root"

def _migration_group_key(path: str) -> str | None:
    """None if `path` isn't under a migration-history directory. Otherwise
    the path up through (and including) the migration-dir segment, so
    every migration belonging to the same history -- regardless of tool or
    service -- groups together for capping."""
    parts = path.split("/")
    for i, seg in enumerate(parts[:-1]):
        if seg.lower() in MIGRATION_DIR_SEGMENTS:
            return "/".join(parts[: i + 1])
    return None

def _is_source_candidate(path: str) -> bool:
    name = path.rsplit("/", 1)[-1]
    stem = name.rsplit(".", 1)[0].lower()
    ext = "." + name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in SOURCE_CODE_EXTENSIONS:
        return False
    if "test" in stem or "spec" in stem or stem in ("index", "types", "constants"):
        return False
    if any(f"/{seg}/" in f"/{path}/" for seg in IGNORED_DIR_SEGMENTS):
        return False
    return True

def _owned_files(d: str, tree: list[dict], service_dirs: list[str]) -> list[dict]:
    """Files whose deepest-matching service dir is exactly `d`. This is the
    key to handling nested monorepos correctly: a root service's markers
    are checked only against files it actually owns, so a repo where the
    backend lives at root with a `frontend/` subfolder -- or the reverse,
    a frontend root with a `backend/` API folder -- doesn't get one
    service's config files bleeding into the other's classification."""
    return [item for item in tree if _assign_service_dir(item["path"], service_dirs) == d]

def classify_service_role(
    d: str,
    tree: list[dict],
    service_dirs: list[str],
    manifest_content: str | None,
) -> str:
    """Deterministically classify a detected service dir as 'frontend',
    'backend', or 'unknown'. Cascade, cheapest/most-certain signal first:
    1) framework config file fingerprint (owned files only)
    2) manifest type -- anything but package.json is unambiguous here
    3) package.json dependency graph (only fetched when 1+2 don't resolve it)
    4) directory name as a last-resort weak signal
    """
    owned = _owned_files(d, tree, service_dirs)
    names = {item["path"].rsplit("/", 1)[-1] for item in owned}

    if names & FRONTEND_MARKERS:
        return "frontend"
    if names & BACKEND_MARKERS:
        return "backend"

    manifest_name = next((n for n in names if n in SERVICE_MANIFESTS), None)
    if manifest_name and manifest_name not in AMBIGUOUS_MANIFESTS:
        return "backend"

    if manifest_content:
        try:
            parsed = json.loads(manifest_content)
            deps = set(parsed.get("dependencies", {})) | set(parsed.get("devDependencies", {}))
        except (json.JSONDecodeError, TypeError, AttributeError):
            deps = set()
        if deps & FRONTEND_DEPS:
            return "frontend"
        if deps & BACKEND_DEPS:
            return "backend"

    dirname = (d.rsplit("/", 1)[-1] if d else "").lower()
    if dirname in {"frontend", "client", "web", "ui"}:
        return "frontend"
    if dirname in {"backend", "server", "api"}:
        return "backend"
    return "unknown"

def classify_all_service_roles(
    owner: str, repo: str, tree: list[dict], token: str | None = None
) -> tuple[dict[str, str], dict[str, str]]:
    """Classify every detected service dir. Only fetches content for the
    genuinely ambiguous case (a package.json-rooted service with no marker
    file present) -- one small GitHub API call per ambiguous service, never
    per source file, never an LLM call. Returns (roles, manifest_cache) so
    build_context can reuse any manifest content already fetched here
    instead of hitting the GitHub API for it twice."""
    service_dirs = detect_service_dirs(tree)
    by_path = {item["path"]: item for item in tree}
    roles: dict[str, str] = {}
    manifest_cache: dict[str, str] = {}

    for d in service_dirs:
        owned = _owned_files(d, tree, service_dirs)
        names = {item["path"].rsplit("/", 1)[-1] for item in owned}

        manifest_content = None
        if "package.json" in names and not (names & FRONTEND_MARKERS) and not (names & BACKEND_MARKERS):
            manifest_path = f"{d}/package.json" if d else "package.json"
            if manifest_path in by_path:
                manifest_content = fetch_file_content(owner, repo, manifest_path, max_size=MAX_FILE_SIZE, token=token)
                if manifest_content is not None:
                    manifest_cache[manifest_path] = manifest_content

        roles[d] = classify_service_role(d, tree, service_dirs, manifest_content)

    return roles, manifest_cache

def detect_service_dirs(tree: list[dict]) -> list[str]:
    """Directories containing their own dependency manifest -- treated as
    independent services. Root-level manifest = "" (repo-root service)."""
    dirs = set()
    for item in tree:
        path = item["path"]
        if path.split("/")[-1] in SERVICE_MANIFESTS:
            dirs.add(path.rsplit("/", 1)[0] if "/" in path else "")
    return sorted(dirs)


def detect_architecture(tree: list[dict]) -> str:
    """Determine if the repo is single-service, monolithic backend, or microservices."""
    service_dirs = detect_service_dirs(tree)

    # No service manifests at all - likely not a backend repo
    if not service_dirs:
        return "Single-Service"

    # Only one service (root or single subdirectory)
    if len(service_dirs) == 1:
        return "Single-Service"

    # Multiple services - determine if monolithic or microservices
    # Monolithic: root-level backend + frontend subdirectory
    # Microservices: multiple backend services or no clear root backend
    if "" in service_dirs:  # Root has a manifest
        # If root is backend and there's only a frontend subdirectory, it's monolithic
        non_root = [d for d in service_dirs if d]
        if len(non_root) == 1:
            return "Monolithic"

    # Multiple non-root services or multiple backend services = microservices
    return "Microservices"


def identify_scanned_service(tree: list[dict], service_roles: dict[str, str] | None = None) -> str | None:
    """Identify which service is being scanned in a microservices repo.
    Returns None for single-service/monolithic repos."""
    service_roles = service_roles or {}
    service_dirs = detect_service_dirs(tree)
    architecture = detect_architecture(tree)

    if architecture != "Microservices":
        return None

    # Defensive: should never happen if architecture is Microservices
    if not service_dirs:
        return "root"

    # Filter services by role, excluding frontend services
    backend_services = [d for d in service_dirs if service_roles.get(d) == "backend"]
    unknown_services = [d for d in service_dirs if service_roles.get(d) == "unknown"]
    frontend_services = [d for d in service_dirs if service_roles.get(d) == "frontend"]
    unclassified = [d for d in service_dirs if d not in service_roles]

    # Priority: backend > unknown > unclassified > frontend (last resort)
    if backend_services:
        return backend_services[0] or "root"
    if unknown_services:
        return unknown_services[0] or "root"
    if unclassified:
        return unclassified[0] or "root"
    if frontend_services:
        # Only use frontend as absolute last resort
        return frontend_services[0] or "root"

    # Ultimate fallback - should never reach here
    return service_dirs[0] or "root"

def detect_stack_by_service(tree: list[dict]) -> dict[str, str]:
    """Per-service dominant language, scoped to each detected service
    directory. Lets the report surface every real component instead of
    collapsing a polyglot repo into one global winner."""
    result = {}
    for d in detect_service_dirs(tree):
        prefix = f"{d}/" if d else ""
        scoped = tree if not d else [i for i in tree if i["path"].startswith(prefix)]
        lang = detect_language_from_tree(scoped)
        if lang != "other":
            result[d or "root"] = lang
    return result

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


def is_priority(path: str) -> bool:
    name = path.split("/")[-1]
    for p in PRIORITY_FILES:
        if path == p or name == p or path.startswith(p):
            return True
    return False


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

def select_files(
    tree: list[dict], service_roles: dict[str, str] | None = None
) -> tuple[list[dict], set[str]]:
    """Return (files_to_fetch, source_sample_paths).

    service_roles maps service dir -> 'frontend'/'backend'/'unknown' (see
    classify_all_service_roles). Frontend-classified dirs still get their
    manifest + Dockerfile guaranteed (useful stack-detection signal, cheap),
    but never a source-code sample or a slot in the general fill -- that's
    the budget frontend files were burning in large monorepos."""
    service_roles = service_roles or {}
    by_path = {item["path"]: item for item in tree}
    seen, guaranteed = set(), []
    source_samples = set()

    # Guarantee committed .env files reach the LLM regardless of size budget --
    # this is a security-critical signal, it can't be allowed to depend on
    # whether priority/rest fill happens to reach it before the context cap.
    for path in scan_committed_env_files(tree):
        if path in by_path and path not in seen:
            guaranteed.append(by_path[path])
            seen.add(path)

    # Authentication must be assessed from central config AND route/middleware
    # evidence, not from whichever one source file happened to be largest.
    #
    # This fixes cases such as Symfony security.yaml/security.yml, Spring
    # SecurityConfig, Django settings.py, Rails ApplicationController, Express
    # middleware, FastAPI dependencies, etc. being omitted by the normal context
    # selection budget.
    for path in scan_auth_evidence_files(tree):
        if path in by_path and path not in seen:
            guaranteed.append(by_path[path])
            seen.add(path)

    # Guarantee each detected service contributes its manifest + Dockerfile
    # before the global priority list runs, so coverage isn't dominated by
    # whichever service happens to sort first in the tree.
    for d in detect_service_dirs(tree):
        dockerfile_path = f"{d}/Dockerfile" if d else "Dockerfile"
        if dockerfile_path in by_path and dockerfile_path not in seen:
            guaranteed.append(by_path[dockerfile_path]); seen.add(dockerfile_path)
        for item in tree:
            path = item["path"]
            parent = path.rsplit("/", 1)[0] if "/" in path else ""
            if parent == d and path.split("/")[-1] in SERVICE_MANIFESTS and path not in seen:
                guaranteed.append(item)
                seen.add(path)

    service_dirs = detect_service_dirs(tree)

    # Cap migration-history dirs to their earliest + latest file, for ANY
    # migration tool under ANY service (or root) -- these are usually
    # dozens of near-duplicate auto-generated files with very low
    # incremental audit value past the first one, and were crowding out
    # real source files and orphan scripts in large monorepos.
    migration_groups: dict[str, list[str]] = {}
    for item in tree:
        if item["path"].split("/")[-1] in MIGRATION_META_FILES:
            continue  # lock/marker files, never real schema content -- see below
        key = _migration_group_key(item["path"])
        if key:
            migration_groups.setdefault(key, []).append(item["path"])
    migration_keep = set()
    for paths in migration_groups.values():
        paths_sorted = sorted(paths)
        migration_keep.update(paths_sorted[:1] + paths_sorted[-1:])

    files_by_service: dict[str, list[dict]] = {}
    for item in tree:
        if _is_source_candidate(item["path"]):
            bucket = _sample_bucket(item["path"], service_dirs)
            if service_roles.get(bucket) == "frontend":
                continue  # frontend source doesn't inform backend deployability
            files_by_service.setdefault(bucket, []).append(item)
            source_samples.add(item["path"])

    for bucket in files_by_service:
        if service_roles.get(bucket) == "frontend":
            continue
        pool = sorted(files_by_service[bucket], key=lambda i: i.get("size", 0), reverse=True)
        for item in pool[:SOURCE_SAMPLES_PER_SERVICE]:
            if item["path"] not in seen:
                guaranteed.append(item)
                seen.add(item["path"])

    priority, rest_by_bucket = [], {}
    for item in tree:
        if item["path"] in seen:
            continue
        name = item["path"].split("/")[-1]
        if name in EXISTENCE_ONLY_FILES:
            continue  # noted via tree presence, never fetched for content
        if _migration_group_key(item["path"]) and item["path"] not in migration_keep:
            continue  # capped -- keep only earliest + latest per migration dir
        bucket = _sample_bucket(item["path"], service_dirs)
        # Frontend noise (styles, components, assets, fixtures) never gets a
        # general-fill slot; deploy-relevant files (Dockerfile/CI/manifest)
        # still can via is_priority, since a frontend needs deploying too.
        if service_roles.get(bucket) == "frontend" and not is_priority(item["path"]):
            continue
        if is_priority(item["path"]):
            priority.append(item)
        else:
            rest_by_bucket.setdefault(bucket, []).append(item)

    # Round-robin the general fill one file per bucket per pass, instead of
    # tree order (roughly alphabetical). Otherwise whichever service or
    # migration folder sorts first drains the whole context budget before
    # everything else -- including un-manifested dirs like scripts/ -- gets
    # any depth past its single guaranteed sample.
    rest = [
        item
        for group in itertools.zip_longest(*rest_by_bucket.values())
        for item in group
        if item is not None
    ]

    # Auth-evidence files need the same tighter source cap as normal source
    # samples. They can include several controllers/config files, so never let
    # one huge generated-ish config consume the entire repository context.
    auth_evidence_paths = set(scan_auth_evidence_files(tree))

    return guaranteed + priority + rest, (source_samples | auth_evidence_paths)

def build_context(owner: str, repo: str, tree: list[dict], token: str | None = None) -> tuple[str, list[str], list[str]]:
    repo_context = ""
    fetched_paths, failed_paths = [], []
    service_roles, manifest_cache = classify_all_service_roles(owner, repo, tree, token=token)
    files_to_fetch, source_samples = select_files(tree, service_roles)
    auth_evidence_paths = set(scan_auth_evidence_files(tree))
    for item in files_to_fetch:
        if len(repo_context) >= MAX_TOTAL_CONTEXT:
            break
        path = item["path"]
        if path in auth_evidence_paths:
            max_size = AUTH_EVIDENCE_MAX_CHARS
        elif path in source_samples:
            max_size = SOURCE_SAMPLE_MAX_CHARS
        else:
            max_size = MAX_FILE_SIZE
        # Reuse content already fetched during role classification instead
        # of hitting the GitHub API for the same manifest twice.
        content = manifest_cache.get(path)
        if content is None:
            content = fetch_file_content(owner, repo, path, max_size=max_size, token=token)
        if content is None:
            failed_paths.append(item["path"])
            continue
        repo_context += f"\n\n=== {item['path']} ===\n{content}"
        fetched_paths.append(item["path"])
    return repo_context, fetched_paths, failed_paths


def validate_report(raw_report: dict) -> dict:
    """Coerce every field to its expected type so the UI never crashes."""
    out = {}
    for key, typ in REQUIRED_KEYS.items():
        val = raw_report.get(key)

        if key == "deployability_score":
            try:
                out[key] = max(0, min(100, int(val)))
            except (TypeError, ValueError):
                out[key] = 0

        elif key == "score_breakdown":
            # Always emit all 5 canonical categories, each clamped 0-20.
            clean = {}
            src = val if isinstance(val, dict) else {}
            for cat in SCORE_CATEGORIES:
                v = src.get(cat)
                try:
                    clean[cat] = max(0, min(20, int(v)))
                except (TypeError, ValueError):
                    clean[cat] = 0
            out[key] = clean

        elif key == "detected_stack":
            src = val if isinstance(val, dict) else {}
            components_src = src.get("components")
            out[key] = {
                "language": _as_str_or_none(src.get("language")),
                "framework": _as_str_or_none(src.get("framework")),
                "database": _as_str_or_none(src.get("database")),
                "deploy_target": _as_str_or_none(src.get("deploy_target")),
                "architecture": _as_str_or_none(src.get("architecture")),
                "scanned_service": _as_str_or_none(src.get("scanned_service")),
                "components": components_src if isinstance(components_src, dict) else {},
            }

        elif key == "issues":
            # List of {title, severity, context} dicts
            cleaned = []
            if isinstance(val, list):
                for item in val:
                    if isinstance(item, dict):
                        sev = str(item.get("severity", "MEDIUM")).upper()
                        if sev not in ("CRITICAL", "HIGH", "MEDIUM", "LOW"):
                            sev = "MEDIUM"
                        cleaned.append({
                            "title": str(item.get("title", "")),
                            "severity": sev,
                            "context": str(item.get("context", "")),
                        })
                    elif isinstance(item, str):
                        cleaned.append({"title": item, "severity": "MEDIUM", "context": ""})
            out[key] = cleaned

        elif key == "top_fixes":
            # Ordered list of {priority, action} dicts
            cleaned = []
            if isinstance(val, list):
                for i, item in enumerate(val, 1):
                    if isinstance(item, dict):
                        try:
                            prio = int(item.get("priority", i))
                        except (TypeError, ValueError):
                            prio = i
                        cleaned.append({"priority": prio, "action": str(item.get("action", ""))})
                    elif isinstance(item, str):
                        cleaned.append({"priority": i, "action": item})
            out[key] = cleaned

        elif isinstance(val, typ):
            out[key] = val
        elif typ is list:
            out[key] = [str(val)] if isinstance(val, str) and val else []
        else:
            out[key] = str(val) if val is not None else ""

    return out


def _as_str_or_none(v):
    if v is None:
        return None
    s = str(v).strip()
    if s == "" or s.lower() in ("null", "none", "n/a"):
        return None
    return s

def scan_committed_env_files(tree: list[dict]) -> list[str]:
    """
    Deterministic pre-scan for committed .env files. Separate from
    scan_credential_files() because '.env' matches no secret-file *naming*
    pattern there -- it was previously only caught if the LLM happened to
    read its raw content, which fails once a repo is big enough that the
    context budget doesn't reach it. This makes detection non-negotiable.
    """
    ENV_FILENAME_RE = re.compile(r'^\.env(\..+)?$')
    SAFE_SUFFIXES = (".example", ".sample", ".template", ".dist")
    found = []
    for item in tree:
        name = item["path"].split("/")[-1]
        if ENV_FILENAME_RE.match(name) and not name.endswith(SAFE_SUFFIXES):
            found.append(item["path"])
    return found

# ---------------------------------------------------------------------------
# Authentication / authorization evidence collection
#
# These are deliberately cross-language. Their presence does NOT prove every
# route is protected; it ensures central protection/routing evidence reaches
# the model before it makes that judgment.
# ---------------------------------------------------------------------------

AUTH_EVIDENCE_MAX_FILES = 20
AUTH_EVIDENCE_MAX_CHARS = 8_000

# Files commonly used to centrally configure authentication, authorization,
# middleware, route protection, or framework-level request filters.
AUTH_CONFIG_FILENAMES = {
    # Symfony / PHP
    "security.yml", "security.yaml",
    "services.yml", "services.yaml",
    "routing.yml", "routing.yaml",

    # Laravel / PHP
    "kernel.php",
    "auth.php",
    "sanctum.php",
    "passport.php",

    # Django / Python
    "settings.py",
    "urls.py",
    "asgi.py",
    "wsgi.py",

    # Flask / FastAPI / Python generic entrypoints
    "main.py",
    "app.py",
    "application.py",

    # Rails / Ruby
    "application_controller.rb",
    "application.rb",
    "routes.rb",

    # Spring / Java / Kotlin
    "securityconfig.java",
    "websecurityconfig.java",
    "securityconfiguration.java",
    "webconfig.java",
    "application.java",
    "application.yml",
    "application.yaml",
    "application.properties",

    # Node / Express / Nest
    "app.js", "app.ts",
    "server.js", "server.ts",
    "main.js", "main.ts",
    "index.js", "index.ts",

    # Go / .NET
    "main.go",
    "program.cs",
    "startup.cs",
}

# Directory segments that often contain route definitions, request middleware,
# authentication handlers, authorization policies, filters, guards, etc.
AUTH_EVIDENCE_DIR_SEGMENTS = {
    "config", "configs", "security", "auth", "authentication",
    "authorization", "middleware", "middlewares", "filters", "filter",
    "guards", "policies", "permissions", "routes", "routing",
    "controllers", "controller", "api", "handlers", "views",
}

# File-name fragments used as a second-level signal. This intentionally works
# across ecosystems instead of assuming PHP/Symfony conventions.
AUTH_EVIDENCE_NAME_RE = re.compile(
    r"(auth|security|jwt|oauth|oidc|sso|session|middleware|guard|"
    r"permission|policy|acl|rbac|filter|interceptor|route|router|"
    r"controller|handler)",
    re.IGNORECASE,
)


def _auth_evidence_rank(path: str) -> tuple[int, int, str]:
    """
    Lower rank is more important. Config and central middleware files are
    fetched before broad controller samples, so auth conclusions are based on
    the place where protection is usually declared.
    """
    name = path.rsplit("/", 1)[-1]
    lower_name = name.lower()
    parts = [p.lower() for p in path.split("/")[:-1]]

    # Explicit central configuration / well-known app entrypoint.
    if lower_name in AUTH_CONFIG_FILENAMES:
        return (0, len(path), path)

    # Security/auth/middleware-specific source filenames.
    if AUTH_EVIDENCE_NAME_RE.search(lower_name):
        return (1, len(path), path)

    # Routing/controller/handler directories are useful for checking whether
    # central protection applies to actual endpoints.
    if any(part in AUTH_EVIDENCE_DIR_SEGMENTS for part in parts):
        return (2, len(path), path)

    return (99, len(path), path)


def is_auth_evidence_candidate(path: str) -> bool:
    """
    True for non-vendored source/config files likely to show how requests are
    routed and protected. This is evidence selection, not a claim that auth
    exists or that all routes are secure.
    """
    if is_vendored_path(path):
        return False

    name = path.rsplit("/", 1)[-1]
    lower_name = name.lower()
    ext = "." + lower_name.rsplit(".", 1)[-1] if "." in lower_name else ""
    parts = [p.lower() for p in path.split("/")[:-1]]

    if lower_name in AUTH_CONFIG_FILENAMES:
        return True

    # Only inspect auth/routing-ish files when they are meaningful source or
    # configuration formats. Avoid fetching arbitrary assets with "auth" in
    # their name.
    supported_exts = SOURCE_CODE_EXTENSIONS | {
        ".yml", ".yaml", ".json", ".toml", ".properties", ".xml",
    }
    if ext not in supported_exts:
        return False

    return (
        bool(AUTH_EVIDENCE_NAME_RE.search(lower_name))
        or any(part in AUTH_EVIDENCE_DIR_SEGMENTS for part in parts)
    )


def scan_auth_config_files(tree: list[dict]) -> list[str]:
    """Return central/well-known auth configuration files found in the tree."""
    return sorted(
        item["path"]
        for item in tree
        if item["path"].rsplit("/", 1)[-1].lower() in AUTH_CONFIG_FILENAMES
    )


def scan_auth_evidence_files(tree: list[dict]) -> list[str]:
    """
    Return a bounded, deterministic set of files relevant to authentication
    and endpoint protection. Central configs rank above route/controller files.
    """
    candidates = [
        item["path"]
        for item in tree
        if is_auth_evidence_candidate(item["path"])
    ]
    return sorted(candidates, key=_auth_evidence_rank)[:AUTH_EVIDENCE_MAX_FILES]

def scan_credential_files(tree: list[dict]) -> list[str]:
    """
    Scan the repo file tree for committed credential/secret files BEFORE
    sending anything to Gemma. Returns a list of suspicious paths.

    Patterns match: service-account JSON keys, Firebase credentials,
    PEM/P12/PFX certs/keys, AWS credential files, GCP ADC files,
    OAuth token stores, and generic *secret*/*credential* JSON blobs.
    """
    CREDENTIAL_PATTERNS = [
        # Google / Firebase service account JSON
        re.compile(r'(service[-_]?account|serviceaccount).*\.json$', re.IGNORECASE),
        re.compile(r'(firebase|gcp|google).*credential.*\.json$', re.IGNORECASE),
        re.compile(r'application_default_credentials\.json$', re.IGNORECASE),
        # AWS
        re.compile(r'(aws[-_]credentials|credentials\.csv)$', re.IGNORECASE),
        # Generic private keys / certs
        re.compile(r'\.(pem|p12|pfx|key|jks|keystore)$', re.IGNORECASE),
        # OAuth / token stores
        re.compile(r'(token|oauth).*\.json$', re.IGNORECASE),
        # Generic secret/credential blobs
        re.compile(r'(secret|credential|private[-_]?key).*\.(json|yml|yaml)$', re.IGNORECASE),
    ]
    found = []
    for item in tree:
        path = item["path"]
        filename = path.split("/")[-1]
        for pattern in CREDENTIAL_PATTERNS:
            if pattern.search(filename) or pattern.search(path):
                found.append(path)
                break
    return found

HARDCODED_SECRET_PATTERNS = [
    (re.compile(r'AIza[0-9A-Za-z_\-]{35}'), "Google/Gemini API key"),
    (re.compile(r'sk-ant-[A-Za-z0-9\-_]{20,}'), "Anthropic API key"),
    (re.compile(r'sk-[A-Za-z0-9]{20,}'), "OpenAI-style API key"),
    (re.compile(r'AKIA[0-9A-Z]{16}'), "AWS access key ID"),
    (re.compile(r'ghp_[A-Za-z0-9]{36}'), "GitHub personal access token"),
    (re.compile(r'xox[baprs]-[A-Za-z0-9\-]{10,}'), "Slack token"),
    # The exact miss from the fastapi-agent-api test: key interpolated into a
    # URL/query string instead of a header -- leaks via access logs/proxies.
    (re.compile(r'[?&](?:api[_-]?key|apikey|key|token|secret|access_token)=[A-Za-z0-9_\-]{10,}', re.IGNORECASE), "secret passed via URL/query string"),
]

def scan_hardcoded_secrets_in_context(repo_context: str) -> list[dict]:
    """Regex-scan already-fetched file content for literal secret values --
    filename-based (scan_credential_files) and env-file-based
    (scan_committed_env_files) scans both miss a key pasted directly into
    application code. Returns file:line so the model gets an exact citation
    instead of inventing or omitting one."""
    findings = []
    parts = re.split(r'\n\n=== (.+?) ===\n', repo_context)
    for path, content in zip(parts[1::2], parts[2::2]):
        for pattern, label in HARDCODED_SECRET_PATTERNS:
            m = pattern.search(content)
            if m:
                line_no = content.count("\n", 0, m.start()) + 1
                findings.append({"path": path, "line": line_no, "kind": label})
                break  # one hit per file is enough signal
    return findings

def extract_framework_version(repo_context: str) -> str | None:
    """
    Scan fetched file contents for a deterministic framework version string.
    Returns e.g. "Spring Boot 3.2.4", "Express 4.18.2", "Django 4.2" or None.
    Priority: pom.xml parent version > build.gradle > package.json > None.
    """
    import re as _re

    # Spring Boot: <parent> block in pom.xml
    parent_m = _re.search(
        r'<parent>.*?<artifactId>\s*spring-boot-starter-parent\s*</artifactId>'
        r'.*?<version>\s*([\d.]+(?:[\.-][A-Z0-9]+)?)\s*</version>',
        repo_context, _re.DOTALL | _re.IGNORECASE
    )
    if parent_m:
        return f"Spring Boot {parent_m.group(1)}"

    # Gradle Spring Boot plugin: id("org.springframework.boot") version "x.y.z"
    gradle_m = _re.search(
        r'org[.]springframework[.]boot.*?version\s+"([\d.]+)"',
        repo_context, _re.IGNORECASE | _re.DOTALL
    )
    if gradle_m:
        return f"Spring Boot {gradle_m.group(1)}"

    # package.json — look for common framework deps
    for fw, pattern in [
        ("NestJS", r'"@nestjs/core"\s*:\s*"[\^~]?([\d.]+)'),
        ("Next.js", r'"next"\s*:\s*"[\^~]?([\d.]+)'),
        ("Express", r'"express"\s*:\s*"[\^~]?([\d.]+)'),
        ("React", r'"react"\s*:\s*"[\^~]?([\d.]+)'),
        ("Vue", r'"vue"\s*:\s*"[\^~]?([\d.]+)'),
    ]:
        m = _re.search(pattern, repo_context, _re.IGNORECASE)
        if m:
            return f"{fw} {m.group(1)}"

    # Django / Flask / FastAPI from requirements.txt or pyproject.toml
    for fw, pattern in [
        ("Django",   r'[Dd]jango[=~><!]+([\d.]+)'),
        ("Flask",    r'[Ff]lask[=~><!]+([\d.]+)'),
        ("FastAPI",  r'[Ff]ast[Aa][Pp][Ii][=~><!]+([\d.]+)'),
    ]:
        m = _re.search(pattern, repo_context)
        if m:
            return f"{fw} {m.group(1)}"

    return None


def _find_balanced_json(text: str) -> str | None:
    """
    Return the substring from the first '{' to its matching closing '}',
    tracking string literals/escapes so braces inside strings don't count.
    Used to trim trailing prose before handing text to the repair parser.
    """
    start = text.find("{")
    if start == -1:
        return None
    depth = 0
    in_str = False
    esc = False
    for i in range(start, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        else:
            if ch == '"':
                in_str = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return text[start:i + 1]
    # Never balanced (truncated output) -> return from first '{' onward so the
    # repair parser can still attempt to close it.
    return text[start:]


def extract_json_object(text: str) -> dict:
    """
    Robustly extract the Preflight report JSON from Gemma output.

    Gemma frequently emits *slightly broken* JSON: trailing commas, duplicate
    keys, a missing opening brace inside a list, smart quotes, or output that
    gets truncated at the token limit. We:
      1. strip markdown fences,
      2. isolate the outermost {...} block,
      3. parse it with json_repair (tolerant), falling back to strict json,
      4. as a last resort, scan '{' positions right-to-left with strict json.
    """
    # 1. Strip markdown fences
    text = re.sub(r"```json", "", text)
    text = re.sub(r"```", "", text)
    text = text.strip()

    if "{" not in text:
        raise ValueError(
            f"Gemma response contains no JSON object. "
            f"Response start: {text[:400]!r}"
        )

    required = set(REQUIRED_KEYS.keys())

    # 2. Tolerant parse (handles trailing commas, dup keys, missing brace,
    #    surrounding prose, smart quotes, truncated output, etc.).
    #    json_repair already strips leading/trailing prose, so feed it the
    #    whole text first; only fall back to a trimmed candidate if needed.
    for candidate in (text, _find_balanced_json(text) or text):
        try:
            obj = repair_json(candidate, return_objects=True)
        except Exception:
            continue
        if isinstance(obj, dict) and len(required & obj.keys()) >= 3:
            return obj
        # repair_json sometimes wraps content in a list -> unwrap
        if isinstance(obj, list):
            for el in obj:
                if isinstance(el, dict) and len(required & el.keys()) >= 3:
                    return el

    # 3. Strict fallback: scan right-to-left, the real object is always last
    decoder = json.JSONDecoder()
    positions = [i for i, ch in enumerate(text) if ch == "{"]
    last_error = None
    for pos in reversed(positions):
        try:
            obj, _ = decoder.raw_decode(text, pos)
        except json.JSONDecodeError as e:
            last_error = e
            continue
        if isinstance(obj, dict) and len(required & obj.keys()) >= 3:
            return obj

    raise ValueError(
        f"No valid report JSON found in Gemma response. "
        f"Last parse error: {last_error}. "
        f"Response start: {text[:600]!r}"
    )

def compute_missing_configs(tree: list[dict]) -> list[str]:
    """Deterministic presence check against the raw tree -- doesn't depend
    on whether a file's content made it into the context budget."""
    paths = {item["path"] for item in tree}
    names = {item["path"].split("/")[-1] for item in tree}
    has_dir_prefix = lambda p: any(x.startswith(p) for x in paths)

    checks = {
        "Dockerfile":        any(n == "Dockerfile" for n in names),
        ".dockerignore":     ".dockerignore" in names,
        "docker-compose.yml": any(n in ("docker-compose.yml", "docker-compose.yaml") for n in names),
        ".github/workflows": has_dir_prefix(".github/workflows/"),
        "README.md":         any(n.lower() == "readme.md" for n in names),
        "lockfile":          any(n in EXISTENCE_ONLY_FILES for n in names),
        ".env.example":      any(n in (".env.example", ".env.sample") for n in names),
    }
    return [label for label, present in checks.items() if not present]

def context_file_paths(repo_context: str) -> set[str]:
    """Extract file paths from the === path === context separators."""
    return set(re.findall(r"^=== (.+?) ===$", repo_context, flags=re.MULTILINE))

def call_llm(repo_context: str, tree: list[dict], credential_files: list[str] | None = None,
                env_files: list[str] | None = None, service_roles: dict[str, str] | None = None) -> dict:
    if not OPENROUTER_API_KEY:
        raise ValueError("OPENROUTER_API_KEY env var is not set")

    # ── Rubric definitions ────────────────────────────────────────────────────
    # Universal checks apply to every repo regardless of stack
    UNIVERSAL_CHECKS = [
        # (check_id,                            points, category)
        ("has_dockerfile",                          10, "Containerization"),
        ("dockerfile_uses_nonroot_user",             5, "Containerization"),
        ("dockerfile_uses_slim_base_image",          3, "Containerization"),
        ("dockerfile_uses_prod_server",              7, "Containerization"),
        ("has_dockerignore",                         3, "Containerization"),
        ("has_docker_compose",                       3, "Containerization"),
        ("no_env_file_committed_to_repo",            8, "Security"),
        ("no_committed_credential_files",            8, "Security"),
        ("no_hardcoded_secrets",                     9, "Security"),
        ("has_env_example_file",                     4, "Security"),
        ("no_debug_mode_in_prod",                    5, "Security"),
        ("cors_not_wildcard_in_prod",                4, "Security"),
        ("no_devtools_in_prod_deps",                 3, "Security"),
        ("api_routes_require_authentication",        9, "Security"),
        ("has_ci_cd_pipeline",                       9, "CI/CD"),
        ("has_health_check_endpoint",                5, "CI/CD"),
        ("tests_not_skipped_in_build",               3, "CI/CD"),
        ("has_test_files",                           3, "CI/CD"),
        ("no_dev_database_in_prod",                  8, "Configuration"),
        ("db_connection_from_env_var",               4, "Configuration"),
        ("has_prod_config_profile",                  3, "Configuration"),
        ("has_dependency_manifest",                  2, "Configuration"),
        ("has_readme",                               2, "Code Quality"),
        ("has_input_validation",                     4, "Code Quality"),
        ("has_structured_error_handling",            2, "Code Quality"),
        ("no_commented_out_debug_code",              2, "Code Quality"),
        ("no_unpaginated_collection_endpoints",      4, "Code Quality"),
        ("no_hardcoded_urls_or_origins_in_code",     3, "Code Quality"),
        ("has_logging_configuration",                3, "Code Quality"),
    ]

    # Stack-specific extra checks keyed by detected language
    STACK_CHECKS = {
        "python": [
            ("python_uses_prod_server_with_workers",      7, "Containerization"),
            ("python_has_requirements_txt",               3, "Configuration"),
            ("python_no_debug_true_in_app_run",           4, "Security"),
            ("python_secret_key_from_env",                4, "Security"),
            ("python_no_sqlite_in_prod_db_url",           5, "Configuration"),
            ("python_no_hardcoded_cors_origins",          3, "Configuration"),
            ("python_uses_pagination_not_all_records",    4, "Code Quality"),
        ],
        "node": [
            ("node_uses_pm2_not_node_directly",           5, "Containerization"),
            ("node_has_package_lock_or_yarn_lock",        3, "Configuration"),
            ("node_no_nodemon_in_prod_start_script",      4, "Containerization"),
            ("node_secrets_from_env_not_hardcoded",       4, "Security"),
            ("node_has_engines_field_in_package_json",    2, "Configuration"),
            ("node_no_hardcoded_cors_origins",            3, "Configuration"),
            ("node_uses_pagination_not_all_records",      4, "Code Quality"),
        ],
        "java": [
            ("java_no_h2_runtime_scope_in_pom",           7, "Configuration"),
            ("java_uses_prod_spring_profile",              5, "Configuration"),
            ("java_has_spring_boot_actuator",              5, "CI/CD"),
            ("java_has_spring_security",                   6, "Security"),
            ("java_no_maven_test_skip_in_dockerfile",      4, "CI/CD"),
            ("java_jvm_memory_flags_set",                  3, "Containerization"),
            ("java_uses_pageable_not_findall",             4, "Code Quality"),
            ("java_no_cors_wildcard_in_config",            3, "Configuration"),
        ],
        "go": [
            ("go_uses_scratch_or_distroless_base",         5, "Containerization"),
            ("go_has_go_sum_file",                         3, "Configuration"),
            ("go_binary_is_statically_compiled",           3, "Containerization"),
            ("go_no_hardcoded_connection_strings",         3, "Configuration"),
            ("go_uses_pagination_not_full_table_scan",     4, "Code Quality"),
        ],
        "ruby": [
            ("ruby_uses_puma_or_unicorn",                  5, "Containerization"),
            ("ruby_has_gemfile_lock",                      3, "Configuration"),
            ("ruby_secrets_from_rails_credentials",        4, "Security"),
            ("ruby_no_sqlite_in_prod_database_yml",        4, "Configuration"),
            ("ruby_uses_pagination_not_all_records",       4, "Code Quality"),
        ],
        "php": [
            ("php_uses_php_fpm_not_builtin_server",    5, "Containerization"),
            ("php_has_composer_lock",                  3, "Configuration"),
            ("php_no_display_errors_in_prod",          4, "Security"),
            ("php_no_sqlite_in_prod_db",               5, "Configuration"),
            ("php_cors_origins_from_env_not_hardcoded",4, "Configuration"),
            ("php_app_debug_false_in_prod",            4, "Security"),
            ("php_app_key_set_in_env",                 3, "Security"),
        ],
    }

    CATEGORIES = ["Containerization", "Security", "CI/CD", "Configuration", "Code Quality"]

    # Some checks represent a single catastrophic failure, not "one point among
    # many" -- averaging lets a CRITICAL hole get diluted by several unrelated
    # passing checks (e.g. no auth on any route + perfect secret hygiene still
    # averaged out to 17/20 Security). These checks CAP their category outright
    # when failed, regardless of how many other checks in that category pass.
    CATEGORY_SCORE_CAPS = {
        "api_routes_require_authentication": ("Security", 6),
        "no_committed_credential_files": ("Security", 4),
        "no_env_file_committed_to_repo": ("Security", 8),
    }

    def openrouter_post(contents: list, *, temperature: float = 0.2,
                        json_mode: bool = False) -> str:
        _MAX_OUTPUT_TOKENS = 8192
        if not OPENROUTER_API_KEY:
            raise ValueError("OPENROUTER_API_KEY env var is not set")

        url = "https://openrouter.ai/api/v1/chat/completions"
        _ROLE_MAP = {"user": "user", "model": "assistant"}
        messages = [{
            "role": "system",
            "content": "You are an expert DevOps engineer specialising in "
                       "production deployment readiness.",
        }]
        for turn in contents:
            role = _ROLE_MAP.get(turn["role"], turn["role"])
            text = "".join(p.get("text", "") for p in turn.get("parts", []))
            # Mistral's "prefix": True continuation trick isn't a standard
            # OpenAI-compatible field -- not every OpenRouter-routed model
            # supports it. Skip empty synthetic priming turns; the checklist
            # prompt already instructs "start with {ā€¦end with }", and the
            # caller (tasks.py/ai.py) already prepends "{" if it's missing.
            if role == "assistant" and not text.strip():
                continue
            messages.append({"role": role, "content": text})

        headers = {
            "Authorization": f"Bearer {OPENROUTER_API_KEY}",
            "Content-Type": "application/json",
            # Optional but recommended by OpenRouter for attribution/rankings.
            "HTTP-Referer": "https://preflight.dpdns.org",
            "X-Title": "Preflight",
        }
        MAX_TOKENS_CEILING = int(os.environ.get("OPENROUTER_MAX_TOKENS_CEILING", "16384"))
        last_error = None
        # Persists and only grows across the whole rotation -- once we learn
        # (via a truncation) that this content needs more than the base
        # budget, every remaining model should start from that learned floor
        # instead of re-truncating at the original base and burning another
        # free-tier call to relearn what we already know.
        current_max_tokens = _MAX_OUTPUT_TOKENS
        def _try_all_models():
            nonlocal last_error
            nonlocal current_max_tokens
            for model_id in OPENROUTER_MODELS:
                throttle_openrouter()
                payload = {
                    "model": model_id,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": current_max_tokens,
                    "reasoning": {"enabled": False, "exclude": True},
                }
                if json_mode:
                    payload["response_format"] = {"type": "json_object"}
                try:
                    r = requests.post(url, json=payload, headers=headers, timeout=360)
                except requests.RequestException as e:
                    last_error = e
                    continue

                if r.status_code == 401:
                    raise ValueError("Invalid OPENROUTER_API_KEY")
                if r.status_code == 429:
                    last_error = ValueError(f"{model_id} rate-limited (429)")
                    continue
                if r.status_code >= 500:
                    last_error = ValueError(f"{model_id} server error ({r.status_code})")
                    continue
                if not r.ok:
                    try:
                        err_body = r.json()
                        err_msg = err_body.get("error", {}).get("message", r.text[:300])
                    except Exception:
                        err_msg = r.text[:300]
                    last_error = ValueError(f"{model_id} error {r.status_code}: {err_msg}")
                    continue

                data = r.json()
                choices = data.get("choices")
                if not choices:
                    last_error = ValueError(f"{model_id} returned no choices: {data}")
                    continue
                finish_reason = choices[0].get("finish_reason")
                # exactly ONE bounded growth attempt, capped -- not a loop.
                # if this model still can't finish within the cap, it genuinely
                # can't do this repo -- fall through to the next model instead
                # of hammering the same wall.
                if finish_reason == "length" and payload["max_tokens"] < MAX_TOKENS_CEILING:
                    payload["max_tokens"] = min(payload["max_tokens"] * 2, MAX_TOKENS_CEILING)
                    current_max_tokens = payload["max_tokens"]
                    throttle_openrouter()
                    try:
                        r = requests.post(url, json=payload, headers=headers, timeout=360)
                        data = r.json()
                        choices = data.get("choices")
                        finish_reason = choices[0].get("finish_reason") if choices else None
                    except requests.RequestException as e:
                        last_error = e
                        continue

                if finish_reason != "stop":
                    # still truncated after the one growth attempt, or stopped
                    # for some other reason -- move on, don't accept a cut-off blob
                    last_error = ValueError(f"{model_id} could not complete within budget ({finish_reason})")
                    continue
                content = choices[0].get("message", {}).get("content")
                if not content:
                    last_error = ValueError(f"{model_id} returned empty content")
                    continue

                return content

            raise ValueError(f"All OpenRouter models failed. Last error: {last_error}")

        try:
            return _try_all_models()
        except ValueError:
            time.sleep(int(os.environ.get("OPENROUTER_RETRY_DELAY_SECONDS", "5")))
            return _try_all_models()  # let this one raise if it fails again

    # ── Pre-scan findings (Python-side, injected as ground truth) ────────────
    cred_file_note = ""
    if credential_files:
        paths_str = ", ".join(credential_files)
        cred_file_note = (
            f"\n\nSECURITY ALERT — COMMITTED CREDENTIAL FILES DETECTED (Python pre-scan, treat as confirmed fact):\n"
            f"The following files match known credential/secret-file patterns and are committed to the repository:\n"
            f"  {paths_str}\n"
            f"These files likely contain private keys, tokens, or service account credentials. "
            f"Mark no_committed_credential_files as false. "
            f"This MUST appear as a CRITICAL issue and as the lead deploy_risk."
        )

    env_file_note = ""
    if env_files:
        env_paths_str = ", ".join(env_files)
        env_file_note = (
            f"\n\nSECURITY ALERT — COMMITTED .ENV FILE(S) DETECTED (Python pre-scan, treat as confirmed fact):\n"
            f"  {env_paths_str}\n"
            f"Mark no_env_file_committed_to_repo as false. If it contains real, non-placeholder-looking "
            f"secret values, this MUST be the lead deploy_risk, above all other issues."
        )

    secret_hits = scan_hardcoded_secrets_in_context(repo_context)
    secret_in_code_note = ""
    if secret_hits:
        hits_str = "; ".join(f"{h['path']}:{h['line']} ({h['kind']})" for h in secret_hits)
        secret_in_code_note = (
            f"\n\nSECURITY ALERT — HARDCODED SECRET IN SOURCE CODE (Python pre-scan, treat as confirmed fact):\n"
            f"  {hits_str}\n"
            f"Mark no_hardcoded_secrets as false. This is a real, exploitable secret in application code — "
            f"rank it above any .env.example / placeholder-key-name finding, which is not a security issue "
            f"on its own. Cite the file:line above verbatim in issues_context. CRITICAL or HIGH severity."
        )

    fetched_context_paths = context_file_paths(repo_context)

    auth_config_paths = scan_auth_config_files(tree)
    auth_config_scanned = [
        path for path in auth_config_paths
        if path in fetched_context_paths
    ]

    auth_evidence_scanned = [
        path for path in scan_auth_evidence_files(tree)
        if path in fetched_context_paths
    ]

    auth_evidence_note = (
        "\n\nAUTHENTICATION EVIDENCE SELECTED BY THE SCANNER:\n"
        f"- Central auth/config files found in repository: "
        f"{', '.join(auth_config_paths) if auth_config_paths else 'none identified'}\n"
        f"- Central auth/config files actually scanned: "
        f"{', '.join(auth_config_scanned) if auth_config_scanned else 'none'}\n"
        f"- Route/middleware/auth evidence files actually scanned: "
        f"{', '.join(auth_evidence_scanned) if auth_evidence_scanned else 'none'}\n"
    )

    # ── Turn 1: free analysis ─────────────────────────────────────────────────
    analysis_prompt = f"""You are a DevOps engineer performing a production readiness audit.

    Analyse the repository files below. Identify: language, framework, database, deploy platform, Dockerfile issues, hardcoded secrets, missing prod server, CI/CD gaps, config problems, and authentication coverage.{cred_file_note}{env_file_note}{secret_in_code_note}{auth_evidence_note}

    AUTHENTICATION CHECK (mandatory, every repo):

    Do not infer "authentication is not implemented" merely because a controller,
    route, endpoint, or handler has no inline decorator/annotation/middleware.
    
    Authentication and authorization can be enforced at multiple layers:
    - global middleware / request filters / interceptor chains;
    - route groups, route prefixes, router-level dependencies, blueprints;
    - central firewall or access-control configuration;
    - framework defaults plus explicit public-route exceptions;
    - controller annotations, decorators, guards, policies, or per-route middleware.
    
    Before declaring a route unprotected, trace the strongest available evidence in
    this order:
    1. central security/firewall/filter/middleware configuration;
    2. route-group or router-level middleware/dependencies;
    3. controller/class-level protection;
    4. endpoint-level protection;
    5. explicit anonymous/public/permit-all exclusions.
    
    A central default-deny rule with narrowly defined public exceptions is evidence
    that routes are protected even if controllers have no per-route auth annotation.
    Conversely, merely having JWT/OAuth/login code, a User model, or an auth package
    does NOT prove data routes are protected.
    
    Only state "no authentication", "authentication not implemented", or "routes are
    unprotected" when the scanned files prove that a concrete data-changing,
    sensitive, or paid-external-service endpoint is reachable without a guard OR
    when central configuration explicitly permits anonymous access to it.
    
    If authentication evidence exists but full coverage cannot be proven from the
    scanned files, say "authentication coverage requires manual verification" rather
    than reporting a CRITICAL missing-auth issue.

    Be terse: short bullet points only, no restating file contents, no markdown headers, no preamble or conclusion. Target under 500 words total — this is scratch analysis for the next step, not a deliverable.

    REPOSITORY FILES:
    {repo_context}"""

    analysis_text = openrouter_post([
        {"role": "user", "parts": [{"text": analysis_prompt}]}
    ])

    # Extract framework version deterministically from fetched file contents
    # This is passed to Gemma as ground truth so it never invents a version number
    detected_framework_version = extract_framework_version(repo_context)

    detected_lang = detect_language_from_tree(tree)
    stack_by_service = detect_stack_by_service(tree)

    # Build the active rubric: universal + stack-specific
    active_rubric = list(UNIVERSAL_CHECKS) + STACK_CHECKS.get(detected_lang, [])
    total_pts = sum(p for _, p, _ in active_rubric)
    cat_max   = {cat: sum(p for _, p, c in active_rubric if c == cat) for cat in CATEGORIES}

    # ── Turn 2: binary checklist — ALL fields FLAT (no nested objects) ────────
    # CRITICAL: detected_stack sub-fields are flat keys to avoid the right-to-left
    # JSON scanner picking up the inner {} instead of the outer report object.
    checks_lines = "\n".join(
        f'  "{cid}": <true|false>  // {cat}'
        for cid, _, cat in active_rubric
    )

    _fw_hint = (
        f" Framework version (extracted from source files — use this exactly): "
        f"{detected_framework_version}."
        if detected_framework_version else ""
    )
    _cred_hint = (
        f" CRITICAL OVERRIDE: no_committed_credential_files MUST be false — "
        f"Python pre-scan confirmed these credential files in the repo: {', '.join(credential_files)}."
        if credential_files else ""
    )
    _env_hint = (
        f" CRITICAL OVERRIDE: no_env_file_committed_to_repo MUST be false — "
        f"Python pre-scan confirmed a committed env file: {', '.join(env_files)}."
        if env_files else ""
    )
    stack_hint = f"Detected stack from your analysis: {detected_lang}.{_fw_hint}{_cred_hint}{_env_hint}{secret_in_code_note}"

    checklist_prompt = f"""{stack_hint} Answer each check as true or false.
- true  = repo clearly satisfies this check
- false = fails or cannot be confirmed (default to false if unsure)

Output ONE flat JSON object. No nested objects. No markdown. Start with {{ end with }}.
ALL values must be true or false (booleans) or a plain string — never another object or array.
COMPLETENESS IS MANDATORY: your JSON object MUST contain every single key shown in the
schema below — no exceptions, no omissions. A response missing even one key is discarded
in full, wasting the entire analysis. If a field is hard to fill precisely, give your best
reasonable value instead of leaving the key out — an imperfect answer always beats a missing key.
CRITICAL INSTRUCTION: Report ALL real issues found in the repo (up to 5). Do NOT cap at 3.
For issues and fixes beyond what actually exists, write the string "null" as the value.
SEVERITY CALIBRATION: Missing or placeholder tests = MEDIUM (not HIGH). HIGH is reserved for issues that cause an immediate runtime failure or active security breach. CRITICAL is reserved for data loss, exposed credentials, total inability to start, or an API with no authentication on any route.
PLACEHOLDER FILES ARE NOT ISSUES: a .env.example/.env.sample containing only placeholder values (your_key_here, xxx, empty string) is standard practice — do not report it as a security issue unless it contains what looks like a real secret value.
AUTHENTICATION EVIDENCE RULE:

Set api_routes_require_authentication to true when scanned evidence shows that
sensitive/API routes are protected by ANY valid mechanism, including a central
default-deny firewall/security policy, global middleware/filter, router-level
dependency/middleware, route group, controller/class guard, or endpoint guard.

Do NOT require every route to have its own visible decorator if central
configuration protects it. For example, Symfony access_control/firewall rules,
Spring SecurityFilterChain rules, Django middleware + DRF defaults, Rails
before_action, Laravel middleware groups, Express router middleware, FastAPI
router dependencies, Go middleware chains, and ASP.NET authorization policies
can protect routes centrally.

Set api_routes_require_authentication to false only when:
(A) a concrete sensitive/data-write route is provably public from scanned files,
(B) central config explicitly allows anonymous access to relevant API routes, or
(C) no authentication enforcement exists anywhere in the scanned application.

If coverage is uncertain because route registration or central security
configuration was not available, keep the score conservative if required, but
DO NOT claim "auth not implemented", "no authentication", or a CRITICAL auth
failure in deploy_risk/issues. Report it as:
"Authentication/authorization coverage could not be fully verified from the
scanned files."

// ── Rubric checks ──
{{
{checks_lines}

// ── Stack detection (plain string values, write null as the string "null") ──
  "stack_language": "<primary language, e.g. python>",
  "stack_framework": "<framework + version or null>",
  "stack_database": "<db engine or null>",
  "stack_deploy_target": "<deploy platform or null>",

// ── Dockerfile recommendation — fill this now, before the report fields below. This
// key is REQUIRED even when has_dockerfile is true (recommend improvements to the
// existing one instead) and REQUIRED when no Dockerfile exists (that's the more
// common and more important case — never skip it for that reason). ──
    "dockerfile_recommendation": "<full Dockerfile using \\n for newlines. RULES: (1) If the repo contains a .env file, the FIRST comment line must be: # IMPORTANT: create a .dockerignore that excludes .env before building this image. (2) Never use COPY . . without a preceding .dockerignore warning comment when a .env exists. (3) For Node.js: use CMD [\"node\", \"--max-old-space-size=512\", \"app.js\"] not bare CMD [\"node\", \"app.js\"] — or recommend PM2 if the repo has no process manager. (4) For multi-service repos (e.g. Node + Flask), note that a docker-compose.yml is required. (5) Always use a non-root USER. (6) Prefer multi-stage builds for compiled languages. (7) For Python ASGI apps (FastAPI/Starlette): the final CMD must be gunicorn with the uvicorn worker class — e.g. CMD [\"gunicorn\", \"main:app\", \"-k\", \"uvicorn.workers.UvicornWorker\", \"--workers\", \"4\", \"--bind\", \"0.0.0.0:8000\"]. Never ship bare `uvicorn ...` with no --workers as the final CMD. For Flask/WSGI apps: gunicorn directly, no worker class needed. This must be in the CMD now — do not leave it as a fix to be applied later.>",

// CONSISTENCY CHECK (run this before writing fix_1..fix_5): re-read the dockerfile_recommendation
// you just wrote. For each candidate fix touching the Dockerfile (production server, non-root user,
// base image, .dockerignore, etc.) ask "is this already true in the Dockerfile above?" — if yes,
// drop it and pick a different real issue instead. A fix that contradicts the Dockerfile you already
// output is a report failure, not a valid finding.

// ── Report fields (strings / arrays of plain strings) ──
  "deploy_risk": "<one sentence, ≤35 words: the single most dangerous risk if deployed now. If a .env file with real secrets OR a credential file (service account JSON, PEM key, etc.) is committed to the repo, that is ALWAYS the lead risk. Otherwise lead with whatever causes an immediate runtime failure>",
  "missing_configs": ["<absent file>"],
  "summary": "<one sentence: what the repo does and its readiness>",
  "issues_titles":   ["<title 1>", "<title 2>", "<title 3>", "<title 4 or null>", "<title 5 or null>"],
  "issues_severity": ["<CRITICAL|HIGH|MEDIUM>", "<CRITICAL|HIGH|MEDIUM>", "<CRITICAL|HIGH|MEDIUM>", "<CRITICAL|HIGH|MEDIUM|null>", "<CRITICAL|HIGH|MEDIUM|null>"],
  "issues_context":  ["<why 1, ≤35 words>", "<why 2, ≤35 words>", "<why 3, ≤35 words>", "<why 4, ≤35 words or null>", "<why 5, ≤35 words or null>"],
  "fix_1": "<most impactful fix>",
  "fix_2": "<second fix>",
  "fix_3": "<third fix>",
  "fix_4": "<fourth fix or null>",
  "fix_5": "<fifth fix or null>"
}}

// ── Before you output, verify every one of these keys is present: stack_language,
// stack_framework, stack_database, stack_deploy_target, dockerfile_recommendation,
// deploy_risk, missing_configs, summary, issues_titles, issues_severity, issues_context,
// fix_1, fix_2, fix_3, fix_4, fix_5, plus every rubric check above. A single missing
// key fails the whole analysis — check before you finish, not after."""

    raw = openrouter_post([
        {"role": "user", "parts": [{"text": analysis_prompt}]},
        {"role": "model", "parts": [{"text": analysis_text}]},
        {"role": "user", "parts": [{"text": checklist_prompt}]},
    ], temperature=0.0, json_mode=True)

    if not raw or not raw.strip():
        raise ValueError("Gemma returned empty response on checklist turn.")
    raw = raw.strip()
    if not raw.startswith("{"):
        raw = "{" + raw

    g = extract_json_object(raw)

    # ── Deterministic score computation ───────────────────────────────────────
    earned     = 0
    cat_earned = {cat: 0 for cat in CATEGORIES}

    for check_id, pts, cat in active_rubric:
        val    = g.get(check_id)
        passed = bool(val) and str(val).lower() not in ("false", "0", "no", "null")
        if passed:
            earned          += pts
            cat_earned[cat] += pts

    breakdown = {
        cat: round((cat_earned[cat] / cat_max[cat]) * 20) if cat_max[cat] else 0
        for cat in CATEGORIES
    }

    # Apply hard caps for catastrophic-failure checks -- a normalized average
    # can't express "this one thing is bad enough to define the category."
    for check_id, (cat, cap) in CATEGORY_SCORE_CAPS.items():
        val = g.get(check_id)
        passed = bool(val) and str(val).lower() not in ("false", "0", "no", "null")
        if not passed and cat in breakdown:
            breakdown[cat] = min(breakdown[cat], cap)

    score = sum(breakdown.values())  # always equal to sum of breakdown — no rounding drift

    # ── Re-assemble nested structures from flat keys ──────────────────────────
    def flat_str(key: str) -> str | None:
        v = g.get(key)
        return None if (v is None or str(v).lower() in ("null", "none", "")) else str(v)

    detected_stack = {
        "language": flat_str("stack_language") or detected_lang or None,
        "framework": flat_str("stack_framework"),
        "database": flat_str("stack_database"),
        "deploy_target": flat_str("stack_deploy_target"),
        "components": stack_by_service,  # e.g. {"web": "node", "plugin": "java"}
    }

    # Re-assemble issues from parallel arrays
    titles    = g.get("issues_titles",   []) or []
    severities= g.get("issues_severity", []) or []
    contexts  = g.get("issues_context",  []) or []
    n = max(len(titles), len(severities), len(contexts))
    issues = []
    _VALID_SEVERITIES = {"CRITICAL", "HIGH", "MEDIUM", "LOW"}
    for i in range(n):
        t = titles[i]   if i < len(titles)    else "Unknown issue"
        s = severities[i] if i < len(severities) else "MEDIUM"
        c = contexts[i] if i < len(contexts)  else ""
        # Skip null-placeholder slots (used when fewer than 5 real issues exist)
        if str(t).strip().lower() in ("null", "none", ""):
            continue
        sev = str(s).strip().upper()
        if sev not in _VALID_SEVERITIES:
            sev = "MEDIUM"
        issues.append({"title": str(t), "severity": sev, "context": str(c)})

    # Re-assemble top_fixes from flat fix_N keys
    top_fixes = []
    for i in range(1, 6):
        action = flat_str(f"fix_{i}")
        if action:
            top_fixes.append({"priority": i, "action": action})

    raw_report = {
        "deployability_score":       score,
        "score_breakdown":           breakdown,
        "deploy_risk":               flat_str("deploy_risk") or "",
        "detected_stack":            detected_stack,
        "missing_configs":           g.get("missing_configs", []) or [],
        "issues":                    issues,
        "dockerfile_recommendation": flat_str("dockerfile_recommendation") or "",
        "top_fixes":                 top_fixes,
        "summary":                   flat_str("summary") or "",
    }

    # Determine architecture and scanned service
    architecture = detect_architecture(tree)
    scanned_service = identify_scanned_service(tree, service_roles)

    # Add architecture to detected_stack
    if "detected_stack" not in raw_report:
        raw_report["detected_stack"] = {}
    raw_report["detected_stack"]["architecture"] = architecture
    if architecture == "Microservices" and scanned_service is not None:
        raw_report["detected_stack"]["scanned_service"] = scanned_service

    # Enhance summary with microservice awareness
    if architecture == "Microservices" and scanned_service is not None:
        service_display = scanned_service or "root"
        if raw_report.get("summary"):
            raw_report["summary"] += f"\n\nSince multi-service scans are not supported yet, this report is for: {service_display}"
        else:
            raw_report["summary"] = f"Since multi-service scans are not supported yet, this report is for: {service_display}"

    # Enhance dockerfile recommendation with service attribution
    if raw_report.get("dockerfile_recommendation") and architecture == "Microservices" and scanned_service is not None:
        service_display = scanned_service or "root"
        raw_report["dockerfile_recommendation"] += f"\n\n# Note: This Dockerfile is for '{service_display}'. Full microservice repo support is coming soon."

    return validate_report(raw_report)