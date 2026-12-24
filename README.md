# MoneyShield

**MoneyShield** is a full-stack financial transaction monitoring and fraud-risk analysis application built with Node.js 26 LTS, Express, Prisma, PostgreSQL, Python/FastAPI, and React.

> **Disclaimer:** Risk scores produced by MoneyShield are demonstration estimates only, not validated real-world fraud predictions.

## Architecture

Node.js owns all transaction processing, balance and hold updates, alert generation, audit events, and PostgreSQL writes. The Python/FastAPI risk service is stateless and read-only — it receives analysis payloads over an internal HTTP API and returns structured, explainable risk scores.

```mermaid
flowchart LR
    UI["React + Vite + Tailwind\n(Nginx / :5173)"] -->|"/api/*"| API["Node.js 26 + Express 5\nPrisma + Zod (:4000)"]
    API -->|"Atomic SQL / CTEs\n& Window Functions"| DB[("PostgreSQL 16\n(:5432)")]
    API -->|"Internal HTTP\n/analyze/*"| RISK["Python + FastAPI\nPandas / NumPy / sklearn (:8000)"]
```

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide |
| Primary Backend | Node.js 26 LTS, Express 5, TypeScript, Prisma ORM, Zod |
| Database | PostgreSQL 16 |
| Risk Analysis Service | Python 3.12, FastAPI, Pydantic v2, Pandas, NumPy, scikit-learn |
| Infrastructure | Docker Compose, Nginx |

## Key Features

- **Transaction Ledger & Review:** Create, filter, sort, paginate, export CSV, inspect explainable risk factors, and manage hold/review/approve/block transitions.
- **Account Management:** Monitor balances, held funds, counterparty risk profiles, watchlist flags, and freeze/unfreeze controls.
- **Token-Bucket Rate Limiting:** Configurable `api-general` and `transaction-writes` buckets with `X-RateLimit-*` headers, `Retry-After`, and a live burst probe console.
- **Money-Mule Cycle Detection:** Directed graph traversal using explicit three-color DFS (`WHITE` / `GRAY` / `BLACK`) with pass-through ratio analysis and interactive SVG visualization.
- **Composite Explainable Scoring:** Weighted risk score (0–100) with policy synergy floors and human-readable narratives across 6 factors.
- **Alerts & Audit Ledger:** Auto-generated alerts above policy threshold and an append-only audit log of significant transaction and review events.
- **PostgreSQL SQL Analytics:** Common Table Expressions (`WITH`) and window functions (`AVG() OVER`, `SUM() OVER`, `RANGE BETWEEN INTERVAL '1 hour' PRECEDING`, `LAG`, `RANK`, `DENSE_RANK`, `NTILE`, `PERCENT_RANK`).
- **Scenario Simulator:** Trigger synthetic normal, Z-score outlier, velocity structuring, money-mule 3-cycle, IP/geo anomaly, and watchlisted destination scenarios end-to-end.

### Risk Scoring Factors

| Factor | Method | Weight |
| --- | --- | ---: |
| Money-Mule Cycle | Three-color DFS (`WHITE`/`GRAY`/`BLACK`) | 22% |
| Amount Z-Score Anomaly | NumPy/Pandas Z-score (+ MAD fallback; excludes `BLOCKED` history) | 20% |
| Transaction Velocity | Rolling 5m / 1h / 24h count, volume & fan-out | 18% |
| Destination Risk Profile | Jurisdiction, watchlist, account age & fan-in collector | 15% |
| IP & Geolocation Anomaly | Unseen IP, VPN/proxy/TOR, rapid geo switch, shared IP | 13% |
| Isolation Forest ML Signal | Cached scikit-learn `IsolationForest` (`n >= 15`) | 12% |

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

Default ports (override `FRONTEND_PORT`, `PORT`, `RISK_PORT`, and `POSTGRES_PORT` in `.env` if any port is already occupied on your host):

- **Frontend Dashboard:** `http://localhost:${FRONTEND_PORT}` (default `http://localhost:5173`)
- **Backend API Health:** `http://localhost:${PORT}/api/health` (default `http://localhost:4000/api/health`)
- **FastAPI Risk Docs:** `http://localhost:${RISK_PORT}/docs` (default `http://localhost:8000/docs`)
- **PostgreSQL:** `localhost:${POSTGRES_PORT}` (default `5432`, db/user: `moneyshield`)

The backend container automatically pushes the Prisma schema and seeds synthetic demo data if the database is empty. To reset to clean seeded demo data at any time:

```bash
docker exec moneyshield-backend npx tsx prisma/seed.ts
```

## Local Development

1. Start PostgreSQL (for example `docker compose up postgres`) and update `DATABASE_URL` in `.env`.
2. Start the Python FastAPI risk service:
   ```bash
   cd risk-service
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
3. Push schema, seed demo data, and start the Node.js backend:
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma db push
   npm run prisma:seed
   npm run dev
   ```
4. Start the React frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## API Overview

**Node.js Backend (`/api`)**

| Group | Endpoints |
| --- | --- |
| Health | `GET /health` |
| Accounts | `GET /accounts`, `POST /accounts`, `GET /accounts/:id`, `PATCH /accounts/:id` |
| Transactions | `GET /transactions`, `POST /transactions`, `GET /transactions/:id`, `PATCH /transactions/:id/review` |
| Alerts | `GET /alerts`, `PATCH /alerts/:id` |
| Audit | `GET /audit` |
| Analytics | `GET /analytics/overview`, `GET /analytics/deep` |
| Risk | `GET /risk/model`, `GET /risk/cycles` |
| Simulator & Rate Limits | `POST /simulate/scenario`, `GET /simulate/rate-limit/status`, `POST /simulate/rate-limit/probe`, `POST /simulate/rate-limit/reset` |

**Python FastAPI Risk Service (internal, read-only)**

- `GET /health`, `GET /model/info`
- `POST /analyze/transaction`, `POST /analyze/cycles`, `POST /analyze/batch`

## Scripts

```bash
# Benchmark 3-color DFS scaling & composite scoring latency
python scripts/benchmark.py
python scripts/benchmark.py --url http://localhost:8000 --runs 50

# Exploratory Pandas/NumPy/scikit-learn analytics
python scripts/analyze_demo_data.py
python scripts/analyze_demo_data.py --offline
```

## Project Structure

```text
moneyshield/
├── backend/         # Node.js 26 + Express + TypeScript + Prisma + Zod
├── risk-service/    # Python + FastAPI + Pydantic + Pandas/NumPy/scikit-learn
├── frontend/        # React 19 + TypeScript + Vite + Tailwind CSS v4
├── scripts/         # Benchmarking & exploratory analytics scripts
├── .github/         # GitHub Actions CI workflow
├── docker-compose.yml
├── .env.example
└── LICENSE          # MIT
```

## Verification Checks

```bash
# Backend typecheck & build
cd backend && npm run typecheck && npm run build

# Frontend typecheck & build
cd frontend && npm run typecheck && npm run build

# Python syntax check
python -m py_compile risk-service/app/*.py scripts/*.py

# Validate Docker Compose configuration
docker compose config --quiet
```

## License

Released under the [MIT License](LICENSE).
