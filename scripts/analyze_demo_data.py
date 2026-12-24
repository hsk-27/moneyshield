"""Exploratory analytics script using Pandas, NumPy, and scikit-learn.

Usage:
    python scripts/analyze_demo_data.py                # Queries live Node.js API (http://localhost:4000/api)
    python scripts/analyze_demo_data.py --offline      # Runs on generated synthetic demo dataset
"""

from __future__ import annotations

import argparse
import json
import urllib.request

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest


def fetch_live_transactions(api_base: str) -> pd.DataFrame:
    url = f"{api_base.rstrip('/')}/transactions?pageSize=100"
    with urllib.request.urlopen(url, timeout=8) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    rows = []
    for t in data.get("items", []):
        rows.append(
            {
                "reference": t["reference"],
                "from_code": t["fromAccount"]["code"],
                "to_code": t["toAccount"]["code"],
                "amount": float(t["amount"]),
                "channel": t["channel"],
                "risk_score": float(t["riskScore"]),
                "risk_level": t["riskLevel"],
                "status": t["status"],
                "is_vpn": int(bool(t["isVpnOrProxy"])),
                "dest_country": t["destinationCountry"],
            }
        )
    return pd.DataFrame(rows)


def generate_offline_demo() -> pd.DataFrame:
    rng = np.random.default_rng(42)
    normal_n = 50
    anom_n = 10
    amounts = np.concatenate([rng.lognormal(mean=6.9, sigma=0.65, size=normal_n), rng.uniform(12000, 32000, size=anom_n)])
    scores = np.concatenate([rng.uniform(8, 32, size=normal_n), rng.uniform(68, 96, size=anom_n)])
    is_vpn = np.concatenate([rng.choice([0, 1], p=[0.95, 0.05], size=normal_n), rng.choice([0, 1], p=[0.2, 0.8], size=anom_n)])
    channels = rng.choice(["ACH", "CARD", "WIRE", "INSTANT", "CRYPTO_BRIDGE"], size=normal_n + anom_n)
    countries = np.concatenate([rng.choice(["US", "CA", "GB", "DE"], size=normal_n), rng.choice(["PA", "KY", "VG", "BZ", "SC"], size=anom_n)])

    return pd.DataFrame(
        {
            "reference": [f"DEMO-{1000 + i}" for i in range(normal_n + anom_n)],
            "amount": np.round(amounts, 2),
            "channel": channels,
            "risk_score": np.round(scores, 1),
            "risk_level": ["CRITICAL" if s >= 85 else "HIGH" if s >= 70 else "MEDIUM" if s >= 45 else "LOW" for s in scores],
            "is_vpn": is_vpn,
            "dest_country": countries,
        }
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="MoneyShield Pandas/NumPy/scikit-learn analytics")
    parser.add_argument("--api", type=str, default="http://localhost:4000/api")
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()

    if args.offline:
        df = generate_offline_demo()
        source = "Offline synthetic demo data"
    else:
        try:
            df = fetch_live_transactions(args.api)
            source = f"Live API ({args.api})"
        except Exception as exc:
            print(f"[warn] Live API unreachable ({exc}); falling back to --offline demo data.")
            df = generate_offline_demo()
            source = "Offline synthetic fallback"

    if df.empty:
        print("No transactions available for analysis.")
        return

    print(f"=== MoneyShield Analytics Report ({source}) ===")
    print(f"Records analyzed: {len(df)}\n")

    # Amount statistics + Z-scores
    mean_amt = float(df["amount"].mean())
    std_amt = float(df["amount"].std(ddof=1)) or 1.0
    df["amount_zscore"] = (df["amount"] - mean_amt) / std_amt
    df["log_amount"] = np.log1p(df["amount"])

    # IsolationForest anomaly detection
    model = IsolationForest(n_estimators=100, contamination=0.15, random_state=42)
    features = df[["log_amount", "risk_score", "is_vpn"]].to_numpy()
    df["iforest_outlier"] = model.fit_predict(features) == -1

    print("1) Risk Tier Distribution")
    print(df["risk_level"].value_counts().to_string())

    print("\n2) Amount & Risk Summary by Channel")
    print(
        df.groupby("channel")
        .agg(tx_count=("amount", "count"), total_volume=("amount", "sum"), avg_risk=("risk_score", "mean"))
        .round(2)
        .sort_values("avg_risk", ascending=False)
        .to_string()
    )

    print(f"\n3) Global Amount Mean=${mean_amt:,.2f}, Std=${std_amt:,.2f}")
    print("   Top 5 Amount Z-Score Outliers:")
    top_z = df.sort_values("amount_zscore", ascending=False).head(5)
    print(top_z[["reference", "amount", "amount_zscore", "risk_score", "dest_country", "iforest_outlier"]].round(2).to_string(index=False))

    print(f"\n4) IsolationForest Outliers Flagged: {int(df['iforest_outlier'].sum())} / {len(df)}")
    print("   Disclaimer: Demonstration analytics only — not validated real-world fraud predictions.")


if __name__ == "__main__":
    main()
