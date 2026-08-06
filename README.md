# Preflight — Deployment Readiness Analyzer

Paste a GitHub repo URL → get a structured readiness report powered by Gemma.

---

## Project Tree Map

```
.
├── backend-flask/
│   ├── app.py
│   ├── tasks.py
│   ├── requirements.txt
│   └── helpers/
│       ├── ai.py
│       └── credits.py
├── backend-spring/
│   ├── Dockerfile
│   ├── pom.xml
│   ├── mvnw
│   ├── mvnw.cmd
│   └── src/
│       ├── main/
│       │   ├── java/com/lossyntro/preflightspring/
│       │   │   ├── BackendSpringApplication.java
│       │   │   ├── config/
│       │   │   ├── controller/
│       │   │   ├── dto/
│       │   │   ├── entity/
│       │   │   ├── exception/
│       │   │   ├── repository/
│       │   │   └── service/
│       │   └── resources/
│       │       ├── application.properties
│       │       └── templates/
│       └── test/
│           └── java/com/lossyntro/preflightspring/
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── package-lock.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── main.jsx
│       ├── index.css
│       └── utils.js
├── docker-compose.yml
├── .env.flask.example
├── .env.spring.example
├── .env.postgres.example
└── README.md
```

---

## Overview

This repository is a multi-service deployment readiness analyzer:

- frontend — React + Vite web UI
- backend-flask — Flask API and RQ worker queue
- backend-spring — Spring Boot service with PostgreSQL
- docker-compose.yml — local service orchestration for Redis, PostgreSQL, PGAdmin, frontend, backend, and worker

---

## Prerequisites

- Python `3.11+`
- Node.js `24+`
- Java `21`
- Docker + Docker Compose (for containerized setup)
- Git (optional, for cloning the repo)

---

## Dependency Installation

### Frontend

```bash
cd frontend
npm install
```

### Flask backend

```bash
cd backend-flask
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### Spring backend

```bash
cd backend-spring
./mvnw clean package
```

---

## Environment Setup

Copy example env files before running services:

```bash
cp .env.flask.example .env.flask
cp .env.spring.example .env.spring
cp .env.postgres.example .env.postgres
```

### .env.flask

| Variable | Example |
|---|---|
| `OPENROUTER_API_KEY` | `your_openrouter_api_key_here` |
| `OPENROUTER_MODELS` | `openrouter-model1:free,openrouter-model2:free,.....` |
| `INTERNAL_API_KEY` | `your_internal_api_key_here` |
| `SPRING_INTERNAL_URL` | `your_internal_backend_url_here` |
| `REDIS_URL` | `your_redis_url_here` |

### .env.spring

| Variable | Example |
|---|---|
| `SPRING_DATASOURCE_USERNAME` | `your_postgres_user_here` |
| `SPRING_DATASOURCE_PASSWORD` | `your_postgres_password_here` |
| `INTERNAL_API_KEY` | `your_internal_api_key_here` |
| `FLASK_SERVICE_URL` | `http://backend-flask:8080` |
| `TOKEN_ENCRYPTION_KEY` | `your_token_encryption_key_here` |
| `GITHUB_CLIENT_ID` | `your_github_client_id_here` |
| `GITHUB_CLIENT_SECRET` | `your_github_client_secret_here` |

### .env.postgres

| Variable | Example |
|---|---|
| `POSTGRES_USER` | `your_postgres_user_here` |
| `POSTGRES_PASSWORD` | `your_postgres_password_here` |
| `PGADMIN_DEFAULT_EMAIL` | `your_pgadmin_email_here` |
| `PGADMIN_DEFAULT_PASSWORD` | `your_pgadmin_password_here` |

---

## Running the App

### Development Mode

#### Flask backend

```bash
cd backend-flask
python app.py
```

#### Flask worker

```bash
cd backend-flask
rq worker analysis --url redis://localhost:6379/0
```

#### Spring backend

```bash
cd backend-spring
./mvnw spring-boot:run
```

#### Frontend

```bash
cd frontend
npm run dev
```

### Production Build

#### Frontend

```bash
cd frontend
npm run build
```

#### Spring backend

```bash
cd backend-spring
./mvnw clean package
```

#### Flask backend (production)

```bash
cd backend-flask
gunicorn -b 0.0.0.0:8080 app:app
```

---

## Using Docker

This repository includes docker-compose.yml. Start the full stack with:

```bash
docker compose build --no-cache
docker compose up -d
```

This brings up:

- `redis`
- backend-flask
- backend-spring
- `worker`
- frontend
- `postgres-db`
- `pgadmin`

---

## Project Structure

### Frontend

```
frontend/
├── package.json      # Vite/React app manifest and scripts
├── package-lock.json # npm lockfile
├── src/
│   ├── App.jsx       # main React app component
│   ├── main.jsx      # Vite React entry point
│   ├── utils.js      # shared helpers
│   └── index.css     # styles
```

### Flask backend

```
backend-flask/
├── app.py            # Flask API entrypoint with internal auth
├── tasks.py          # RQ background job definitions
└── helpers/
    ├── ai.py         # GitHub and LLM analysis helpers
    └── credits.py    # user credit management
```

### Spring backend

```
backend-spring/
├── pom.xml           # Maven build + dependencies
├── mvnw              # Maven wrapper
└── src/
    ├── main/java/com/lossyntro/preflightspring/
    │   ├── controller/  # REST controllers
    │   ├── service/     # application business logic
    │   ├── entity/      # JPA entities
    │   ├── repository/  # Spring Data repositories
    │   ├── config/      # security and request filters
    │   └── BackendSpringApplication.java
    └── main/resources/
        └── application.properties
```

---

## Common Issues

- Port conflict:
  - frontend uses host port `3000`
  - backend-spring uses `8081`
  - `pgadmin` uses `5050`

- Docker startup:
  - Ensure Docker daemon is running locally.
  - If `docker compose up -d` fails, restart Docker and verify permissions.

- npm install:
  - frontend uses `npm install` with `package-lock.json`.