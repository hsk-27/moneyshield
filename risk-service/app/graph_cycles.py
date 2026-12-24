"""Money-mule cycle detection using explicit three-color DFS traversal.

Color states:
  WHITE (0): Unvisited node
  GRAY  (1): Currently on the active recursion stack (ancestor in current DFS path)
  BLACK (2): Completely explored (all outgoing paths finished)

Whenever DFS traverses a directed edge (u -> v) where color[v] == GRAY, a
back-edge is discovered, proving a directed cycle exists along the stack slice
from v back to u.
"""

from __future__ import annotations

import hashlib
from collections import defaultdict
from typing import Iterable

from .schemas import CycleEdgeDetail, DetectedCycle, HistoricalEdge, RiskLevel

WHITE = 0
GRAY = 1
BLACK = 2


def _severity_from_score(score: float) -> RiskLevel:
    if score >= 85:
        return "CRITICAL"
    if score >= 70:
        return "HIGH"
    if score >= 45:
        return "MEDIUM"
    return "LOW"


def _canonical_cycle_signature(nodes: list[str]) -> tuple[str, ...]:
    """Rotate cycle node list to start at lexicographically smallest node for deduplication."""
    if not nodes:
        return tuple()
    min_idx = min(range(len(nodes)), key=lambda i: nodes[i])
    return tuple(nodes[min_idx:] + nodes[:min_idx])


def _score_cycle(
    length: int,
    amounts: list[float],
    involves_candidate: bool,
) -> tuple[float, float]:
    total = sum(amounts)
    min_amt = min(amounts) if amounts else 0.0
    max_amt = max(amounts) if amounts else 0.0
    pass_through = (min_amt / max_amt) if max_amt > 0 else 0.0

    # Shorter tight-value rings are classic layering/mule structures.
    length_component = 35.0 if length == 2 else 30.0 if length == 3 else 25.0 if length == 4 else 18.0
    passthrough_component = pass_through * 35.0
    volume_component = min(25.0, (total / 10000.0) * 5.0)
    candidate_boost = 10.0 if involves_candidate else 0.0

    score = min(100.0, round(length_component + passthrough_component + volume_component + candidate_boost, 2))
    return score, round(pass_through, 3)


def detect_mule_cycles(
    edges: Iterable[HistoricalEdge],
    candidate_edge_id: str | None = None,
    max_cycle_length: int = 6,
    max_cycles: int = 25,
) -> tuple[list[DetectedCycle], dict[str, int | str | float]]:
    """Run three-color DFS on the directed transaction graph to identify money-mule cycles."""
    edge_list = list(edges)

    # Aggregate latest/strongest edge per (u, v) for clean cycle traversal while keeping all edge IDs
    adj: dict[str, dict[str, HistoricalEdge]] = defaultdict(dict)
    nodes_set: set[str] = set()

    for edge in edge_list:
        if edge.from_account_id == edge.to_account_id:
            # Direct self-loop is still handled cleanly as length-1 cycle below if needed
            nodes_set.add(edge.from_account_id)
            continue
        nodes_set.add(edge.from_account_id)
        nodes_set.add(edge.to_account_id)
        existing = adj[edge.from_account_id].get(edge.to_account_id)
        if existing is None or edge.id == candidate_edge_id or (
            existing.id != candidate_edge_id and edge.timestamp >= existing.timestamp
        ):
            adj[edge.from_account_id][edge.to_account_id] = edge

    all_nodes = sorted(nodes_set)
    color: dict[str, int] = {node: WHITE for node in all_nodes}
    stack_nodes: list[str] = []
    stack_edges: list[HistoricalEdge] = []
    seen_signatures: set[tuple[str, ...]] = set()
    detected: list[DetectedCycle] = []

    back_edges_found = 0
    nodes_visited = 0
    traversal_steps = 0

    def record_cycle(cycle_nodes: list[str], cycle_edges: list[HistoricalEdge]) -> None:
        if len(cycle_nodes) < 2 or len(cycle_nodes) > max_cycle_length:
            return
        sig = _canonical_cycle_signature(cycle_nodes)
        if sig in seen_signatures:
            return
        seen_signatures.add(sig)

        amounts = [e.amount for e in cycle_edges]
        involves_candidate = bool(
            candidate_edge_id and any(e.id == candidate_edge_id for e in cycle_edges)
        )
        score, pass_through = _score_cycle(len(cycle_nodes), amounts, involves_candidate)
        cycle_hash = hashlib.sha1("->".join(sig).encode("utf-8")).hexdigest()[:8]
        total_amt = round(sum(amounts), 2)
        min_amt = round(min(amounts), 2)
        max_amt = round(max(amounts), 2)
        avg_amt = round(total_amt / len(amounts), 2) if amounts else 0.0

        detected.append(
            DetectedCycle(
                cycle_id=f"CYC-{cycle_hash.upper()}",
                nodes=cycle_nodes + [cycle_nodes[0]],
                edge_ids=[e.id for e in cycle_edges],
                edges=[
                    CycleEdgeDetail(
                        id=e.id,
                        from_account_id=e.from_account_id,
                        to_account_id=e.to_account_id,
                        amount=round(e.amount, 2),
                        timestamp=e.timestamp.isoformat(),
                    )
                    for e in cycle_edges
                ],
                length=len(cycle_nodes),
                total_amount=total_amt,
                min_amount=min_amt,
                max_amount=max_amt,
                avg_amount=avg_amt,
                pass_through_ratio=pass_through,
                involves_candidate=involves_candidate,
                risk_score=score,
                severity=_severity_from_score(score),
            )
        )

    def dfs(u: str) -> None:
        nonlocal back_edges_found, nodes_visited, traversal_steps
        if len(detected) >= max_cycles:
            return

        color[u] = GRAY
        nodes_visited += 1
        stack_nodes.append(u)

        for v in sorted(adj.get(u, {}).keys()):
            if len(detected) >= max_cycles:
                break
            traversal_steps += 1
            edge = adj[u][v]

            if color[v] == GRAY:
                # Back-edge found -> directed cycle!
                back_edges_found += 1
                try:
                    idx = stack_nodes.index(v)
                except ValueError:
                    continue
                cycle_nodes = stack_nodes[idx:]
                cycle_edges = stack_edges[idx:] + [edge]
                record_cycle(cycle_nodes, cycle_edges)
            elif color[v] == WHITE and len(stack_nodes) < max_cycle_length:
                stack_edges.append(edge)
                dfs(v)
                stack_edges.pop()

        stack_nodes.pop()
        color[u] = BLACK

    for start_node in all_nodes:
        if len(detected) >= max_cycles:
            break
        if color[start_node] == WHITE:
            dfs(start_node)

    # Sort cycles: candidate-involving first, then highest risk score, then total volume
    detected.sort(
        key=lambda c: (1 if c.involves_candidate else 0, c.risk_score, c.total_amount),
        reverse=True,
    )

    color_counts = {
        "WHITE": sum(1 for c in color.values() if c == WHITE),
        "GRAY": sum(1 for c in color.values() if c == GRAY),
        "BLACK": sum(1 for c in color.values() if c == BLACK),
    }

    stats: dict[str, int | str | float] = {
        "algorithm": "three-color-dfs (WHITE/GRAY/BLACK)",
        "total_nodes": len(all_nodes),
        "total_raw_edges": len(edge_list),
        "unique_directed_edges": sum(len(v) for v in adj.values()),
        "nodes_visited": nodes_visited,
        "traversal_steps": traversal_steps,
        "back_edges_found": back_edges_found,
        "cycles_detected": len(detected),
        "final_white_nodes": color_counts["WHITE"],
        "final_black_nodes": color_counts["BLACK"],
    }
    return detected, stats
