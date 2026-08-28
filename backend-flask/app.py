from dotenv import load_dotenv
load_dotenv()

from helpers.ai import (parse_github_url, is_in_cooldown, set_cooldown,
                        SUCCESS_COOLDOWN_SECONDS, FAILURE_COOLDOWN_SECONDS)
from helpers.credits import get_remaining_tries
import os
import redis
from rq import Queue
from rq.job import Job
from rq.exceptions import NoSuchJobError
from flask import Flask, request, jsonify, Blueprint

from tasks import run_analysis

app = Flask(__name__)
api = Blueprint("api", __name__, url_prefix="/api")

# -- job queue ------------------------------------------------------------
# /analyze is currently the only endpoint slow/unreliable enough (GitHub +
# LLM round trips) to need offloading to a worker process.
redis_conn = redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"))
analysis_queue = Queue("analysis", connection=redis_conn, default_timeout=600)

# -- routes -------------------------------------------------------------------
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "")

def require_internal_auth():
    if request.headers.get("X-Internal-Key") != INTERNAL_API_KEY:
        return jsonify({"error": "Unauthorized"}), 403
    return None

@api.route("/analyze", methods=["POST"])
def analyze():
    unauthorized = require_internal_auth()
    if unauthorized:
        return unauthorized

    body = request.get_json(force=True)
    repo_url = (body.get("repo_url") or "").strip()
    user_key = body.get("user_key")
    github_token = body.get("github_token")

    if not repo_url or not user_key:
        return jsonify({"error": "repo_url and user_key are required"}), 400

    remaining = get_remaining_tries(user_key)
    if remaining is not None and remaining <= 0:
        return jsonify({"error": "No remaining tries. Please contact admin."}), 403

    if is_in_cooldown(user_key, "fail"):
        return jsonify({
                           "error": "We're experiencing high traffic, try again in a few minutes -- we're in open beta after all!"}), 429
    if is_in_cooldown(user_key, "success", repo=repo_url):
        return jsonify(
            {"error": "Code revision grace period -- take your time revisiting your code before analyzing again!"}), 429

    try:
        parse_github_url(repo_url)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    job = analysis_queue.enqueue(run_analysis, repo_url, user_key, github_token, job_timeout=600)
    job.meta["user_key"] = user_key
    job.meta["repo_url"] = repo_url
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
            set_cooldown(user_key, "success", SUCCESS_COOLDOWN_SECONDS, repo=job.meta.get("repo_url"))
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
