from .trees import EXISTENCE_ONLY_FILES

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
            sibling_src = src.get("sibling_services")
            out[key] = {
                "language": _as_str_or_none(src.get("language")),
                "framework": _as_str_or_none(src.get("framework")),
                "database": _as_str_or_none(src.get("database")),
                "deploy_target": _as_str_or_none(src.get("deploy_target")),
                "architecture": _as_str_or_none(src.get("architecture")),
                "scanned_service": _as_str_or_none(src.get("scanned_service")),
                # Other service dirs detected in the repo but not covered by
                # this run -- only meaningful when scanned_service is set.
                "sibling_services": sibling_src if isinstance(sibling_src, list) else [],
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