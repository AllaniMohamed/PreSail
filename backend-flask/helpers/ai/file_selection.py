import itertools
import re
from .config import MAX_FILE_SIZE, SOURCE_SAMPLE_MAX_CHARS, MAX_TOTAL_CONTEXT
from .github import fetch_file_content
from .services import (detect_service_dirs, classify_all_service_roles,
                       _assign_service_dir, SERVICE_MANIFESTS)
from .scanning import (scan_committed_env_files, scan_auth_evidence_files,
                       AUTH_EVIDENCE_MAX_CHARS)
from .trees import SOURCE_CODE_EXTENSIONS, IGNORED_DIR_SEGMENTS, EXISTENCE_ONLY_FILES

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

def is_priority(path: str) -> bool:
    name = path.split("/")[-1]
    for p in PRIORITY_FILES:
        if path == p or name == p or path.startswith(p):
            return True
    return False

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

def build_context(
    owner: str,
    repo: str,
    tree: list[dict],
    token: str | None = None,
    service_roles: dict[str, str] | None = None,
    manifest_cache: dict[str, str] | None = None,
) -> tuple[str, list[str], list[str]]:
    """Fetch selected files and assemble the LLM context string.

    service_roles / manifest_cache: the pair returned by
    classify_all_service_roles(). Pass both to skip recomputing the
    classification (and re-fetching every ambiguous package.json);
    pass neither to have it computed here, exactly as before.
    """
    repo_context = ""
    fetched_paths, failed_paths = [], []

    if service_roles is None or manifest_cache is None:
        roles, cache = classify_all_service_roles(owner, repo, tree, token=token)
        service_roles = service_roles if service_roles is not None else roles
        manifest_cache = manifest_cache if manifest_cache is not None else cache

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
        if content is not None:
            content = content[:max_size]  # cache was fetched at MAX_FILE_SIZE
        else:
            content = fetch_file_content(owner, repo, path, max_size=max_size, token=token)
        if content is None:
            failed_paths.append(item["path"])
            continue
        repo_context += f"\n\n=== {item['path']} ===\n{content}"
        fetched_paths.append(item["path"])
    return repo_context, fetched_paths, failed_paths

def context_file_paths(repo_context: str) -> set[str]:
    """Extract file paths from the === path === context separators."""
    return set(re.findall(r"^=== (.+?) ===$", repo_context, flags=re.MULTILINE))