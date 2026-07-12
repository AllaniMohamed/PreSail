from utils import *
from db_helper import *
import json
import os
import requests
from flask import Flask, request, jsonify, Blueprint, session
from dotenv import load_dotenv

load_dotenv()
app = Flask(__name__)
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "")
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_HTTPONLY"] = True
api = Blueprint("api", __name__, url_prefix="/api")

# -- routes -------------------------------------------------------------------
@api.route("/login", methods=["POST"])
def login():
    data = request.get_json(force=True)
    provided_key = (data.get("key") or "").strip()

    if not provided_key:
        return jsonify({"error": "Key is required"}), 400

    conn = get_db_connection()
    cur = conn.execute('SELECT 1 FROM access_keys WHERE api_key = ?', (provided_key,))
    exists = cur.fetchone() is not None
    conn.close()

    if not exists:
        return jsonify({"error": "Invalid key"}), 401

    # You might also want to check if tries > 0 at login time
    remaining = get_remaining_tries(provided_key)
    if remaining is not None and remaining <= 0:
        return jsonify({"error": "Your key has no remaining tries"}), 403

    session['user_key'] = provided_key
    email = get_email(provided_key)
    return jsonify({"message": "Login successful", "remaining_tries": remaining, "email": email}), 200

@api.route("/logout", methods=["POST"])
def logout():
    session.pop('user_key', None)
    return jsonify({"message": "Logged out"}), 200

@api.route("/me", methods=["GET"])
def me():
    if not is_authenticated():
        return jsonify({"error": "Not logged in"}), 401
    key = session['user_key']
    tries = get_remaining_tries(key)
    email = get_email(key)
    return jsonify({"api_key": key, "remaining_tries": tries, "email": email}), 200

@api.route("/set-email", methods=["POST"])
def set_email():
    if not is_authenticated():
        return jsonify({"error": "Not logged in"}), 401
    key = session['user_key']
    data = request.get_json(force=True)
    new_email = data.get("email").strip()
    if not new_email:
        return jsonify({"error": "Email is required"}), 400
    update_email(key, new_email)
    return jsonify({"email": new_email}), 200

@api.route("/analyze", methods=["POST"])
def analyze():
    # ---- Authentication and usage limit ----
    if not is_authenticated():
        return jsonify({"error": "Unauthorized – please log in first"}), 401

    user_key = session['user_key']
    remaining = get_remaining_tries(user_key)

    # If 'tries' is NULL, we treat it as unlimited (remaining = None)
    if remaining is not None and remaining <= 0:
        return jsonify({"error": "No remaining tries. Please contact admin."}), 403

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
        tree_raw = fetch_tree(owner, repo)
    except requests.HTTPError as e:
        if e.response.status_code == 404:
            return jsonify({"error": "Repository not found or is private"}), 404
        if e.response.status_code == 403:
            return jsonify({"error": "GitHub rate limit hit."}), 429
        return jsonify({"error": f"GitHub API error: {e}"}), 502

    if not tree_raw:
        return jsonify({"error": "Repository is empty"}), 400

    # Record vendored/generated dirs as a boolean-per-name signal, then strip
    # them entirely -- from this point on, `tree` never contains their files,
    # so service detection, priority matching, and fetching all skip them
    # automatically without needing individual changes.
    vendored_dirs = detect_vendored_dirs(tree_raw)
    tree = strip_vendored(tree_raw)
    if not tree:
        return jsonify({"error": "Repository has no analyzable files (only vendored dependencies)"}), 400

    # Step 2 -- fetch file contents & build context
    try:
        repo_context, fetched_paths, failed_paths = build_context(owner, repo, tree)
    except Exception as e:
        return jsonify({"error": f"Failed to read repository contents: {e}"}), 502
    if not repo_context.strip():
        return jsonify({"error": "Could not read any file contents from this repo"}), 400
    source_sampled = [p for p in fetched_paths if p.rsplit(".", 1)[-1].lower() and
                      ("." + p.rsplit(".", 1)[-1].lower()) in SOURCE_CODE_EXTENSIONS]
    # Pre-scan tree for committed credential/env files (Python-side, before Gemma)
    credential_files = scan_credential_files(tree)
    env_files = scan_committed_env_files(tree)

    # Step 3 -- call Gemma
    try:
        report = call_gemma(repo_context, tree, credential_files=credential_files, env_files=env_files)
        report["missing_configs"] = compute_missing_configs(tree)
    except requests.ConnectionError:
        return jsonify({"error": "Check your internet connection."}), 503
    except requests.HTTPError as e:
        # Shouldn't normally reach here (gemma_post converts these to ValueError),
        # but belt-and-suspenders in case of unexpected HTTP failures
        return jsonify({"error": f"LLM HTTP error"}), 502
    except json.JSONDecodeError as e:
        return jsonify({"error": f"Returned invalid JSON"}), 502
    except Exception as e:
        return jsonify({"error": f"LLM error: {e}"}), 502

    if vendored_dirs:
        issue = gitignore_issue(vendored_dirs)
        if issue:
            report["issues"].append(issue)
        fix_text = gitignore_fix(vendored_dirs)
        if fix_text:
            # An unignored dependency tree undermines every other check's
            # coverage, so it's more foundational than the LLM's ranked
            # suggestions -- slot it in at #1 and bump the rest down.
            for f in report["top_fixes"]:
                f["priority"] += 1
            report["top_fixes"].insert(0, {"priority": 1, "action": fix_text})
            report["top_fixes"] = report["top_fixes"]

    decrement_tries(user_key)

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
    return jsonify(report)

@app.after_request
def add_cors(response):
    origin = request.headers.get('Origin')
    if origin:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Credentials"] = "true"
    else:
        response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response

app.register_blueprint(api)

if __name__ == "__main__":
    app.run(debug=True, port=5000)
