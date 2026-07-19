#!/bin/bash

# Change to the project directory
cd /root/PreFlight

mkdir -p logs

# Load environment variables from .env
export $(grep -v '^#' .env | xargs)

# Activate virtual environment
source .venv/bin/activate

# ---------------------------
# 1. Start Redis (if not already running)
# ---------------------------
# Redis should already be a system service; ensure it's started:
systemctl start redis-server 2>/dev/null || true

# ---------------------------
# 2. Start RQ worker with 4 workers
# ---------------------------
# Run in background with nohup, redirect logs to rq_worker.log
for i in {1..4}; do
    nohup rq worker analysis -u "redis://localhost:6379/0" > logs/rq_worker_$i.log 2>&1 &
done

# ---------------------------
# 3. Start Flask backend
# ---------------------------
# Use gunicorn for production (recommended) or fallback to python app.py
if command -v gunicorn &> /dev/null; then
    nohup gunicorn -w 4 -b 0.0.0.0:5000 app:app > logs/flask.log 2>&1 &
else
    nohup python app.py > logs/flask.log 2>&1 &
fi

# ---------------------------
# 4. Start Vite frontend dev server
# ---------------------------
# Assuming frontend is in a subfolder or at root; adjust path if needed.
# For example, if frontend is in /root/PreFlight/frontend:
cd frontend

# Build the production bundle
npx vite build

sleep 2

# Serve the built dist folder on port 5173
nohup npx serve -s dist -l 5173 > ../logs/vite.log 2>&1 &

sleep 5
# Return to project root
cd /root/PreFlight

# 4b. start sqlite web dashboard
nohup sqlite_web preflightbetakeys.db --host 0.0.0.0 --port 8081 > logs/sqlite_web.log 2>&1 &

# ---------------------------
# 5. Start zrok with the reserved share token
# ---------------------------
nohup zrok share reserved --headless amyodcy0cpf6 < /dev/null > logs/zrok.log 2>&1 &

echo "All services started. Check logs in /root/PreFlight/logs/"

wait
