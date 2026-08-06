from dotenv import load_dotenv
load_dotenv()

from helpers.ai import *
from helpers.credits import *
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
        return unauthorized, 403

    user_key = session['user_key']
    remaining = get_remaining_tries(user_key)

    # If 'tries' is NULL, we treat it as unlimited (remaining = None)
    if remaining is not None and remaining <= 0:
        return jsonify({"error": "No remaining tries. Please contact admin."}), 403

    body = request.get_json(force=True)
    repo_url = (body.get("repo_url") or "").strip()
    user_key = body.get("user_key")
    github_token = body.get("github_token")
    if not repo_url:
        return jsonify({"error": "repo_url is required"}), 400

    # Basic shape validation happens here (fast, cheap, no need to burn a
    # worker slot on an obviously bad URL). Everything past this point --
    # GitHub calls, file fetching, the Gemma call -- runs in the worker.
    try:
        parse_github_url(repo_url)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    job = analysis_queue.enqueue(run_analysis, repo_url, user_key, github_token, job_timeout=600)
    job.meta["user_key"] = user_key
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
            return jsonify(result["report"]), 200
        return jsonify({"error": result.get("error", "Analysis failed")}), result.get("status_code", 500)

    if job.is_failed:
        # The job function itself is designed to never raise -- reaching
        # this means an unhandled crash (bad worker state, OOM, etc), not
        # a normal analysis failure.
        return jsonify({"error": "Analysis job crashed unexpectedly"}), 500

    return jsonify({"status": job.get_status()}), 202

app.register_blueprint(api)

if __name__ == "__main__":
    app.run(debug=True, port=8080, host="0.0.0.0")
