FROM python:3.11-slim

WORKDIR /app

# build-essential covers packages with C extensions (e.g. some sqlite/crypto deps).
# Drop this layer if requirements.txt turns out to be pure-Python.
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copies everything in backend-flask/, including preflight_beta_keys.sqlite,
# into the image. .dockerignore keeps .venv and __pycache__ out of the build context.
COPY . .

EXPOSE 8080

CMD ["gunicorn", "--bind", "0.0.0.0:8080", "--workers", "4", "app:app"]
