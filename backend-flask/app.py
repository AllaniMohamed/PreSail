from dotenv import load_dotenv
load_dotenv()

from helpers.ai import (parse_github_url, is_in_cooldown, set_cooldown,
                        SUCCESS_COOLDOWN_SECONDS, FAILURE_COOLDOWN_SECONDS,
                        SCAN_JOB_TIMEOUT_SECONDS, SCAN_RESULT_TTL_SECONDS)
from helpers.credits import get_remaining_tries
import os
import redis
from rq import Queue
from rq.job import Job
from rq.exceptions import NoSuchJobError
from flask import Flask, request, jsonify, Blueprint

from tasks import run_analysis, run_scan

app = Flask(__name__)
api = Blueprint("api", __name__, url_prefix="/api")

# -- job queues -------------------------------------------------------------
# /analyze needs offloading to a worker process for GitHub + LLM round trips.
# /scan is GitHub-only (no LLM call) so it gets its own queue with a much
# tighter timeout -- keeping it separate means a pile-up of slow analyses
# never starves scan requests, which the frontend is waiting on synchronously
# to decide whether to even show the service picker.
redis_conn = redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"))
analysis_queue = Queue("analysis", connection=redis_conn, default_timeout=600)
scan_queue = Queue("scan", connection=redis_conn, default_timeout=SCAN_JOB_TIMEOUT_SECONDS)

def _repo_cooldown_key(repo_url: str, service_dir: str | None) -> str:
    """Success-cooldown key. Single-service/monolithic repos cool down per
    repo; microservices repos cool down per (repo, service) so re-analyzing
    one sibling service doesn't block picking a different one."""
    return f"{repo_url}::{service_dir}" if service_dir is not None else repo_url

# -- routes -------------------------------------------------------------------
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "")

def require_internal_auth():
    if request.headers.get("X-Internal-Key") != INTERNAL_API_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    return None

@api.route("/scan", methods=["POST"])
def scan():
    unauthorized = require_internal_auth()
    if unauthorized:
        return unauthorized

    body = request.get_json(force=True)
    repo_url = (body.get("repo_url") or "").strip()
    user_key = body.get("user_key")
    github_token = body.get("github_token")

    if not repo_url or not user_key:
        return jsonify({"error": "repo_url and user_key are required"}), 400

    # /scan itself never spends a credit, but it's still gated on remaining
    # > 0 -- otherwise it's a free, unlimited "hit GitHub on our behalf"
    # endpoint for anyone with a user_key, credits or not.
    remaining = get_remaining_tries(user_key)
    if remaining is not None and remaining <= 0:
        return jsonify({"error": "No remaining tries. Please contact admin."}), 403

    # Shares the traffic/GitHub-quota fail-cooldown with /analyze -- both hit
    # the same GitHub API budget. Does NOT check the success cooldown: that's
    # a grace period against re-running the expensive LLM analysis on the
    # same target, not against previewing a repo's architecture again.
    if is_in_cooldown(user_key, "fail"):
        return jsonify({
                           "error": "We're experiencing high traffic, try again in a few minutes -- we're in open beta after all!"}), 429

    try:
        parse_github_url(repo_url)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    job = scan_queue.enqueue(run_scan, repo_url, user_key, github_token,
                             job_timeout=SCAN_JOB_TIMEOUT_SECONDS, result_ttl=SCAN_RESULT_TTL_SECONDS)
    job.meta["user_key"] = user_key
    job.meta["repo_url"] = repo_url
    job.save_meta()

    return jsonify({"job_id": job.id, "status": "queued"}), 202


@api.route("/scan/status/<job_id>", methods=["GET"])
def scan_status(job_id):
    unauthorized = require_internal_auth()
    if unauthorized:
        return unauthorized

    try:
        job = Job.fetch(job_id, connection=redis_conn)
    except NoSuchJobError:
        return jsonify({"error": "Job not found"}), 404

    user_key = request.args.get("user_key")
    if job.meta.get("user_key") != user_key:
        return jsonify({"error": "Not authorized to view this job"}), 403

    if job.is_finished:
        result = job.result
        if result.get("ok"):
            # Only the public fields go to the client -- the underscored
            # tree/service_roles/manifest_cache stay server-side for
            # run_analysis to pull via scan_job_id.
            public = {k: v for k, v in result.items() if not k.startswith("_")}
            public["scan_job_id"] = job.id
            return jsonify(public), 200
        status_code = result.get("status_code", 500)
        if status_code in (502, 503, 429):
            set_cooldown(user_key, "fail", FAILURE_COOLDOWN_SECONDS)
        return jsonify({"error": result.get("error", "Scan failed")}), status_code

    if job.is_failed:
        return jsonify({"error": "Scan job crashed unexpectedly"}), 500

    return jsonify({"status": job.get_status()}), 202


@api.route("/analyze", methods=["POST"])
def analyze():
    unauthorized = require_internal_auth()
    if unauthorized:
        return unauthorized

    body = request.get_json(force=True)
    repo_url = (body.get("repo_url") or "").strip()
    user_key = body.get("user_key")
    github_token = body.get("github_token")
    scan_job_id = body.get("scan_job_id")
    # None = single-service/monolithic (or a caller that skipped /scan --
    # unchanged legacy behavior). Any string, including "", is a deliberate
    # service choice from /scan's picker.
    service_dir = body.get("service_dir")

    if not repo_url or not user_key:
        return jsonify({"error": "repo_url and user_key are required"}), 400

    remaining = get_remaining_tries(user_key)
    if remaining is not None and remaining <= 0:
        return jsonify({"error": "No remaining tries. Please contact admin."}), 403

    if is_in_cooldown(user_key, "fail"):
        return jsonify({
                           "error": "We're experiencing high traffic, try again in a few minutes -- we're in open beta after all!"}), 429
    cooldown_key = _repo_cooldown_key(repo_url, service_dir)
    if is_in_cooldown(user_key, "success", repo=cooldown_key):
        return jsonify(
            {"error": "Code revision grace period -- take your time revisiting your code before analyzing again!"}), 429

    try:
        parse_github_url(repo_url)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    job = analysis_queue.enqueue(run_analysis, repo_url, user_key, github_token,
                                 scan_job_id, service_dir, job_timeout=600)
    job.meta["user_key"] = user_key
    job.meta["repo_url"] = repo_url
    job.meta["service_dir"] = service_dir
    job.save_meta()

    return jsonify({"job_id": job.id, "status": "queued"}), 202


@api.route("/analyze/status/<job_id>", methods=["GET"])
def analyze_status(job_id):
    unauthorized = require_internal_auth()
    if unauthorized:
        return unauthorized, 403

    try:
        job = Job.fetch(job_id, connection=redis_conn)
    except NoSuchJobError:
        return jsonify({"error": "Job not found"}), 404

    # A job's result belongs to whoever queued it -- job ids are opaque but
    # not secret, so don't let one user poll another user's report.
    user_key = request.args.get("user_key")
    if job.meta.get("user_key") != user_key:
        return jsonify({"error": "Not authorized to view this job"}), 403

    if job.is_finished:
        result = job.result
        if result.get("ok"):
            cooldown_key = _repo_cooldown_key(job.meta.get("repo_url"), job.meta.get("service_dir"))
            set_cooldown(user_key, "success", SUCCESS_COOLDOWN_SECONDS, repo=cooldown_key)
            return jsonify(result["report"]), 200
        status_code = result.get("status_code", 500)
        if status_code in (502, 503):
            set_cooldown(user_key, "fail", FAILURE_COOLDOWN_SECONDS)
        return jsonify({"error": result.get("error", "Analysis failed")}), status_code

    if job.is_failed:
        # The job function itself is designed to never raise -- reaching
        # this means an unhandled crash (bad worker state, OOM, etc), not
        # a normal analysis failure.
        return jsonify({"error": "Analysis job crashed unexpectedly"}), 500

    return jsonify({"status": job.get_status()}), 202

app.register_blueprint(api)

if __name__ == "__main__":
    app.run(debug=True, port=8080, host="0.0.0.0")
