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

SOURCE_CODE_EXTENSIONS = {
    ".py", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
    ".java", ".kt", ".go", ".rb", ".php",
}

EXISTENCE_ONLY_FILES = {
    "package-lock.json", "yarn.lock", "pnpm-lock.yaml",
    "Gemfile.lock", "composer.lock", "poetry.lock",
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