# MoneyShield

**MoneyShield** is a full-stack financial transaction monitoring and fraud-risk analysis application.

> **Disclaimer:** Risk scores produced by MoneyShield are demonstration estimates only, not validated real-world fraud predictions.

## Architecture

- **Frontend (`frontend/`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts
- **Primary Backend (`backend/`)**: Node.js 26 LTS, Express 5, TypeScript, Prisma ORM, Zod
- **Database**: PostgreSQL 16 (owned exclusively by the Node.js backend)
- **Risk Analysis Service (`risk-service/`)**: Python, FastAPI, Pydantic, Pandas, NumPy, scikit-learn (read-only stateless microservice)
- **Scripts (`scripts/`)**: Benchmarking and exploratory analytics scripts

Node.js owns all transaction processing, balance updates, holds, alerts, audit events, and PostgreSQL writes. The Python FastAPI service only receives analysis payloads over an internal HTTP API and returns structured explainable risk assessments.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

- Frontend Dashboard: http://localhost:5173
- Backend API: http://localhost:4000/api/health
- FastAPI Risk Service Docs: http://localhost:8000/docs
- PostgreSQL: `localhost:5432` (db/user: `moneyshield`)

The backend container automatically pushes the Prisma schema and seeds synthetic demo data if the database is empty.

## Local Development

1. Start PostgreSQL (via `docker compose up postgres` or local PostgreSQL) and set `DATABASE_URL` in `.env`.
2. Start the Python FastAPI risk service:
   ```bash
   cd risk-service
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
3. Push schema, seed data, and start the Node.js backend:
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

## Scripts

```bash
# Benchmark 3-color DFS scaling & composite scoring latency
python scripts/benchmark.py
python scripts/benchmark.py --url http://localhost:8000 --runs 50

# Exploratory Pandas/NumPy/scikit-learn analytics
python scripts/analyze_demo_data.py
python scripts/analyze_demo_data.py --offline
```

## Key Features Implemented

- Transaction creation, filtering, sorting, pagination, CSV export, and scenario simulation
- Account management (balances, held funds, watchlist, freeze/unfreeze)
- Token-bucket rate limiting (`api-general` & `transaction-writes`) with live probe console
- Money-mule cycle detection via explicit three-color DFS (`WHITE` / `GRAY` / `BLACK`)
- Statistical anomaly detection using amount Z-scores (+ MAD fallback) & scikit-learn `IsolationForest`
- Transaction velocity analysis (5m / 1h / 24h windows & fan-out)
- Destination risk profiling (jurisdiction, watchlist, account age, fan-in collector)
- IP anomaly analysis (VPN/proxy/TOR, unseen IP, rapid geo switching, shared IP rings)
- Combined explainable risk score with weighted factor breakdown & human-readable narrative
- Suspicious transaction alerts, review/hold-status management, and append-only audit ledger
- SQL analytics using PostgreSQL CTEs (`WITH`) and window functions (`LAG`, `AVG() OVER`, `RANGE BETWEEN`, `RANK`, `DENSE_RANK`, `NTILE`, `PERCENT_RANK`)
