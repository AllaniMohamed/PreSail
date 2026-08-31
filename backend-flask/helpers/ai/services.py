import json
from .config import MAX_FILE_SIZE
from .github import fetch_file_content
from .trees import detect_language_from_tree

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

def _assign_service_dir(path: str, service_dirs: list[str]) -> str:
    """Map a file to its owning service dir -- the deepest matching prefix,
    so a nested service's files don't get attributed to the root service."""
    best = ""
    for d in service_dirs:
        if d and (path == d or path.startswith(d + "/")) and len(d) > len(best):
            best = d
    return best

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

def scope_tree_to_service(tree: list[dict], service_dirs: list[str], chosen_dir: str) -> list[dict]:
    """Filter `tree` down to the files that matter for analyzing a single
    chosen service in a multi-service repo: the service's own files, plus
    any repo-root file that isn't owned by ANY detected service dir.

    That second bucket is deliberate, not an accident of `_assign_service_dir`
    defaulting to "" -- root-level docker-compose.yml, shared CI workflows,
    top-level READMEs, etc. describe how the chosen service is actually
    wired into and deployed alongside its siblings, which matters for a
    deployability verdict even though those files aren't "inside" the
    service directory itself. Files that belong to a *different* service
    dir are excluded either way.

    chosen_dir="" (repo root is itself the service) degenerates to just
    that root-owned bucket, same as the no-scoping case.
    """
    return [
        item for item in tree
        if _assign_service_dir(item["path"], service_dirs) in (chosen_dir, "")
    ]

def list_scannable_services(tree: list[dict], service_roles: dict[str, str]) -> list[dict]:
    """Build the picker list for a detected microservices repo: every
    non-frontend service dir with its role and dominant language, for the
    frontend's "which service do you want to scan" menu. Frontend-classified
    dirs are excluded here for the same reason they're excluded from
    identify_scanned_service and from source sampling -- Preflight scores
    backend deployability, not frontend code."""
    stacks = detect_stack_by_service(tree)
    return [
        {
            "path": d,
            "role": service_roles.get(d, "unknown"),
            "language": stacks.get(d or "root", "unknown"),
        }
        for d in detect_service_dirs(tree)
        if service_roles.get(d) != "frontend"
    ]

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