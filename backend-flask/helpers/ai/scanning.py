import re
from .trees import SOURCE_CODE_EXTENSIONS, is_vendored_path

ENV_FILENAME_RE = re.compile(r'^\.env(\..+)?$')
SAFE_SUFFIXES = (".example", ".sample", ".template", ".dist")

def scan_committed_env_files(tree: list[dict]) -> list[str]:
    """
    Deterministic pre-scan for committed .env files. Separate from
    scan_credential_files() because '.env' matches no secret-file *naming*
    pattern there -- it was previously only caught if the LLM happened to
    read its raw content, which fails once a repo is big enough that the
    context budget doesn't reach it. This makes detection non-negotiable.
    """
    found = []
    for item in tree:
        name = item["path"].split("/")[-1]
        if ENV_FILENAME_RE.match(name) and not name.endswith(SAFE_SUFFIXES):
            found.append(item["path"])
    return found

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

def scan_credential_files(tree: list[dict]) -> list[str]:
    """
    Scan the repo file tree for committed credential/secret files BEFORE
    sending anything to Gemma. Returns a list of suspicious paths.

    Patterns match: service-account JSON keys, Firebase credentials,
    PEM/P12/PFX certs/keys, AWS credential files, GCP ADC files,
    OAuth token stores, and generic *secret*/*credential* JSON blobs.
    """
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