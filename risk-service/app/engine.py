"""Orchestrates specialized MoneyShield risk detectors into a single structured response."""

from __future__ import annotations

import time

from .detectors import (
    compute_amount_zscore_factor,
    compute_destination_risk_factor,
    compute_ip_anomaly_factor,
    compute_isolation_forest_factor,
    compute_mule_cycle_factor,
    compute_velocity_factor,
)
from .graph_cycles import detect_mule_cycles
from .schemas import AnalyzeTransactionRequest, AnalyzeTransactionResponse, HistoricalEdge
from .scorer import combine_risk_factors

MODEL_VERSION = "moneyshield-risk-v1.0"


def analyze_transaction(req: AnalyzeTransactionRequest) -> AnalyzeTransactionResponse:
    started = time.perf_counter()

    tx = req.transaction
    candidate_edge_id = tx.id or "CANDIDATE_TX"
    candidate_edge = HistoricalEdge(
        id=candidate_edge_id,
        from_account_id=tx.from_account_id,
        to_account_id=tx.to_account_id,
        amount=tx.amount,
        timestamp=tx.timestamp,
        ip_address=tx.ip_address,
        ip_country=tx.ip_country,
        destination_country=tx.destination_country,
    )

    # Combine historical edges with the candidate transaction edge without mutating external state
    graph_edges = list(req.graph_edges) + [candidate_edge]
    cycles, graph_stats = detect_mule_cycles(
        edges=graph_edges,
        candidate_edge_id=candidate_edge_id,
        max_cycle_length=6,
        max_cycles=20,
    )

    z_factor, z_evidence = compute_amount_zscore_factor(tx, req.account_stats, req.global_amounts)
    vel_factor, vel_evidence = compute_velocity_factor(tx, req.account_stats)
    mule_factor, _ = compute_mule_cycle_factor(cycles)
    dest_factor, _ = compute_destination_risk_factor(
        tx, req.destination_profile, req.account_stats.is_new_destination
    )
    ip_factor, _ = compute_ip_anomaly_factor(tx, req.account_stats)
    ml_factor = compute_isolation_forest_factor(
        tx, req.account_stats, req.global_amounts, vel_evidence, z_evidence
    )

    factors = [
        mule_factor,
        z_factor,
        vel_factor,
        dest_factor,
        ip_factor,
        ml_factor,
    ]
    overall_score, risk_level, recommended_action, summary = combine_risk_factors(factors, cycles)
    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)

    return AnalyzeTransactionResponse(
        overall_score=overall_score,
        risk_level=risk_level,
        recommended_action=recommended_action,
        summary=summary,
        factors=factors,
        detected_cycles=cycles,
        metrics={
            "graph_stats": graph_stats,
            "weighted_raw_sum": round(sum(f.contribution for f in factors), 2),
            "amount_zscore": z_evidence.get("effective_zscore"),
            "tx_count_5m": vel_evidence.get("tx_count_5m"),
            "tx_count_1h": vel_evidence.get("tx_count_1h"),
            "candidate_cycle_hits": sum(1 for c in cycles if c.involves_candidate),
        },
        analysis_latency_ms=latency_ms,
        model_version=MODEL_VERSION,
    )
