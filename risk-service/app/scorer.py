"""Combined risk score computation and explainable narrative generator."""

from __future__ import annotations

from .detectors import severity_from_score
from .schemas import DetectedCycle, RecommendedAction, RiskFactor, RiskLevel


def combine_risk_factors(
    factors: list[RiskFactor],
    cycles: list[DetectedCycle],
) -> tuple[float, RiskLevel, RecommendedAction, str]:
    """Aggregate weighted factors with policy floors for high-confidence structural anomalies."""
    weighted_total = sum(f.contribution for f in factors)

    candidate_cycles = [c for c in cycles if c.involves_candidate]
    mule_factor = next((f for f in factors if f.key == "mule_cycle"), None)
    z_factor = next((f for f in factors if f.key == "amount_zscore"), None)
    vel_factor = next((f for f in factors if f.key == "velocity"), None)
    ip_factor = next((f for f in factors if f.key == "ip_anomaly"), None)
    dest_factor = next((f for f in factors if f.key == "destination_risk"), None)

    # Policy synergy: compounding anomalies escalate faster than isolated minor flags
    high_factors = [f for f in factors if f.raw_score >= 60]
    synergy_bonus = 0.0
    if len(high_factors) >= 3:
        synergy_bonus = 12.0
    elif len(high_factors) == 2:
        synergy_bonus = 6.0

    score = weighted_total + synergy_bonus

    # Direct money-mule cycle floor
    if candidate_cycles and mule_factor and mule_factor.raw_score >= 70:
        score = max(score, 74.0)

    # Extreme compound spike (Z-score + IP/Destination)
    if (
        z_factor
        and z_factor.raw_score >= 80
        and ((ip_factor and ip_factor.raw_score >= 60) or (dest_factor and dest_factor.raw_score >= 60))
    ):
        score = max(score, 76.0)

    # Compound identity + counterparty risk floor (e.g., TOR/geo-hop to watchlisted offshore account)
    if (
        ip_factor
        and ip_factor.raw_score >= 80
        and dest_factor
        and dest_factor.raw_score >= 80
    ):
        score = max(score, 78.0)

    # Rapid velocity structuring + new destination
    if vel_factor and vel_factor.raw_score >= 75 and dest_factor and dest_factor.raw_score >= 45:
        score = max(score, 68.0)

    overall_score = round(min(100.0, max(0.0, score)), 2)
    risk_level = severity_from_score(overall_score)

    if overall_score >= 90:
        action: RecommendedAction = "BLOCK"
    elif overall_score >= 70:
        action = "HOLD"
    elif overall_score >= 50:
        action = "REVIEW"
    else:
        action = "ALLOW"

    top_contributors = sorted(factors, key=lambda f: f.contribution, reverse=True)
    elevated = [f for f in top_contributors if f.raw_score >= 35][:3]

    if elevated:
        names = ", ".join(f"{f.label} ({f.raw_score:.0f}/100)" for f in elevated)
        summary = (
            f"Risk score {overall_score:.1f}/100 ({risk_level}) — recommended action: {action}. "
            f"Primary drivers: {names}."
        )
    else:
        summary = (
            f"Risk score {overall_score:.1f}/100 ({risk_level}) — transaction appears consistent with "
            f"normal historical patterns. Recommended action: {action}."
        )

    return overall_score, risk_level, action, summary
