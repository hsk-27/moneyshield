# MoneyShield

MoneyShield is a full-stack financial transaction monitoring and fraud-risk analysis platform. A Node.js 26 LTS backend owns transaction processing, ledger persistence, account balances, alerts, audit events, and PostgreSQL analytics. A stateless Python/FastAPI microservice performs specialized risk analysis — including three-color DFS money-mule cycle detection, statistical amount anomaly scoring, velocity checks, counterparty/IP heuristics, and scikit-learn `IsolationForest` evaluation — over an internal HTTP API.

> **Disclaimer:** Risk scores produced by MoneyShield are demonstration estimates intended for educational and prototyping purposes. They are not validated real-world fraud predictions and should not be used to make production financial decisions.

## Table of Contents

- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Features](#features)
- [Risk Scoring Methodology](#risk-scoring-methodology)
- [Data Model](#data-model)
- [Quick Start (Docker Compose)](#quick-start-docker-compose)
- [Local Development](#local-development)
- [Environment Configuration](#environment-configuration)
- [API Reference](#api-reference)
- [Scripts and Benchmarking](#scripts-and-benchmarking)
- [Verification and CI](#verification-and-ci)
- [Repository Layout](#repository-layout)
- [Limitations](#limitations)
- [License](#license)

## Architecture

All state mutations execute atomically inside PostgreSQL transactions owned by the Node.js backend via Prisma ORM. The Python/FastAPI risk service holds no database credentials and performs read-only scoring and graph analysis on request payloads.

```mermaid
flowchart LR
    UI["React + TypeScript + Vite\nTailwind CSS / Recharts\n(Nginx :5173)"] -->|"/api/*"| API["Node.js 26 LTS + Express 5\nPrisma ORM + Zod\n(:4000)"]
    API -->|"Transactions, CTEs &\nWindow Functions"| DB[("PostgreSQL 16\n(:5432)")]
    API -->|"Internal HTTP\n/analyze/*"| RISK["Python 3.12 + FastAPI\nPandas / NumPy / scikit-learn\n(:8000)"]
```

If the FastAPI risk service is temporarily unreachable, the Node.js backend degrades explicitly with a conservative fallback policy and marks `riskServiceStatus` as `FALLBACK` on the persisted transaction record rather than silently masking the outage.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS v4, Recharts, Lucide |
| Primary Backend | Node.js 26 LTS, Express 5, TypeScript, Prisma ORM 6, Zod |
| Database | PostgreSQL 16 |
| Risk Service | Python 3.12, FastAPI, Pydantic v2, Pandas, NumPy, scikit-learn |
| Infrastructure | Docker Compose, Nginx |

## Features

- **Transaction Processing & Ledger:** Persistent PostgreSQL ledger with atomic balance and held-balance updates, filtering, search, sorting, pagination, and CSV export.
- **Account Management:** Monitored account directory with opening balances, held-fund tracking, jurisdiction flags, watchlist toggles, and freeze/unfreeze controls.
- **Token-Bucket Rate Limiting:** Configurable in-memory token-bucket middleware protecting both general API traffic (`api-general`) and transaction writes (`transaction-writes`), emitting `X-RateLimit-*` and `Retry-After` headers.
- **Money-Mule Cycle Detection:** Explicit three-color DFS (`WHITE` / `GRAY` / `BLACK`) directed graph traversal identifying layering rings, pass-through retention ratios, and cycled volumes, rendered in an interactive SVG graph.
- **Explainable Risk Scoring:** Composite 0–100 score decomposed into weighted factors with per-factor evidence, contribution points, policy synergy floors, and human-readable narratives.
- **Alerts & Case Review:** Threshold-based alert generation with status workflow (`OPEN`, `ACKNOWLEDGED`, `ESCALATED`, `RESOLVED`, `DISMISSED`) and transaction review/hold transitions (`APPROVED`, `CLEARED`, `UNDER_REVIEW`, `HELD`, `BLOCKED`).
- **Audit Ledger:** Append-only `audit_events` table recording transaction creation, risk scoring, alert generation, holds, blocks, review decisions, and account updates.
- **SQL Analytics:** Direct PostgreSQL queries utilizing Common Table Expressions (`WITH`), rolling `ROWS BETWEEN` averages, `RANGE BETWEEN INTERVAL '1 hour' PRECEDING` velocity windows, `LAG`, `RANK`, `DENSE_RANK`, `NTILE(4)`, and `PERCENT_RANK`.
- **Scenario Simulation:** Six end-to-end simulation workflows (`normal`, `zscore_spike`, `velocity_burst`, `mule_ring`, `ip_anomaly`, `high_risk_destination`) processed through the full Node.js → FastAPI → PostgreSQL pipeline, plus an interactive token-bucket probe console.

## Risk Scoring Methodology

| Factor | Method | Weight |
| --- | --- | ---: |
| Money-Mule Cycle | Three-color DFS (`WHITE` / `GRAY` / `BLACK`) on the directed transaction graph | 22% |
| Amount Z-Score Anomaly | NumPy/Pandas Z-score with MAD fallback (excludes prior `BLOCKED` transactions from sender baseline) | 20% |
| Transaction Velocity | Rolling 5m / 1h / 24h outbound counts, volume, and unique-recipient fan-out | 18% |
| Destination Risk Profile | Jurisdiction tier, watchlist status, recipient account age, novelty, and 24h fan-in collector count | 15% |
| IP & Geolocation Anomaly | Unseen origin IP, VPN/proxy/TOR indicators, high-risk subnets, shared IP rings, and rapid country switches | 13% |
| Isolation Forest ML Signal | Cached scikit-learn `IsolationForest` fitted on reference transaction distributions (`n >= 15`) | 12% |

Composite scores are mapped to risk tiers and default policy actions:

| Score Range | Risk Level | Default Action |
| --- | --- | --- |
| `0.0 – 44.9` | `LOW` | `ALLOW` |
| `45.0 – 69.9` | `MEDIUM` | `REVIEW` (alert generated at `RISK_ALERT_THRESHOLD`, default `50`) |
| `70.0 – 84.9` | `HIGH` | `HOLD` (`RISK_HOLD_THRESHOLD`, default `70`) |
| `85.0 – 100.0` | `CRITICAL` | `HOLD` / `BLOCK` (`RISK_BLOCK_THRESHOLD`, default `90`) |

Compounding-risk policy floors escalate transactions that directly close a high-confidence money-mule cycle or exhibit simultaneous severe identity (`ip_anomaly >= 80`) and counterparty (`destination_risk >= 80`) signals.

## Data Model

Managed with Prisma ORM ([`backend/prisma/schema.prisma`](backend/prisma/schema.prisma)):

| Table | Purpose |
| --- | --- |
| `accounts` | Entity metadata, available/held balances, country, watchlist, jurisdiction flags, baseline risk, known IPs |
| `transactions` | Persistent transfer ledger, origin/destination metadata, risk score/level/action, review state |
| `risk_assessments` | Per-transaction scoring snapshot, model version, latency, detected cycles, graph metrics |
| `risk_factors` | Normalized weighted factor breakdown with raw score, contribution, severity, and JSON evidence |
| `alerts` | Suspicious transaction alert queue with lifecycle status and resolution notes |
| `audit_events` | Append-only event stream linked to transactions and accounts |

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build -d
```

Default endpoints (configurable via `.env`):

| Service | Default URL |
| --- | --- |
| Frontend Dashboard | `http://localhost:5173` |
| Backend Health API | `http://localhost:4000/api/health` |
| FastAPI OpenAPI Docs | `http://localhost:8000/docs` |
| PostgreSQL | `localhost:5432` (`moneyshield`) |

On startup, the backend container pushes the Prisma schema and seeds synthetic demo data when the database is empty (16 accounts, 57 transactions, 2 money-mule rings, velocity bursts, Z-score spikes, alerts, and audit events).

To reset the database to the initial seeded state:

```bash
docker exec moneyshield-backend npx tsx prisma/seed.ts
```

## Local Development

Prerequisites: Node.js 26 LTS, Python 3.12+, PostgreSQL 16 (or `docker compose up -d postgres`), and a populated root `.env` copied from `.env.example`.

1. **Risk analysis service:**
   ```bash
   cd risk-service
   python -m pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
2. **Primary backend:**
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma db push
   npm run prisma:seed
   npm run dev
   ```
   The backend loads `.env` from `backend/.env` if present, falling back to the repository root `.env`.
3. **Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Vite proxies `/api` requests to `http://localhost:4000`.

## Environment Configuration

All variables are defined in [`.env.example`](.env.example).

| Variable | Default | Scope | Description |
| --- | --- | --- | --- |
| `POSTGRES_USER` | `moneyshield` | Postgres / Compose | Database role name |
| `POSTGRES_PASSWORD` | `moneyshield_dev_pass` | Postgres / Compose | Development password (replace for non-local use) |
| `POSTGRES_DB` | `moneyshield` | Postgres / Compose | Database name |
| `POSTGRES_PORT` | `5432` | Compose | Host port mapped to container `5432` |
| `DATABASE_URL` | `postgresql://...@localhost:5432/moneyshield?schema=public` | Backend (local) | Prisma PostgreSQL connection URI |
| `PORT` | `4000` | Backend / Compose | Backend HTTP port |
| `NODE_ENV` | `development` | Backend | Runtime mode (`development`, `production`, `test`) |
| `CORS_ORIGIN` | `http://localhost:5173` | Backend | Comma-separated allowed browser origins |
| `RISK_SERVICE_URL` | `http://localhost:8000` | Backend (local) | Internal URL for FastAPI risk service |
| `RISK_SERVICE_TIMEOUT_MS` | `5000` | Backend | HTTP timeout for risk analysis requests |
| `RATE_LIMIT_CAPACITY` | `60` | Backend | Token-bucket capacity for general API routes |
| `RATE_LIMIT_REFILL_PER_SEC` | `2` | Backend | Refill rate for general API bucket |
| `TXN_RATE_LIMIT_CAPACITY` | `15` | Backend | Token-bucket capacity for transaction writes |
| `TXN_RATE_LIMIT_REFILL_PER_SEC` | `0.5` | Backend | Refill rate for transaction-write bucket |
| `RISK_ALERT_THRESHOLD` | `50` | Backend | Score threshold triggering alert creation |
| `RISK_HOLD_THRESHOLD` | `70` | Backend | Score threshold placing transfers on `HELD` |
| `RISK_BLOCK_THRESHOLD` | `90` | Backend | Score threshold blocking transfers (`BLOCKED`) |
| `RISK_PORT` | `8000` | Risk Service / Compose | FastAPI bind and host port |
| `RISK_LOG_LEVEL` | `info` | Risk Service | Uvicorn log level |
| `FRONTEND_PORT` | `5173` | Compose | Host port mapped to Nginx `80` |
| `VITE_API_BASE_URL` | `/api` | Frontend | API base path used by the React client |

## API Reference

### Node.js Backend (`/api`)

| Group | Method & Path | Description |
| --- | --- | --- |
| Health | `GET /health` | Service, PostgreSQL, and FastAPI connectivity status |
| Accounts | `GET /accounts` | List and search accounts with transaction/alert counts |
| Accounts | `POST /accounts` | Create a monitored account |
| Accounts | `GET /accounts/:id` | Account detail with recent ledger, alerts, and audit events |
| Accounts | `PATCH /accounts/:id` | Update status (`ACTIVE`/`FROZEN`/`UNDER_REVIEW`), watchlist, or balance |
| Transactions | `GET /transactions` | Filtered, sorted, paginated ledger query |
| Transactions | `POST /transactions` | Create, risk-score, persist, and audit a transfer (rate-limited) |
| Transactions | `GET /transactions/:id` | Full detail with risk factors, detected cycles, alerts, and audit trail |
| Transactions | `PATCH /transactions/:id/review` | Apply analyst review/hold decision with balance adjustments |
| Alerts | `GET /alerts` | Filterable alert queue sorted by risk score and recency |
| Alerts | `PATCH /alerts/:id` | Update alert lifecycle status with resolution note |
| Audit | `GET /audit` | Searchable, filterable append-only audit ledger |
| Analytics | `GET /analytics/overview` | KPIs, daily trends with 3-day rolling average, risk & channel breakdowns |
| Analytics | `GET /analytics/deep` | Histogram, hourly risk curve, velocity bursts, Z-score outliers, corridors |
| Risk | `GET /risk/model` | Proxy metadata from FastAPI risk service |
| Risk | `GET /risk/cycles` | Execute live three-color DFS cycle scan and return graph payload |
| Simulation | `POST /simulate/scenario` | Execute synthetic fraud or baseline scenario |
| Rate Limiter | `GET /simulate/rate-limit/status` | Inspect live token-bucket utilization |
| Rate Limiter | `POST /simulate/rate-limit/probe` | Consume one token from the `transaction-writes` bucket |
| Rate Limiter | `POST /simulate/rate-limit/reset` | Clear token-bucket counters |

### Python FastAPI Risk Service (Internal)

| Method & Path | Description |
| --- | --- |
| `GET /health` | Service health and read-only status |
| `GET /model/info` | Model version, weights, thresholds, and disclaimer |
| `POST /analyze/transaction` | Score a single transaction with explainable factors and cycle check |
| `POST /analyze/cycles` | Run standalone three-color DFS cycle detection over directed edges |
| `POST /analyze/batch` | Score a batch of transaction payloads |

## Scripts and Benchmarking

```bash
# Benchmark three-color DFS scaling and composite scoring latency
python scripts/benchmark.py
python scripts/benchmark.py --url http://localhost:8000 --runs 25

# Exploratory Pandas / NumPy / scikit-learn analysis
python scripts/analyze_demo_data.py --api http://localhost:4000/api
python scripts/analyze_demo_data.py --offline
```

## Verification and CI

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on pushes and pull requests targeting `main`:

- **Backend:** `npm ci`, `npx prisma generate`, `npm run typecheck`, `npm run build` (Node.js 26).
- **Frontend:** `npm ci`, `npm run typecheck`, `npm run build` (Node.js 26).
- **Risk Service:** Dependency install, `py_compile`, and a three-color DFS cycle-detection smoke test (Python 3.12).
- **Docker Compose:** `docker compose config --quiet`.

Equivalent local checks:

```bash
cd backend && npm run typecheck && npm run build
cd ../frontend && npm run typecheck && npm run build
cd .. && python -m py_compile risk-service/app/*.py scripts/*.py
docker compose config --quiet
```

## Repository Layout

```text
moneyshield/
├── backend/         # Node.js 26 LTS + Express 5 + TypeScript + Prisma + Zod
├── risk-service/    # Python 3.12 + FastAPI + Pydantic + Pandas/NumPy/scikit-learn
├── frontend/        # React 19 + TypeScript + Vite + Tailwind CSS v4 + Recharts
├── scripts/         # Benchmarking and exploratory analytics utilities
├── .github/         # GitHub Actions CI workflow
├── docker-compose.yml
├── .env.example
├── .gitattributes
├── .gitignore
└── LICENSE          # MIT
```

## Limitations

- Scoring heuristics, thresholds, and `IsolationForest` reference features are uncalibrated demonstration estimates — not trained on labeled production fraud data.
- Token-bucket rate limiting is stored in process memory per Node.js instance; multi-replica deployments require a shared store.
- Authentication, RBAC, and TLS termination are outside the scope of this prototype; deploy behind appropriate access controls and secrets management before exposing to untrusted networks.

## License

Licensed under the [MIT License](LICENSE).
