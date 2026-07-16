from dotenv import load_dotenv
load_dotenv()

from helpers.ai import *
from helpers.database import *
import os
import redis
from rq import Queue
from rq.job import Job
from rq.exceptions import NoSuchJobError
from flask import Flask, request, jsonify, Blueprint, session, send_from_directory

from tasks import run_analysis

app = Flask(__name__, static_folder="frontend/dist", static_url_path="")
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "")
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.teardown_appcontext(close_db_connection)

@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve(path):
    if path != "" and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory("frontend/dist", path)
    return send_from_directory("frontend/dist", "index.html")
api = Blueprint("api", __name__, url_prefix="/api")

# -- job queue ------------------------------------------------------------
# /analyze is currently the only endpoint slow/unreliable enough (GitHub +
# LLM round trips) to need offloading to a worker process.
redis_conn = redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"))
analysis_queue = Queue("analysis", connection=redis_conn, default_timeout=600)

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

    # Basic shape validation happens here (fast, cheap, no need to burn a
    # worker slot on an obviously bad URL). Everything past this point --
    # GitHub calls, file fetching, the Gemma call -- runs in the worker.
    try:
        parse_github_url(repo_url)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    job = analysis_queue.enqueue(run_analysis, repo_url, user_key, job_timeout=600)
    job.meta["user_key"] = user_key
    job.save_meta()

    return jsonify({"job_id": job.id, "status": "queued"}), 202


@api.route("/analyze/status/<job_id>", methods=["GET"])
def analyze_status(job_id):
    if not is_authenticated():
        return jsonify({"error": "Not logged in"}), 401

    try:
        job = Job.fetch(job_id, connection=redis_conn)
    except NoSuchJobError:
        return jsonify({"error": "Job not found"}), 404

    # A job's result belongs to whoever queued it -- job ids are opaque but
    # not secret, so don't let one user poll another user's report.
    if job.meta.get("user_key") != session['user_key']:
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
    app.run(debug=True, port=8080, host="0.0.0.0")
