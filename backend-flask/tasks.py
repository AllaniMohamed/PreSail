from dotenv import load_dotenv, find_dotenv
load_dotenv(find_dotenv())

from helpers.ai import (parse_github_url, fetch_tree, detect_vendored_dirs,
                        strip_vendored, build_context, scan_credential_files,
                        scan_committed_env_files, classify_all_service_roles,
                        call_llm, compute_missing_configs, gitignore_issue,
                        gitignore_fix, count_analyzable_files, SOURCE_CODE_EXTENSIONS,
                        detect_architecture, detect_service_dirs,
                        identify_scanned_service, scope_tree_to_service,
                        list_scannable_services)
from helpers.credits import get_remaining_tries, decrement_tries
import json
import requests
from rq import get_current_job
from rq.job import Job
from rq.exceptions import NoSuchJobError

_verification_modes = {
    "string": "string",
    "array": "array",
    "object": "object",
    "boolean": "boolean",
}

def _verify_not_valid_value(value, mode):
    if mode == "string":
        return value == None or value == ""
    elif mode == "array":
        return value == None or value == []
    raise ValueError(f"unknown mode: {mode}")

def run_scan(repo_url, user_key, github_token=None):
    """
    Runs inside an RQ worker process. GitHub-only (no LLM round trip) --
    fetches the tree and deterministically classifies its architecture so
    the frontend can either auto-continue to /analyze (single-service /
    monolithic) or show a service picker (microservices).

    Never charges a credit -- /scan is a free preview step. It IS gated on
    remaining > 0 at the route level (see app.py) purely to stop it being
    used as an unlimited free GitHub-scanning endpoint, not because it
    consumes anything itself.

    On success, the result dict carries two kinds of fields:
      - public fields (ok, repo, architecture, microservices, services,
        suggested) -- these are what /scan/status returns to the client.
      - underscore-prefixed internal fields (_tree, _service_roles,
        _manifest_cache, _vendored_dirs, _tree_raw_len) -- these stay
        server-side. run_analysis() pulls them back out of this same job's
        result via scan_job_id, so a repo's tree only ever gets fetched
        from GitHub once across the scan -> analyze pair.

    Failure shape matches run_analysis: {"ok": False, "status_code": int, "error": str}
    """
    try:
        owner, repo = parse_github_url(repo_url)
    except ValueError as e:
        return {"ok": False, "status_code": 400, "error": str(e)}

    try:
        tree_raw = fetch_tree(owner, repo, token=github_token)
    except requests.HTTPError as e:
        if e.response.status_code == 404:
            return {"ok": False, "status_code": 404, "error": "Repository not found or is private"}
        if e.response.status_code == 403:
            return {"ok": False, "status_code": 429, "error": "GitHub rate limit hit."}
        return {"ok": False, "status_code": 502, "error": f"GitHub API error: {e}"}

    if not tree_raw:
        return {"ok": False, "status_code": 400, "error": "Repository is empty"}

    vendored_dirs = detect_vendored_dirs(tree_raw)
    tree = strip_vendored(tree_raw)
    if not tree:
        return {"ok": False, "status_code": 400,
                 "error": "Repository has no analyzable files (only vendored dependencies)"}

    try:
        service_roles, manifest_cache = classify_all_service_roles(owner, repo, tree, token=github_token)
    except Exception as e:
        return {"ok": False, "status_code": 502, "error": f"Failed to classify repository services: {e}"}

    architecture = detect_architecture(tree)

    result = {
        "ok": True,
        "repo": f"{owner}/{repo}",
        "architecture": architecture,
        "microservices": architecture == "Microservices",
        # Internal only -- reused by run_analysis via Job.fetch(scan_job_id),
        # never sent to the client (app.py's /scan/status strips these).
        "_tree": tree,
        "_tree_raw_len": len(tree_raw),
        "_vendored_dirs": vendored_dirs,
        "_service_roles": service_roles,
        "_manifest_cache": manifest_cache,
    }

    if architecture == "Microservices":
        result["services"] = list_scannable_services(tree, service_roles)
        result["suggested"] = identify_scanned_service(tree, service_roles)

    return result


def run_analysis(repo_url, user_key, github_token=None, scan_job_id=None, service_dir=None):
    """
    Runs inside an RQ worker process (separate from the Flask app).

    scan_job_id: id of a prior successful /scan job for this same repo.
    When present and still resolvable, its cached tree/service_roles/
    manifest_cache are reused instead of hitting GitHub again. If the scan
    job has expired, crashed, or vanished, this falls back to a fresh fetch
    rather than failing the whole analysis over a stale cache reference.

    service_dir: the service the user picked from /scan's menu (possibly
    "" for the repo root). None means "don't scope" -- the legacy
    single-service/monolithic path, unchanged. A non-None value scopes the
    tree to that service's own files plus repo-root files not owned by any
    service (see scope_tree_to_service) before context building.

    Returns a plain dict rather than raising, so the status-polling route
    can reconstruct the same HTTP status codes / error bodies the old
    synchronous /analyze used to return directly:

      success -> {"ok": True, "report": {...}}
      failure -> {"ok": False, "status_code": int, "error": str}
    """
    job = get_current_job()
    job_id = job.id if job else None
    # Fail CLOSED on the check: if we can't verify the balance, don't run
    # a job we can't confirm is paid for.
    try:
        remaining = get_remaining_tries(user_key)
    except requests.RequestException:
        return {"ok": False, "status_code": 503, "error": "Could not verify credit balance. Try again shortly."}

    if remaining is not None and remaining <= 0:
        return {"ok": False, "status_code": 403, "error": "No remaining tries. Please contact admin."}

    try:
        owner, repo = parse_github_url(repo_url)
    except ValueError as e:
        return {"ok": False, "status_code": 400, "error": str(e)}

    # Step 1 -- fetch tree, reusing a prior /scan job's result when one is
    # given and still resolvable, so the repo is never fetched from GitHub
    # twice for the same scan -> analyze pair. Any failure to reuse it
    # (expired, crashed, wrong user, still running) falls through to a
    # normal fresh fetch below rather than failing the analysis outright.
    reused = None
    if scan_job_id:
        try:
            scan_job = Job.fetch(scan_job_id, connection=job.connection if job else None)
            if (scan_job.meta.get("user_key") == user_key
                    and scan_job.is_finished
                    and scan_job.result
                    and scan_job.result.get("ok")):
                reused = scan_job.result
        except NoSuchJobError:
            reused = None

    if reused:
        tree_raw_len = reused["_tree_raw_len"]
        vendored_dirs = reused["_vendored_dirs"]
        tree = reused["_tree"]
        service_roles = reused["_service_roles"]
        manifest_cache = reused["_manifest_cache"]
    else:
        try:
            tree_raw = fetch_tree(owner, repo, token=github_token)
        except requests.HTTPError as e:
            if e.response.status_code == 404:
                return {"ok": False, "status_code": 404, "error": "Repository not found or is private"}
            if e.response.status_code == 403:
                return {"ok": False, "status_code": 429, "error": "GitHub rate limit hit."}
            return {"ok": False, "status_code": 502, "error": f"GitHub API error: {e}"}

        if not tree_raw:
            return {"ok": False, "status_code": 400, "error": "Repository is empty"}

        vendored_dirs = detect_vendored_dirs(tree_raw)
        tree = strip_vendored(tree_raw)
        tree_raw_len = len(tree_raw)
        if not tree:
            return {"ok": False, "status_code": 400,
                     "error": "Repository has no analyzable files (only vendored dependencies)"}

        try:
            service_roles, manifest_cache = classify_all_service_roles(owner, repo, tree, token=github_token)
        except Exception as e:
            return {"ok": False, "status_code": 502, "error": f"Failed to read repository contents: {e}"}

    # Step 1b -- scope to a single service when the user picked one from
    # /scan's menu. None means "don't scope" (legacy single-service /
    # monolithic path); "" is a valid choice (the repo root is the service).
    pre_scope_file_count = len(tree)
    # all_service_dirs and architecture are BOTH captured here, before
    # scoping, for the same reason: once scope_tree_to_service runs, other
    # services' manifests are gone from `tree` by design, so re-deriving
    # either one from the (now scoped) tree afterward is wrong -- a
    # single-service slice of a microservices repo looks exactly like a
    # real single-service repo to detect_architecture, and it'll silently
    # reclassify as Single-Service/Monolithic, dropping every "this is a
    # microservice" narrative, the sibling-service note, and the dockerfile
    # attribution comment downstream (all gated on architecture ==
    # "Microservices"). This bit us once already for sibling_services --
    # same root cause, same fix shape.
    all_service_dirs = None
    architecture = None
    if service_dir is not None:
        all_service_dirs = detect_service_dirs(tree)
        architecture = detect_architecture(tree)
        tree = scope_tree_to_service(tree, all_service_dirs, service_dir)
        if not tree:
            return {"ok": False, "status_code": 400, "error": "No files found for the selected service"}

    # Step 2 -- fetch contents & build context
    try:
        repo_context, fetched_paths, failed_paths = build_context(
            owner, repo, tree,
            token=github_token,
            service_roles=service_roles,
            manifest_cache=manifest_cache,
        )
    except Exception as e:
        return {"ok": False, "status_code": 502, "error": f"Failed to read repository contents: {e}"}

    source_sampled = [p for p in fetched_paths if p.rsplit(".", 1)[-1].lower() and
                      ("." + p.rsplit(".", 1)[-1].lower()) in SOURCE_CODE_EXTENSIONS]
    credential_files = scan_credential_files(tree)
    env_files = scan_committed_env_files(tree)

    # Step 3 -- call OpenRouter
    try:
        report = call_llm(repo_context, tree, credential_files=credential_files,
                          env_files=env_files, service_roles=service_roles,
                          scanned_service=service_dir, all_service_dirs=all_service_dirs,
                          architecture=architecture)
        report["missing_configs"] = compute_missing_configs(tree)
    except requests.ConnectionError:
        return {"ok": False, "status_code": 503, "error": "Check your internet connection."}
    except requests.HTTPError:
        return {"ok": False, "status_code": 502, "error": "LLM HTTP error"}
    except json.JSONDecodeError:
        return {"ok": False, "status_code": 502, "error": "Returned invalid JSON"}
    except Exception as e:
        return {"ok": False, "status_code": 502, "error": f"LLM error: {e}"}

    if vendored_dirs:
        issue = gitignore_issue(vendored_dirs)
        if issue:
            report["issues"].append(issue)
        fix_text = gitignore_fix(vendored_dirs)
        if fix_text:
            for f in report["top_fixes"]:
                f["priority"] += 1
            report["top_fixes"].insert(0, {"priority": 1, "action": fix_text})

    if _verify_not_valid_value(report.get("top_fixes"), _verification_modes["array"]):
        return {"ok": False, "status_code": 502, "error": "LLM returned an incomplete report"}

    if _verify_not_valid_value(report.get("dockerfile_recommendation"), _verification_modes["string"]):
        report["dockerfile_recommendation"] = (
            "No Dockerfile recommendation was generated for this repository."
        )

    # Only charge a credit once analysis actually completes -- a job that
    # errored out anywhere above returns before this line, so it's free.
    # Fail OPEN on the charge: the report is already correct and complete
    # by this point. Don't discard a successful analysis just because the
    # billing call had a hiccup -- log it loudly for reconciliation instead.
    try:
        decrement_tries(user_key, job_id)
    except requests.RequestException as e:
        print(f"Credit decrement failed user={user_key} job={job_id}: {e}")

    analyzable_total = count_analyzable_files(tree)
    report["repo"] = f"{owner}/{repo}"
    report["files_analyzed"] = fetched_paths
    report["total_files_in_repo"] = analyzable_total
    report["failed_fetches"] = failed_paths
    coverage = len(fetched_paths) / analyzable_total if analyzable_total else 0
    report["coverage_ratio"] = round(coverage, 3)
    report["low_coverage_warning"] = coverage < 0.15
    report["source_files_sampled"] = len(source_sampled)
    report["no_source_code_sampled"] = len(source_sampled) == 0
    # Vendored/hidden files stripped repo-wide, independent of service
    # scoping -- magnitude only, no paths.
    report["ignored_file_count"] = tree_raw_len - pre_scope_file_count
    if service_dir is not None:
        # Files that exist in the repo but belong to a sibling service, not
        # bugs or noise -- surfaced separately from ignored_file_count so
        # "stripped as vendored" and "out of scope for this service" don't
        # get conflated into one misleading number.
        report["service_scope_excluded_count"] = pre_scope_file_count - len(tree)

    return {"ok": True, "report": report}
