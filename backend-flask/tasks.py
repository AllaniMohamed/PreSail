from dotenv import load_dotenv, find_dotenv
load_dotenv(find_dotenv())

from helpers.ai import (parse_github_url, fetch_tree, detect_vendored_dirs,
                        strip_vendored, build_context, scan_credential_files,
                        scan_committed_env_files, classify_all_service_roles,
                        call_llm, compute_missing_configs, gitignore_issue,
                        gitignore_fix, count_analyzable_files, SOURCE_CODE_EXTENSIONS)
from helpers.credits import get_remaining_tries, decrement_tries
import json
import requests
from rq import get_current_job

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

def run_analysis(repo_url, user_key, github_token=None):
    """
    Runs inside an RQ worker process (separate from the Flask app).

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

    # Step 1 -- fetch tree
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

    # Step 2 -- fetch file contents & build context
    try:
        repo_context, fetched_paths, failed_paths = build_context(owner, repo, tree, token=github_token)
    except Exception as e:
        return {"ok": False, "status_code": 502, "error": f"Failed to read repository contents: {e}"}
    if not repo_context.strip():
        return {"ok": False, "status_code": 400, "error": "Could not read any file contents from this repo"}

    source_sampled = [p for p in fetched_paths if p.rsplit(".", 1)[-1].lower() and
                      ("." + p.rsplit(".", 1)[-1].lower()) in SOURCE_CODE_EXTENSIONS]
    credential_files = scan_credential_files(tree)
    env_files = scan_committed_env_files(tree)

    # Step 3 -- call OpenRouter
    try:
        # Get service roles before calling LLM
        service_roles, _ = classify_all_service_roles(owner, repo, tree, token=github_token)
        report = call_llm(repo_context, tree, credential_files=credential_files, env_files=env_files, service_roles=service_roles)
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
    report["ignored_file_count"] = len(tree_raw) - len(tree)  # magnitude, no paths

    return {"ok": True, "report": report}
