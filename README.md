# Preflight — Deployment Readiness Analyzer

Paste a GitHub repo URL → get a structured readiness report powered by Gemma.

## Stack
- **Flask** — HTTP server + template rendering
- **GitHub API** — recursive tree fetch + file contents
- **Gemma via Ollama** — LLM analysis

## Setup

```bash
# 1. Install Python deps
pip install -r requirements.txt

# 2. Pull Gemma via Ollama (one-time)
ollama pull gemma3:4b

# 3. (Optional) Set a GitHub token to avoid rate limiting
export GITHUB_TOKEN=ghp_yourtoken

# 4. (Optional) Point to a different Gemma endpoint / model
export GEMMA_API_URL=http://localhost:11434/api/generate
export GEMMA_MODEL=gemma3:4b

# 5. Run
python app.py
# → http://localhost:5000
```

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `GITHUB_TOKEN` | *(empty)* | Raises GitHub rate limit from 60 → 5000 req/hr |
| `GEMMA_API_URL` | `http://localhost:11434/api/generate` | Ollama endpoint |
| `GEMMA_MODEL` | `gemma3:4b` | Model name passed to Ollama |

## API

### POST /analyze
```json
{ "repo_url": "https://github.com/owner/repo" }
```

Response:
```json
{
  "deployability_score": 72,
  "missing_configs": ["Dockerfile", ".env.example"],
  "dockerfile_recommendation": "FROM python:3.12-slim ...",
  "performance_flags": ["No caching layer in CI"],
  "suggested_fixes": ["Add a Procfile for Heroku/Railway"],
  "summary": "A FastAPI service missing container config.",
  "repo": "owner/repo",
  "files_analyzed": ["requirements.txt", "main.py"],
  "total_files_in_repo": 34
}
```

## Swapping to Claude / OpenAI

Replace `call_gemma()` in `backend-flask/app.py` with any OpenAI-compatible call.
The prompt and response contract stay identical.
