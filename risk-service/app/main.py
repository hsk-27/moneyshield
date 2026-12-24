"""MoneyShield internal FastAPI risk analysis service.

Read-only / stateless microservice invoked exclusively by the Node.js backend.
Does NOT modify transaction records, account balances, or PostgreSQL directly.
"""

from __future__ import annotations

import time
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .engine import MODEL_VERSION, analyze_transaction
from .graph_cycles import detect_mule_cycles
from .schemas import (
    AnalyzeTransactionRequest,
    AnalyzeTransactionResponse,
    BatchAnalyzeRequest,
    BatchAnalyzeResponse,
    CycleScanRequest,
    CycleScanResponse,
)

app = FastAPI(
    title="MoneyShield Risk Analysis Service",
    version="1.0.0",
    description=(
        "Internal stateless risk scoring service powered by FastAPI, Pandas, NumPy, "
        "scikit-learn, and three-color DFS cycle detection. Risk scores are demonstration "
        "estimates only, not validated real-world fraud predictions."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "moneyshield-risk-service",
        "model_version": MODEL_VERSION,
        "read_only": True,
        "is_demo_estimate": True,
    }


@app.get("/model/info")
def model_info() -> dict[str, Any]:
    return {
        "model_version": MODEL_VERSION,
        "is_demo_estimate": True,
        "disclaimer": "Risk scores are demonstration estimates, not validated real-world fraud predictions.",
        "algorithms": [
            {"name": "Money-Mule Cycle Detection", "method": "Three-color DFS (WHITE/GRAY/BLACK)", "weight": 0.22},
            {"name": "Amount Z-Score Anomaly", "method": "NumPy/Pandas Z-score + MAD fallback", "weight": 0.20},
            {"name": "Transaction Velocity", "method": "Rolling 5m / 1h / 24h count & fan-out burst", "weight": 0.18},
            {"name": "Destination Risk Scoring", "method": "Jurisdiction, watchlist, age & fan-in collector", "weight": 0.15},
            {"name": "IP & Geolocation Anomaly", "method": "Novelty, VPN/proxy, rapid country switch, shared IP", "weight": 0.13},
            {"name": "Isolation Forest Signal", "method": "scikit-learn IsolationForest (n>=15)", "weight": 0.12},
        ],
        "thresholds": {
            "LOW": "0 - 44.9",
            "MEDIUM": "45.0 - 69.9",
            "HIGH": "70.0 - 84.9",
            "CRITICAL": "85.0 - 100.0",
        },
    }


@app.post("/analyze/transaction", response_model=AnalyzeTransactionResponse)
def analyze_single_transaction(payload: AnalyzeTransactionRequest) -> AnalyzeTransactionResponse:
    return analyze_transaction(payload)


@app.post("/analyze/cycles", response_model=CycleScanResponse)
def scan_cycles(payload: CycleScanRequest) -> CycleScanResponse:
    started = time.perf_counter()
    cycles, stats = detect_mule_cycles(
        edges=payload.edges,
        max_cycle_length=payload.max_cycle_length,
        max_cycles=payload.max_cycles,
    )
    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
    return CycleScanResponse(
        cycles=cycles,
        stats=stats,
        analysis_latency_ms=latency_ms,
    )


@app.post("/analyze/batch", response_model=BatchAnalyzeResponse)
def analyze_batch(payload: BatchAnalyzeRequest) -> BatchAnalyzeResponse:
    started = time.perf_counter()
    results = [analyze_transaction(item) for item in payload.items]
    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)

    level_counts: dict[str, int] = {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0}
    for r in results:
        level_counts[r.risk_level] = level_counts.get(r.risk_level, 0) + 1

    avg_score = round(sum(r.overall_score for r in results) / len(results), 2) if results else 0.0
    return BatchAnalyzeResponse(
        results=results,
        summary={
            "count": len(results),
            "avg_score": avg_score,
            "level_counts": level_counts,
        },
        analysis_latency_ms=latency_ms,
    )
