"""Benchmark script for MoneyShield risk analysis engine.

Usage:
    python scripts/benchmark.py               # In-process benchmark (no server needed)
    python scripts/benchmark.py --url http://localhost:8000 --runs 50
"""

from __future__ import annotations

import argparse
import statistics
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "risk-service"))

from app.engine import analyze_transaction  # noqa: E402
from app.graph_cycles import detect_mule_cycles  # noqa: E402
from app.schemas import (  # noqa: E402
    AccountHistoryStats,
    AnalyzeTransactionRequest,
    DestinationProfile,
    HistoricalEdge,
    TransactionInput,
)


def make_synthetic_graph(num_nodes: int, num_edges: int, inject_cycles: int = 3) -> list[HistoricalEdge]:
    now = datetime.now(timezone.utc)
    edges: list[HistoricalEdge] = []

    # Inject explicit 3-node mule rings
    for c in range(inject_cycles):
        base = c * 3
        if base + 2 >= num_nodes:
            break
        ring = [f"ACC-{base}", f"ACC-{base + 1}", f"ACC-{base + 2}"]
        for i in range(3):
            edges.append(
                HistoricalEdge(
                    id=f"RING-{c}-{i}",
                    from_account_id=ring[i],
                    to_account_id=ring[(i + 1) % 3],
                    amount=10000.0 - i * 120.0,
                    timestamp=now - timedelta(minutes=30 - i * 5),
                )
            )

    # Add forward-oriented background traffic
    for i in range(num_edges):
        u = i % max(1, num_nodes - 1)
        v = min(num_nodes - 1, u + 1 + (i % 5))
        if u == v:
            continue
        edges.append(
            HistoricalEdge(
                id=f"BG-{i}",
                from_account_id=f"ACC-{u}",
                to_account_id=f"ACC-{v}",
                amount=float(150 + (i * 73) % 4500),
                timestamp=now - timedelta(hours=i % 72),
            )
        )
    return edges


def build_sample_request(edges: list[HistoricalEdge]) -> AnalyzeTransactionRequest:
    now = datetime.now(timezone.utc)
    return AnalyzeTransactionRequest(
        transaction=TransactionInput(
            id="BENCH-CANDIDATE",
            from_account_id="ACC-2",
            to_account_id="ACC-0",
            amount=9750.0,
            currency="USD",
            channel="WIRE",
            ip_address="185.220.101.4",
            ip_country="PA",
            is_vpn_or_proxy=True,
            destination_country="US",
            timestamp=now,
        ),
        account_stats=AccountHistoryStats(
            account_id="ACC-2",
            historical_amounts=[210, 450, 380, 620, 510, 290, 480, 720, 390, 440],
            recent_tx_timestamps_from=[now - timedelta(minutes=4), now - timedelta(minutes=22)],
            recent_tx_amounts_from=[2400.0, 1850.0],
            recent_unique_recipients_24h=3,
            known_ips=["203.0.113.10"],
            last_ip="203.0.113.10",
            last_ip_country="US",
            last_ip_timestamp=now - timedelta(hours=1.5),
            shared_ip_accounts_count=3,
            is_new_destination=True,
        ),
        destination_profile=DestinationProfile(
            account_id="ACC-0",
            country="US",
            is_high_risk_jurisdiction=False,
            is_watchlisted=False,
            prior_inbound_count=4,
            unique_senders_24h=3,
            account_age_days=22,
            baseline_risk=25.0,
        ),
        graph_edges=edges,
        global_amounts=[float(120 + (i * 193) % 3800) for i in range(60)],
    )


def percentile(values: list[float], pct: float) -> float:
    ordered = sorted(values)
    idx = min(len(ordered) - 1, int(round((pct / 100.0) * (len(ordered) - 1))))
    return ordered[idx]


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark MoneyShield risk scoring & 3-color DFS")
    parser.add_argument("--runs", type=int, default=25, help="Iterations for single-transaction scoring")
    parser.add_argument("--url", type=str, default=None, help="Optional FastAPI base URL for HTTP benchmarking")
    args = parser.parse_args()

    print("=== MoneyShield Risk Engine Benchmark ===")
    print("Disclaimer: Risk scores are demonstration estimates, not validated fraud predictions.\n")

    # 1. Three-color DFS scaling benchmark
    print("1) Three-Color DFS Cycle Detection Scaling")
    print(f"{'Nodes':>8} {'Edges':>8} {'Cycles':>8} {'Steps':>10} {'Latency (ms)':>14}")
    for n_nodes, n_edges in [(20, 45), (50, 120), (100, 260), (200, 520)]:
        edges = make_synthetic_graph(n_nodes, n_edges, inject_cycles=3)
        t0 = time.perf_counter()
        cycles, stats = detect_mule_cycles(edges, max_cycle_length=6, max_cycles=25)
        ms = (time.perf_counter() - t0) * 1000.0
        print(f"{n_nodes:>8} {len(edges):>8} {len(cycles):>8} {stats['traversal_steps']:>10} {ms:>13.2f}")

    # 2. Full composite risk scoring latency
    print(f"\n2) Full Composite Transaction Scoring ({args.runs} runs)")
    sample_req = build_sample_request(make_synthetic_graph(30, 80, inject_cycles=2))
    latencies: list[float] = []

    if args.url:
        import urllib.request

        payload = sample_req.model_dump_json().encode("utf-8")
        endpoint = f"{args.url.rstrip('/')}/analyze/transaction"
        for _ in range(args.runs):
            req = urllib.request.Request(
                endpoint,
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            t0 = time.perf_counter()
            with urllib.request.urlopen(req, timeout=10) as resp:
                resp.read()
            latencies.append((time.perf_counter() - t0) * 1000.0)
        mode = f"HTTP ({endpoint})"
    else:
        last_res = None
        for _ in range(args.runs):
            t0 = time.perf_counter()
            last_res = analyze_transaction(sample_req)
            latencies.append((time.perf_counter() - t0) * 1000.0)
        mode = "In-Process Python"
        if last_res:
            print(f"   Sample score: {last_res.overall_score}/100 ({last_res.risk_level}) — {last_res.recommended_action}")

    print(f"   Mode:        {mode}")
    print(f"   Mean:        {statistics.mean(latencies):.2f} ms")
    print(f"   p50:         {percentile(latencies, 50):.2f} ms")
    print(f"   p95:         {percentile(latencies, 95):.2f} ms")
    print(f"   p99:         {percentile(latencies, 99):.2f} ms")
    print(f"   Throughput:  {1000.0 / statistics.mean(latencies):.1f} txns/sec (single worker)")


if __name__ == "__main__":
    main()
