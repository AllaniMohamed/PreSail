# PreSail — Deployment Readiness Analyzer

Paste a GitHub repo URL → get a structured readiness report powered by Openrouter.

---

## Project Tree Map

```
.
├── backend-flask/
│   ├── .dockerignore
│   ├── app.py
│   ├── Dockerfile
│   ├── tasks.py
│   ├── requirements.txt
│   └── helpers/
│       ├── credits.py
│       └── ai/
│           ├── __init__.py
│           ├── config.py
│           ├── file_selection.py
│           ├── github.py
│           ├── json_extraction.py
│           ├── limits.py
│           ├── llm.py
│           ├── report_schema.py
│           ├── rubric.py
│           ├── scanning.py
│           ├── services.py
│           └── trees.py
├── backend-spring/
│   ├── .dockerignore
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
│       │   │   ├── service/
│       │   │   └── utils/
│       │   └── resources/
│       │       ├── application.properties
│       │       ├── static/
│       │       └── templates/
│       └── test/
│           └── java/com/lossyntro/preflightspring/
├── frontend/
│   ├── .dockerignore
│   ├── .gitignore
│   ├── Dockerfile
│   ├── eslint.config.js
│   ├── index.html
│   ├── nginx.conf
│   ├── package.json
│   ├── README.md
│   ├── vite.config.js
│   ├── public/
│   │   └── samples/
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── marketing.css
│       ├── preflight-chrome.css
│       ├── utils.js
│       ├── assets/
│       │   └── fonts/
│       ├── components/
│       │   ├── LoadingIndicator.jsx
│       │   ├── Reveal.jsx
│       │   ├── ThemeIcon.jsx
│       │   ├── UserProfilePopover.jsx
│       │   ├── UserProfileTicket.jsx
│       │   ├── landing/
│       │   └── preflight/
│       ├── layouts/
│       │   ├── LandingLayout.jsx
│       │   └── PreflightLayout.jsx
│       ├── pages/
│       │   ├── DocsPage.jsx
│       │   ├── LandingPage.jsx
│       │   ├── LegalPage.jsx
│       │   ├── PricingPage.jsx
│       │   └── preflight/
│       └── pdf/
│           ├── branding.js
│           └── PreflightReport.jsx
├── docker-compose.yml
├── .gitignore
├── .env.flask.example
├── .env.postgres.example
├── .env.spring.example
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
├── eslint.config.js  # ESLint configuration
├── vite.config.js    # Vite configuration
├── public/samples/   # sample analysis assets
├── src/
│   ├── App.jsx       # main React app component
│   ├── main.jsx      # Vite React entry point
│   ├── index.css     # base styles
│   ├── marketing.css # landing page styles
│   ├── preflight-chrome.css # analyzer shell styles
│   ├── utils.js      # shared helpers
│   ├── components/   # reusable UI and drawer components
│   ├── layouts/      # landing and analyzer layouts
│   ├── pages/        # application pages
│   └── pdf/          # report rendering and branding
```

### Flask backend

```
backend-flask/
├── app.py            # Flask API entrypoint with internal auth
├── tasks.py          # RQ background job definitions
└── helpers/
  ├── credits.py    # user credit management
  └── ai/           # GitHub scanning, rubric, and LLM analysis helpers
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
    │   ├── utils/        # shared Spring utilities
    │   └── BackendSpringApplication.java
    └── main/resources/
      ├── application.properties
      ├── static/
      └── templates/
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
  - frontend dependencies are installed with `npm install`.
