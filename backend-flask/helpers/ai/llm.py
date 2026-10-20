import requests
import time
from .config import OPENROUTER_API_KEY, OPENROUTER_MODEL, OPENROUTER_ATTEMPTS, MAX_TOKENS_CEILING, OPENROUTER_RETRY_DELAY_SECONDS
from .limits import throttle_openrouter
from .json_extraction import extract_json_object
from .report_schema import validate_report
from .services import (detect_architecture, detect_stack_by_service,
                       identify_scanned_service, detect_service_dirs)
from .scanning import scan_hardcoded_secrets_in_context, scan_auth_config_files, scan_auth_evidence_files
from .file_selection import context_file_paths
from .trees import detect_language_from_tree
from .rubric import *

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

def call_llm(repo_context: str, tree: list[dict], credential_files: list[str] | None = None,
             env_files: list[str] | None = None, service_roles: dict[str, str] | None = None,
             scanned_service: str | None = None, all_service_dirs: list[str] | None = None,
             architecture: str | None = None) -> dict:
    if not OPENROUTER_API_KEY:
        raise ValueError("OPENROUTER_API_KEY env var is not set")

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
            "HTTP-Referer": "https://presail.dpdns.org",
            "X-Title": "Presail",
        }
        last_error = None
        # Persists across ALL attempts -- once a truncation proves this
        # content needs more than the base budget, later attempts start
        # from that learned floor instead of re-truncating at 8192 and
        # burning an attempt to relearn it. Still meaningful per-attempt
        # under the alias: the floor is a property of the CONTENT, and
        # every routed model that can honor it benefits.
        current_max_tokens = _MAX_OUTPUT_TOKENS

        def _try_free_router():
            nonlocal last_error
            nonlocal current_max_tokens
            for attempt in range(1, OPENROUTER_ATTEMPTS + 1):
                # Spacing is paid only BETWEEN attempts -- success returns
                # before the top of the next iteration. Without it, the
                # Redis RPM throttle alone would happily let all 6 fire
                # inside one minute window, and instant consecutive retries
                # mostly serve to hit the same rate-limit wall again.
                if attempt > 1:
                    time.sleep(OPENROUTER_RETRY_DELAY_SECONDS)
                throttle_openrouter()
                payload = {
                    "model": OPENROUTER_MODEL,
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
                    # Deterministic failure -- no number of retries fixes a
                    # bad key, and 6 identical 401s just burn worker time.
                    raise ValueError("Invalid OPENROUTER_API_KEY")
                if r.status_code == 429:
                    last_error = ValueError(f"rate-limited (429), attempt {attempt}")
                    continue
                if r.status_code >= 500:
                    last_error = ValueError(f"server error ({r.status_code}), attempt {attempt}")
                    continue
                if not r.ok:
                    # 4xx stays retryable ON PURPOSE: behind the alias each
                    # attempt can route to a different provider, so a
                    # context-window-overflow from one routed model isn't
                    # necessarily fatal the way it would be for a pinned id.
                    try:
                        err_body = r.json()
                        err_msg = err_body.get("error", {}).get("message", r.text[:300])
                    except Exception:
                        err_msg = r.text[:300]
                    last_error = ValueError(f"error {r.status_code}: {err_msg}")
                    continue

                data = r.json()
                choices = data.get("choices")
                if not choices:
                    last_error = ValueError(f"no choices in response, attempt {attempt}: {data}")
                    continue
                finish_reason = choices[0].get("finish_reason")

                # Exactly ONE bounded growth attempt, capped -- not a loop.
                # If the model routed THIS attempt still can't finish within
                # the cap, the next attempt may route somewhere that can.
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
                    # for another reason -- never accept a cut-off blob.
                    last_error = ValueError(
                        f"could not complete within budget (finish_reason={finish_reason}), attempt {attempt}")
                    continue
                content = choices[0].get("message", {}).get("content")
                if not content:
                    last_error = ValueError(f"empty content, attempt {attempt}")
                    continue

                return content

            raise ValueError(
                f"{OPENROUTER_MODEL} failed after {OPENROUTER_ATTEMPTS} attempts. "
                f"Last error: {last_error}"
            )

        return _try_free_router()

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
    cat_max = {cat: sum(p for _, p, c in active_rubric if c == cat) for cat in CATEGORIES}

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
    earned = 0
    cat_earned = {cat: 0 for cat in CATEGORIES}

    for check_id, pts, cat in active_rubric:
        val = g.get(check_id)
        passed = bool(val) and str(val).lower() not in ("false", "0", "no", "null")
        if passed:
            earned += pts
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
    titles = g.get("issues_titles", []) or []
    severities = g.get("issues_severity", []) or []
    contexts = g.get("issues_context", []) or []
    n = max(len(titles), len(severities), len(contexts))
    issues = []
    _VALID_SEVERITIES = {"CRITICAL", "HIGH", "MEDIUM", "LOW"}
    for i in range(n):
        t = titles[i] if i < len(titles) else "Unknown issue"
        s = severities[i] if i < len(severities) else "MEDIUM"
        c = contexts[i] if i < len(contexts) else ""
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
        "deployability_score": score,
        "score_breakdown": breakdown,
        "deploy_risk": flat_str("deploy_risk") or "",
        "detected_stack": detected_stack,
        "missing_configs": g.get("missing_configs", []) or [],
        "issues": issues,
        "dockerfile_recommendation": flat_str("dockerfile_recommendation") or "",
        "top_fixes": top_fixes,
        "summary": flat_str("summary") or "",
    }

    # Determine architecture and which service this report covers. When the
    # caller (tasks.run_analysis) already scoped `tree` down to one service,
    # it MUST also pass the pre-scoping architecture here -- detect_architecture(tree)
    # on an already-scoped tree looks exactly like a real single-service repo
    # (that's the whole point of scoping) and would silently reclassify a
    # Microservices repo as Single-Service/Monolithic, which is precisely the
    # bug this override exists to prevent. Falls back to detecting from
    # `tree` only for callers that never scoped it (tree is still the full
    # repo there, so it's accurate). Every valid architecture value is a
    # non-empty string, so `or` is safe here -- unlike scanned_service/
    # service_dir, there's no legitimate falsy override value to lose.
    architecture = architecture or detect_architecture(tree)
    if scanned_service is None and architecture == "Microservices":
        scanned_service = identify_scanned_service(tree, service_roles)

    # Sibling services excluded from this run. Computed once, from
    # all_service_dirs when the caller provided it (the pre-scoping list,
    # captured by tasks.run_analysis before scope_tree_to_service strips
    # other services' files out of `tree`) -- falling back to
    # detect_service_dirs(tree) only for callers that never scoped the tree
    # in the first place (tree is still the full repo there, so it's accurate).
    is_scanned_microservice = architecture == "Microservices" and scanned_service is not None
    sibling_services = []
    if is_scanned_microservice:
        service_dir_source = all_service_dirs if all_service_dirs is not None else detect_service_dirs(tree)
        sibling_services = [d for d in service_dir_source if d != scanned_service]

    # Add architecture to detected_stack
    if "detected_stack" not in raw_report:
        raw_report["detected_stack"] = {}
    raw_report["detected_stack"]["architecture"] = architecture
    if is_scanned_microservice:
        raw_report["detected_stack"]["scanned_service"] = scanned_service
        if sibling_services:
            raw_report["detected_stack"]["sibling_services"] = sibling_services

    # Enhance summary with microservice awareness. Root-level files (compose,
    # shared CI, top-level README) are included in this service's context by
    # design (see scope_tree_to_service), so the narrative should read as a
    # deliberate, scoped analysis -- not an apology for missing coverage.
    if is_scanned_microservice:
        service_display = scanned_service or "root"
        note = (
            f"This repository uses a microservices architecture; this report "
            f"only covers the '{service_display}' service, including shared "
            f"root-level configuration (orchestration, CI) relevant to how "
            f"it's deployed alongside its sibling services."
        )
        if raw_report.get("summary"):
            raw_report["summary"] += f"\n\n{note}"
        else:
            raw_report["summary"] = note

    # Enhance dockerfile recommendation with service attribution
    if raw_report.get("dockerfile_recommendation") and is_scanned_microservice:
        service_display = scanned_service or "root"
        raw_report[
            "dockerfile_recommendation"] += f"\n\n# Note: This Dockerfile is for the '{service_display}' service within this microservices repository."

    return validate_report(raw_report)