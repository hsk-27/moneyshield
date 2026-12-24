"""Specialized fraud-risk detectors using NumPy, Pandas, and scikit-learn."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from .schemas import (
    AccountHistoryStats,
    DestinationProfile,
    DetectedCycle,
    RiskFactor,
    RiskLevel,
    TransactionInput,
)

HIGH_RISK_COUNTRIES = {"KP", "IR", "SY", "CU", "MM", "VG", "KY", "PA", "CY", "SC", "BZ"}
ELEVATED_RISK_COUNTRIES = {"NG", "RU", "BY", "AE", "TR", "HK", "SG", "MX"}


def severity_from_score(score: float) -> RiskLevel:
    if score >= 85:
        return "CRITICAL"
    if score >= 70:
        return "HIGH"
    if score >= 45:
        return "MEDIUM"
    return "LOW"


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_amount_zscore_factor(
    tx: TransactionInput,
    stats: AccountHistoryStats,
    global_amounts: list[float],
) -> tuple[RiskFactor, dict[str, Any]]:
    """Statistical anomaly detection using Z-score & robust MAD fallback (NumPy/Pandas)."""
    amount = float(tx.amount)
    hist = np.array([a for a in stats.historical_amounts if a > 0], dtype=float)
    glob = np.array([a for a in global_amounts if a > 0], dtype=float)

    account_mean = float(np.mean(hist)) if hist.size > 0 else None
    account_std = float(np.std(hist, ddof=1)) if hist.size >= 2 else 0.0
    account_median = float(np.median(hist)) if hist.size > 0 else None

    global_mean = float(np.mean(glob)) if glob.size > 0 else 1500.0
    global_std = float(np.std(glob, ddof=1)) if glob.size >= 2 else 2200.0

    # Account-level Z-score (when history exists)
    if hist.size >= 3 and account_std > 1e-6:
        account_z = (amount - float(account_mean)) / account_std
        z_source = "account_history"
    elif hist.size >= 3 and account_median and account_median > 0:
        # Constant historical amounts -> compare ratio deviation
        account_z = (amount - account_median) / max(account_median * 0.15, 50.0)
        z_source = "account_mad_fallback"
    else:
        account_z = None
        z_source = "global_peer_baseline"

    # Robust modified Z-score using MAD
    modified_z = None
    if hist.size >= 3 and account_median is not None:
        mad = float(np.median(np.abs(hist - account_median)))
        if mad > 1e-6:
            modified_z = 0.6745 * (amount - account_median) / mad

    global_z = (amount - global_mean) / max(global_std, 1.0)
    effective_z = account_z if account_z is not None else global_z

    # Map Z-score to 0..100 risk score
    if effective_z <= 1.0:
        raw_score = max(0.0, effective_z * 12.0)
    elif effective_z <= 2.0:
        raw_score = 12.0 + (effective_z - 1.0) * 23.0
    elif effective_z <= 3.0:
        raw_score = 35.0 + (effective_z - 2.0) * 30.0
    elif effective_z <= 5.0:
        raw_score = 65.0 + (effective_z - 3.0) * 15.0
    else:
        raw_score = min(100.0, 95.0 + (effective_z - 5.0) * 1.5)

    # Extra nudge for extreme absolute amounts even when account is new
    if amount >= 25000 and raw_score < 60:
        raw_score = max(raw_score, 62.0)
    elif amount >= 10000 and raw_score < 38:
        raw_score = max(raw_score, 38.0)

    raw_score = round(float(np.clip(raw_score, 0.0, 100.0)), 2)

    if effective_z >= 3.0:
        summary = (
            f"Amount ${amount:,.2f} is {effective_z:.2f} standard deviations above "
            f"{'account' if account_z is not None else 'peer'} baseline."
        )
    elif effective_z >= 2.0:
        summary = f"Amount ${amount:,.2f} is moderately elevated (Z-score {effective_z:.2f})."
    else:
        summary = f"Amount ${amount:,.2f} aligns with normal baseline (Z-score {effective_z:.2f})."

    evidence = {
        "amount": round(amount, 2),
        "account_zscore": round(account_z, 3) if account_z is not None else None,
        "modified_zscore": round(modified_z, 3) if modified_z is not None else None,
        "global_zscore": round(global_z, 3),
        "effective_zscore": round(effective_z, 3),
        "zscore_source": z_source,
        "account_sample_size": int(hist.size),
        "account_mean": round(account_mean, 2) if account_mean is not None else None,
        "account_std": round(account_std, 2),
        "global_mean": round(global_mean, 2),
        "global_std": round(global_std, 2),
    }

    weight = 0.20
    factor = RiskFactor(
        key="amount_zscore",
        label="Amount Z-Score Anomaly",
        category="Statistical",
        raw_score=raw_score,
        weight=weight,
        contribution=round(raw_score * weight, 2),
        severity=severity_from_score(raw_score),
        summary=summary,
        evidence=evidence,
    )
    return factor, evidence


def compute_velocity_factor(
    tx: TransactionInput,
    stats: AccountHistoryStats,
) -> tuple[RiskFactor, dict[str, Any]]:
    """Transaction velocity & structuring burst analysis across 5m, 1h, and 24h windows."""
    now = _ensure_utc(tx.timestamp)
    w_5m = now - timedelta(minutes=5)
    w_1h = now - timedelta(hours=1)
    w_24h = now - timedelta(hours=24)

    tx_5m = 1  # Include current transaction
    tx_1h = 1
    tx_24h = 1
    amt_1h = float(tx.amount)
    amt_24h = float(tx.amount)

    for ts, amt in zip(stats.recent_tx_timestamps_from, stats.recent_tx_amounts_from):
        ts_utc = _ensure_utc(ts)
        if ts_utc > now:
            continue
        if ts_utc >= w_24h:
            tx_24h += 1
            amt_24h += float(amt)
        if ts_utc >= w_1h:
            tx_1h += 1
            amt_1h += float(amt)
        if ts_utc >= w_5m:
            tx_5m += 1

    unique_recipients_24h = stats.recent_unique_recipients_24h + (1 if stats.is_new_destination else 0)

    score = 0.0
    if tx_5m >= 5:
        score += 48.0
    elif tx_5m >= 3:
        score += 28.0
    elif tx_5m == 2:
        score += 10.0

    if tx_1h >= 10:
        score += 35.0
    elif tx_1h >= 6:
        score += 22.0
    elif tx_1h >= 4:
        score += 12.0

    if tx_24h >= 20:
        score += 20.0
    elif tx_24h >= 12:
        score += 10.0

    if unique_recipients_24h >= 6:
        score += 20.0
    elif unique_recipients_24h >= 4:
        score += 10.0

    if amt_1h >= 25000:
        score += 18.0
    elif amt_1h >= 10000:
        score += 8.0

    raw_score = round(float(np.clip(score, 0.0, 100.0)), 2)

    if tx_5m >= 3 or tx_1h >= 6:
        summary = f"High burst velocity detected: {tx_5m} txns in 5m, {tx_1h} txns (${amt_1h:,.0f}) in 1h."
    elif tx_24h >= 10 or unique_recipients_24h >= 4:
        summary = f"Elevated 24h activity: {tx_24h} txns across {unique_recipients_24h} recipients."
    else:
        summary = f"Normal velocity: {tx_5m} txn(s) in 5m, {tx_1h} in 1h, {tx_24h} in 24h."

    evidence = {
        "tx_count_5m": tx_5m,
        "tx_count_1h": tx_1h,
        "tx_count_24h": tx_24h,
        "amount_1h": round(amt_1h, 2),
        "amount_24h": round(amt_24h, 2),
        "unique_recipients_24h": unique_recipients_24h,
    }

    weight = 0.18
    factor = RiskFactor(
        key="velocity",
        label="Transaction Velocity",
        category="Behavioral",
        raw_score=raw_score,
        weight=weight,
        contribution=round(raw_score * weight, 2),
        severity=severity_from_score(raw_score),
        summary=summary,
        evidence=evidence,
    )
    return factor, evidence


def compute_mule_cycle_factor(
    cycles: list[DetectedCycle],
) -> tuple[RiskFactor, dict[str, Any]]:
    """Convert three-color DFS cycle results into an explainable risk factor."""
    candidate_cycles = [c for c in cycles if c.involves_candidate]
    weight = 0.22

    if candidate_cycles:
        top = candidate_cycles[0]
        raw_score = max(top.risk_score, 78.0) if top.pass_through_ratio >= 0.65 else top.risk_score
        raw_score = round(min(100.0, raw_score), 2)
        path_str = " → ".join(top.nodes)
        summary = (
            f"Candidate transaction closes a {top.length}-hop money-mule cycle ({path_str}) "
            f"totaling ${top.total_amount:,.2f}."
        )
    elif cycles:
        # Graph has unrelated cycles elsewhere; mild contextual notice only
        raw_score = 18.0
        summary = f"No direct cycle formed by this transaction ({len(cycles)} background cycle(s) exist in graph)."
    else:
        raw_score = 0.0
        summary = "No directed money-mule cycles detected via three-color DFS."

    evidence = {
        "candidate_cycles_count": len(candidate_cycles),
        "total_graph_cycles_count": len(cycles),
        "top_cycle_id": candidate_cycles[0].cycle_id if candidate_cycles else None,
        "top_cycle_length": candidate_cycles[0].length if candidate_cycles else None,
        "top_cycle_path": candidate_cycles[0].nodes if candidate_cycles else [],
        "top_cycle_total_amount": candidate_cycles[0].total_amount if candidate_cycles else 0.0,
    }

    factor = RiskFactor(
        key="mule_cycle",
        label="Money-Mule Cycle (3-Color DFS)",
        category="Graph Network",
        raw_score=raw_score,
        weight=weight,
        contribution=round(raw_score * weight, 2),
        severity=severity_from_score(raw_score),
        summary=summary,
        evidence=evidence,
    )
    return factor, evidence


def compute_destination_risk_factor(
    tx: TransactionInput,
    dest: DestinationProfile,
    is_new_destination: bool,
) -> tuple[RiskFactor, dict[str, Any]]:
    """Score recipient risk using jurisdiction, watchlist, fan-in collector, and novelty signals."""
    country = (tx.destination_country or dest.country or "US").upper()
    score = dest.baseline_risk * 0.45

    reasons: list[str] = []
    if dest.is_watchlisted:
        score += 55.0
        reasons.append("watchlisted account")
    if dest.is_high_risk_jurisdiction or country in HIGH_RISK_COUNTRIES:
        score += 36.0
        reasons.append(f"high-risk jurisdiction ({country})")
    elif country in ELEVATED_RISK_COUNTRIES:
        score += 18.0
        reasons.append(f"elevated-risk corridor ({country})")

    if is_new_destination:
        score += 16.0
        reasons.append("first-time recipient for sender")

    if dest.account_age_days < 14:
        score += 22.0
        reasons.append(f"very new recipient account ({dest.account_age_days}d)")
    elif dest.account_age_days < 45:
        score += 10.0
        reasons.append(f"new recipient account ({dest.account_age_days}d)")

    if dest.unique_senders_24h >= 5:
        score += 22.0
        reasons.append(f"high fan-in collector ({dest.unique_senders_24h} unique senders/24h)")
    elif dest.unique_senders_24h >= 3:
        score += 10.0
        reasons.append(f"elevated fan-in ({dest.unique_senders_24h} unique senders/24h)")

    raw_score = round(float(np.clip(score, 0.0, 100.0)), 2)

    if reasons:
        summary = f"Destination risk drivers: {', '.join(reasons)}."
    else:
        summary = f"Established low-risk destination in {country} (age {dest.account_age_days}d)."

    evidence = {
        "destination_country": country,
        "is_watchlisted": dest.is_watchlisted,
        "is_high_risk_jurisdiction": dest.is_high_risk_jurisdiction or country in HIGH_RISK_COUNTRIES,
        "is_new_destination": is_new_destination,
        "account_age_days": dest.account_age_days,
        "unique_senders_24h": dest.unique_senders_24h,
        "baseline_risk": dest.baseline_risk,
    }

    weight = 0.15
    factor = RiskFactor(
        key="destination_risk",
        label="Destination Risk Profile",
        category="Counterparty",
        raw_score=raw_score,
        weight=weight,
        contribution=round(raw_score * weight, 2),
        severity=severity_from_score(raw_score),
        summary=summary,
        evidence=evidence,
    )
    return factor, evidence


def compute_ip_anomaly_factor(
    tx: TransactionInput,
    stats: AccountHistoryStats,
) -> tuple[RiskFactor, dict[str, Any]]:
    """Analyze IP novelty, VPN/proxy usage, country switching (impossible travel), and shared IP rings."""
    score = 0.0
    signals: list[str] = []

    ip_addr = tx.ip_address.strip()
    ip_country = tx.ip_country.upper()
    is_new_ip = len(stats.known_ips) > 0 and ip_addr not in stats.known_ips

    if tx.is_vpn_or_proxy:
        score += 38.0
        signals.append("VPN/proxy/TOR exit detected")

    # Datacenter / suspicious documentation-range proxy heuristic for realistic demo detection
    if ip_addr.startswith(("185.220.", "198.51.100.", "45.155.", "103.21.")):
        score += 22.0
        signals.append("high-risk anonymizer/datacenter subnet")

    if is_new_ip:
        score += 22.0
        signals.append(f"unseen IP address ({ip_addr})")

    if stats.shared_ip_accounts_count >= 3:
        score += 32.0
        signals.append(f"IP shared by {stats.shared_ip_accounts_count} sender accounts")
    elif stats.shared_ip_accounts_count == 2:
        score += 14.0
        signals.append("IP shared across 2 sender accounts")

    impossible_travel = False
    hours_since_last_ip: float | None = None
    if stats.last_ip_country and stats.last_ip_timestamp:
        prev_country = stats.last_ip_country.upper()
        delta = _ensure_utc(tx.timestamp) - _ensure_utc(stats.last_ip_timestamp)
        hours_since_last_ip = max(0.0, delta.total_seconds() / 3600.0)
        if prev_country != ip_country and hours_since_last_ip <= 4.0:
            impossible_travel = True
            score += 35.0
            signals.append(
                f"rapid geo switch {prev_country} → {ip_country} in {hours_since_last_ip:.1f}h"
            )
        elif prev_country != ip_country and hours_since_last_ip <= 24.0:
            score += 14.0
            signals.append(f"country change {prev_country} → {ip_country} within 24h")

    if ip_country in HIGH_RISK_COUNTRIES:
        score += 20.0
        signals.append(f"origin IP in high-risk jurisdiction ({ip_country})")

    raw_score = round(float(np.clip(score, 0.0, 100.0)), 2)

    if signals:
        summary = f"IP anomalies: {', '.join(signals)}."
    else:
        summary = f"Consistent origin IP {ip_addr} ({ip_country}) with no proxy indicators."

    evidence = {
        "ip_address": ip_addr,
        "ip_country": ip_country,
        "is_vpn_or_proxy": tx.is_vpn_or_proxy,
        "is_new_ip": is_new_ip,
        "shared_ip_accounts_count": stats.shared_ip_accounts_count,
        "previous_ip_country": stats.last_ip_country,
        "hours_since_last_ip": round(hours_since_last_ip, 2) if hours_since_last_ip is not None else None,
        "impossible_travel_flag": impossible_travel,
    }

    weight = 0.13
    factor = RiskFactor(
        key="ip_anomaly",
        label="IP & Geolocation Anomaly",
        category="Network Identity",
        raw_score=raw_score,
        weight=weight,
        contribution=round(raw_score * weight, 2),
        severity=severity_from_score(raw_score),
        summary=summary,
        evidence=evidence,
    )
    return factor, evidence


_IFOREST_CACHE: dict[tuple[int, float, float], tuple[IsolationForest, float]] = {}


def _get_or_fit_iforest(clean_global: list[float]) -> tuple[IsolationForest, float]:
    """Cache IsolationForest per distribution signature so per-txn scoring stays low-latency."""
    arr = np.array(clean_global, dtype=float)
    median_amt = float(np.median(arr))
    sig = (len(clean_global), round(float(np.mean(arr)), 1), round(float(np.std(arr)), 1))
    cached = _IFOREST_CACHE.get(sig)
    if cached is not None:
        return cached

    df = pd.DataFrame({"amount": arr})
    df["log_amount"] = np.log1p(df["amount"])
    rng = np.random.default_rng(42)
    df["amount_ratio"] = df["amount"] / max(median_amt, 1.0)
    df["velocity_1h"] = np.clip(rng.poisson(lam=1.8, size=len(df)), 1, 8).astype(float)

    features = df[["log_amount", "amount_ratio", "velocity_1h"]].to_numpy()
    model = IsolationForest(
        n_estimators=100,
        contamination=0.1,
        random_state=42,
    )
    model.fit(features)
    if len(_IFOREST_CACHE) > 8:
        _IFOREST_CACHE.clear()
    _IFOREST_CACHE[sig] = (model, median_amt)
    return model, median_amt


def compute_isolation_forest_factor(
    tx: TransactionInput,
    stats: AccountHistoryStats,
    global_amounts: list[float],
    velocity_evidence: dict[str, Any],
    zscore_evidence: dict[str, Any],
) -> RiskFactor:
    """Auxiliary anomaly score powered by scikit-learn IsolationForest and Pandas DataFrame."""
    weight = 0.12
    clean_global = [float(a) for a in global_amounts if a > 0]

    if len(clean_global) >= 15:
        model, median_amt = _get_or_fit_iforest(clean_global)

        candidate_ratio = float(tx.amount) / max(median_amt, 1.0)
        candidate_vec = np.array(
            [[np.log1p(float(tx.amount)), candidate_ratio, float(velocity_evidence["tx_count_1h"])]]
        )
        decision = float(model.decision_function(candidate_vec)[0])  # Lower = more anomalous
        is_outlier = bool(model.predict(candidate_vec)[0] == -1)

        # Normalize decision_function (~[-0.35, +0.20]) into 0..100 risk score
        raw_score = float(np.clip((0.18 - decision) / 0.45 * 100.0, 0.0, 100.0))
        raw_score = round(raw_score, 2)
        method = "isolation_forest"
        summary = (
            f"IsolationForest flagged transaction as {'anomalous' if is_outlier else 'in-distribution'} "
            f"(decision score {decision:.3f}, peer n={len(clean_global)})."
        )
        evidence = {
            "method": method,
            "is_outlier": is_outlier,
            "decision_score": round(decision, 4),
            "training_samples": len(clean_global),
            "amount_vs_median_ratio": round(candidate_ratio, 2),
        }
    else:
        z_abs = abs(float(zscore_evidence.get("effective_zscore") or 0.0))
        raw_score = round(float(np.clip(z_abs * 18.0 + (15.0 if stats.is_new_destination else 0.0), 0.0, 100.0)), 2)
        method = "percentile_fallback"
        summary = (
            f"Insufficient global history (n={len(clean_global)} < 15) for IsolationForest; "
            f"using statistical fallback estimate."
        )
        evidence = {
            "method": method,
            "is_outlier": raw_score >= 65.0,
            "training_samples": len(clean_global),
            "note": "Needs >= 15 historical transactions for IsolationForest fitting.",
        }

    return RiskFactor(
        key="ml_isolation_forest",
        label="Isolation Forest ML Signal",
        category="Machine Learning",
        raw_score=raw_score,
        weight=weight,
        contribution=round(raw_score * weight, 2),
        severity=severity_from_score(raw_score),
        summary=summary,
        evidence=evidence,
    )
