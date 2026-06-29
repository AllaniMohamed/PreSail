import os
import base64
import json
import re
import requests
from flask import Flask, request, jsonify, render_template
from urllib.parse import urlparse
from dotenv import load_dotenv
from json_repair import repair_json

load_dotenv()
app = Flask(__name__)

# --- Config ---
GITHUB_TOKEN = os.environ.get("GITHUB_TOKEN", "")
GEMMA_API_KEY = os.environ.get("GEMMA_API_KEY", "")
GEMMA_MODEL = os.environ.get("GEMMA_MODEL", "gemma-3-27b-it")

PRIORITY_FILES = [
    "Dockerfile", "docker-compose.yml", "docker-compose.yaml", ".dockerignore",
    ".github/workflows", ".gitlab-ci.yml", "Jenkinsfile", ".circleci/config.yml",
    "package.json", "package-lock.json", ".nvmrc", ".node-version",
    "requirements.txt", "Pipfile", "pyproject.toml", "setup.py", "setup.cfg",
    ".env.example", ".env.sample", "config.py", "config.js", "config.yml",
    "Procfile", "railway.json", "render.yaml", "fly.toml", "vercel.json",
    "netlify.toml", "app.yaml", "serverless.yml", "pom.xml", "build.gradle",
    "build.gradle.kts", "settings.gradle", "application.properties",
    "application.yml", "src/main/resources/application.properties",
    "src/main/resources/application.yml", "README.md", "README.rst",
]

MAX_FILE_SIZE = 30_000
MAX_TOTAL_CONTEXT = 80_000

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
def parse_github_url(url: str) -> tuple[str, str]:
    url = url.strip().rstrip("/")
    if url.endswith(".git"):
        url = url[:-4]
    parts = urlparse(url).path.strip("/").split("/")
    if len(parts) < 2:
        raise ValueError("Cannot parse owner/repo from URL")
    return parts[0], parts[1]


def gh_headers() -> dict:
    h = {"Accept": "application/vnd.github+json"}
    if GITHUB_TOKEN:
        h["Authorization"] = f"Bearer {GITHUB_TOKEN}"
    return h


def fetch_tree(owner: str, repo: str) -> list[dict]:
    url = f"https://api.github.com/repos/{owner}/{repo}/git/trees/HEAD?recursive=1"
    r = requests.get(url, headers=gh_headers(), timeout=15)
    r.raise_for_status()
    return [item for item in r.json().get("tree", []) if item["type"] == "blob"]


def is_priority(path: str) -> bool:
    name = path.split("/")[-1]
    for p in PRIORITY_FILES:
        if path == p or name == p or path.startswith(p):
            return True
    return False


def fetch_file_content(owner: str, repo: str, path: str) -> str | None:
    url = f"https://api.github.com/repos/{owner}/{repo}/contents/{path}"
    r = requests.get(url, headers=gh_headers(), timeout=10)
    if r.status_code != 200:
        return None
    data = r.json()
    if data.get("encoding") == "base64":
        try:
            content = base64.b64decode(data["content"]).decode("utf-8", errors="replace")
            return content[:MAX_FILE_SIZE]
        except Exception:
            return None
    return None


def select_files(tree: list[dict]) -> list[dict]:
    priority, rest = [], []
    for item in tree:
        (priority if is_priority(item["path"]) else rest).append(item)
    return priority + rest


def build_context(owner: str, repo: str, tree: list[dict]) -> tuple[str, list[str]]:
    repo_context = ""
    fetched_paths = []
    for item in select_files(tree):
        if len(repo_context) >= MAX_TOTAL_CONTEXT:
            break
        content = fetch_file_content(owner, repo, item["path"])
        if content is None:
            continue
        repo_context += f"\n\n=== {item['path']} ===\n{content}"
        fetched_paths.append(item["path"])
    return repo_context, fetched_paths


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
            out[key] = {
                "language": _as_str_or_none(src.get("language")),
                "framework": _as_str_or_none(src.get("framework")),
                "database": _as_str_or_none(src.get("database")),
                "deploy_target": _as_str_or_none(src.get("deploy_target")),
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
        ("Express",  r'"express"\s*:\s*"[\^~]?([\d.]+)'),
        ("Next.js",  r'"next"\s*:\s*"[\^~]?([\d.]+)'),
        ("NestJS",   r'"@nestjs/core"\s*:\s*"[\^~]?([\d.]+)'),
        ("React",    r'"react"\s*:\s*"[\^~]?([\d.]+)'),
        ("Vue",      r'"vue"\s*:\s*"[\^~]?([\d.]+)'),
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


def call_gemma(repo_context: str, credential_files: list[str] | None = None) -> dict:
    if not GEMMA_API_KEY:
        raise ValueError("GEMMA_API_KEY env var is not set")

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMMA_MODEL}:generateContent?key={GEMMA_API_KEY}"
    )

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
            ("python_uses_gunicorn_or_uvicorn",          7, "Containerization"),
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

    def gemma_post(contents: list, *, temperature: float = 0.2,
                   max_tokens: int = 2048) -> str:
        payload = {
            "systemInstruction": {
                "parts": [{"text": "You are an expert DevOps engineer "
                                   "specialising in production deployment readiness."}]
            },
            "contents": contents,
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
                "seed": 42,
            },
        }
        r = requests.post(url, json=payload, timeout=120)
        if r.status_code == 401:
            raise ValueError("Invalid GEMMA_API_KEY -- check your Google AI Studio key")
        if r.status_code == 429:
            raise ValueError("Gemma API quota exceeded -- wait or upgrade your plan")
        if not r.ok:
            try:
                err_body = r.json()
                err_msg  = err_body.get("error", {}).get("message", r.text[:300])
            except Exception:
                err_msg  = r.text[:300]
            raise ValueError(
                f"Gemma API error {r.status_code}: {err_msg}. "
                f"Check that model '{GEMMA_MODEL}' is available in your region/plan."
            )
        data = r.json()
        if "promptFeedback" in data and data["promptFeedback"].get("blockReason"):
            raise ValueError(f"Prompt blocked: {data['promptFeedback']}")
        candidates = data.get("candidates")
        if not candidates:
            raise ValueError(f"No candidates returned: {data}")
        finish_reason = candidates[0].get("finishReason")
        if finish_reason not in ("STOP", "MAX_TOKENS"):
            raise ValueError(f"Generation stopped early ({finish_reason}): {data}")
        try:
            parts = candidates[0]["content"]["parts"]
            return "".join(p.get("text", "") for p in parts)
        except (KeyError, IndexError) as e:
            raise ValueError(f"Malformed response: {e} -- {data}") from e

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

    # ── Turn 1: free analysis ─────────────────────────────────────────────────
    analysis_prompt = f"""You are a DevOps engineer performing a production readiness audit.

Analyse the repository files below. Identify: language, framework, database, deploy platform, Dockerfile issues, hardcoded secrets, missing prod server, CI/CD gaps, and config problems.{cred_file_note}

REPOSITORY FILES:
{repo_context}"""

    analysis_text = gemma_post([
        {"role": "user", "parts": [{"text": analysis_prompt}]}
    ])

    # ── Detect stack from analysis (simple keyword extraction) ────────────────
    # We do this in Python by scanning the analysis text, avoiding an extra API call
    analysis_lower = analysis_text.lower()

    # Extract framework version deterministically from fetched file contents
    # This is passed to Gemma as ground truth so it never invents a version number
    detected_framework_version = extract_framework_version(repo_context)

    def detect_lang(text: str) -> str:
        if any(w in text for w in ["flask", "django", "fastapi", "python", "requirements.txt", "pip ", "gunicorn", "uvicorn", "wsgi"]):
            return "python"
        if any(w in text for w in ["spring boot", "spring-boot", "maven", "gradle", "java", "pom.xml", "jre", "jdk", ".jar"]):
            return "java"
        if any(w in text for w in ["node.js", "nodejs", "express", "npm ", "package.json", "yarn", "next.js", "nestjs"]):
            return "node"
        if any(w in text for w in ["golang", "go mod", "go.sum", "go build", " go "]):
            return "go"
        if any(w in text for w in ["rails", "ruby", "gemfile", "bundler", "puma", "unicorn"]):
            return "ruby"
        if any(w in text for w in ["laravel", "php", "composer", "artisan", "php-fpm"]):
            return "php"
        return "other"

    detected_lang = detect_lang(analysis_lower)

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
    stack_hint = f"Detected stack from your analysis: {detected_lang}.{_fw_hint}{_cred_hint}"

    checklist_prompt = f"""{stack_hint} Answer each check as true or false.
- true  = repo clearly satisfies this check
- false = fails or cannot be confirmed (default to false if unsure)

Output ONE flat JSON object. No nested objects. No markdown. Start with {{ end with }}.
ALL values must be true or false (booleans) or a plain string — never another object or array.
CRITICAL INSTRUCTION: Report ALL real issues found in the repo (up to 5). Do NOT cap at 3.
For issues and fixes beyond what actually exists, write the string "null" as the value.
SEVERITY CALIBRATION: Missing or placeholder tests = MEDIUM (not HIGH). HIGH is reserved for issues that cause an immediate runtime failure or active security breach. CRITICAL is reserved for data loss, exposed credentials, or total inability to start.

// ── Rubric checks ──
{{
{checks_lines}

// ── Stack detection (plain string values, write null as the string "null") ──
  "stack_language": "<primary language, e.g. python>",
  "stack_framework": "<framework + version or null>",
  "stack_database": "<db engine or null>",
  "stack_deploy_target": "<deploy platform or null>",

// ── Report fields (strings / arrays of plain strings) ──
  "deploy_risk": "<one sentence: the single most dangerous risk if deployed now. If a .env file with real secrets OR a credential file (service account JSON, PEM key, etc.) is committed to the repo, that is ALWAYS the lead risk. Otherwise lead with whatever causes an immediate runtime failure>",
  "missing_configs": ["<absent file>"],
  "summary": "<one sentence: what the repo does and its readiness>",
  "issues_titles":   ["<title 1>", "<title 2>", "<title 3>", "<title 4 or null>", "<title 5 or null>"],
  "issues_severity": ["<CRITICAL|HIGH|MEDIUM>", "<CRITICAL|HIGH|MEDIUM>", "<CRITICAL|HIGH|MEDIUM>", "<CRITICAL|HIGH|MEDIUM|null>", "<CRITICAL|HIGH|MEDIUM|null>"],
  "issues_context":  ["<why 1>", "<why 2>", "<why 3>", "<why 4 or null>", "<why 5 or null>"],
  "fix_1": "<most impactful fix>",
  "fix_2": "<second fix>",
  "fix_3": "<third fix>",
  "fix_4": "<fourth fix or null>",
  "fix_5": "<fifth fix or null>",
  "dockerfile_recommendation": "<full Dockerfile using \\n for newlines. RULES: (1) If the repo contains a .env file, the FIRST comment line must be: # IMPORTANT: create a .dockerignore that excludes .env before building this image. (2) Never use COPY . . without a preceding .dockerignore warning comment when a .env exists. (3) For Node.js: use CMD [\"node\", \"--max-old-space-size=512\", \"app.js\"] not bare CMD [\"node\", \"app.js\"] — or recommend PM2 if the repo has no process manager. (4) For multi-service repos (e.g. Node + Flask), note that a docker-compose.yml is required. (5) Always use a non-root USER. (6) Prefer multi-stage builds for compiled languages.>"
}}"""

    raw = gemma_post(
        [
            {"role": "user",  "parts": [{"text": analysis_prompt}]},
            {"role": "model", "parts": [{"text": analysis_text}]},
            {"role": "user",  "parts": [{"text": checklist_prompt}]},
            {"role": "model", "parts": [{"text": "{"}]},
        ],
        temperature=0.0,
        max_tokens=3072,
    )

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
    score = sum(breakdown.values())  # always equal to sum of breakdown — no rounding drift

    # ── Re-assemble nested structures from flat keys ──────────────────────────
    def flat_str(key: str) -> str | None:
        v = g.get(key)
        return None if (v is None or str(v).lower() in ("null", "none", "")) else str(v)

    detected_stack = {
        "language":      flat_str("stack_language")      or detected_lang or None,
        "framework":     flat_str("stack_framework"),
        "database":      flat_str("stack_database"),
        "deploy_target": flat_str("stack_deploy_target"),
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

    return validate_report(raw_report)

# -- routes -------------------------------------------------------------------
@app.route("/")
def index():
    return render_template("index.html")


@app.route("/analyze", methods=["POST"])
def analyze():
    body = request.get_json(force=True)
    repo_url = (body.get("repo_url") or "").strip()
    if not repo_url:
        return jsonify({"error": "repo_url is required"}), 400

    try:
        owner, repo = parse_github_url(repo_url)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    # Step 1 -- fetch tree
    try:
        tree = fetch_tree(owner, repo)
    except requests.HTTPError as e:
        if e.response.status_code == 404:
            return jsonify({"error": "Repository not found or is private"}), 404
        if e.response.status_code == 403:
            return jsonify({"error": "GitHub rate limit hit. Set GITHUB_TOKEN env var."}), 429
        return jsonify({"error": f"GitHub API error: {e}"}), 502

    if not tree:
        return jsonify({"error": "Repository is empty"}), 400

    # Step 2 -- fetch file contents & build context
    repo_context, fetched_paths = build_context(owner, repo, tree)
    if not repo_context.strip():
        return jsonify({"error": "Could not read any file contents from this repo"}), 400

    # Pre-scan tree for committed credential files (Python-side, before Gemma)
    credential_files = scan_credential_files(tree)

    # Step 3 -- call Gemma
    try:
        report = call_gemma(repo_context, credential_files=credential_files)
    except requests.ConnectionError:
        return jsonify({"error": "Cannot reach Gemma API. Check your internet connection."}), 503
    except requests.HTTPError as e:
        # Shouldn't normally reach here (gemma_post converts these to ValueError),
        # but belt-and-suspenders in case of unexpected HTTP failures
        return jsonify({"error": f"Gemma API HTTP error: {e}"}), 502
    except json.JSONDecodeError as e:
        return jsonify({"error": f"Gemma returned invalid JSON: {e}"}), 502
    except Exception as e:
        return jsonify({"error": f"LLM error: {e}"}), 502

    report["repo"] = f"{owner}/{repo}"
    report["files_analyzed"] = fetched_paths
    report["total_files_in_repo"] = len(tree)
    return jsonify(report)


@app.after_request
def add_cors(response):
    # Allow the HTML page (same origin) to receive error JSON responses
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


if __name__ == "__main__":
    app.run(debug=True, port=5000)
