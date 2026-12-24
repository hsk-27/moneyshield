from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

RiskLevel = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
RecommendedAction = Literal["ALLOW", "REVIEW", "HOLD", "BLOCK"]


class TransactionInput(BaseModel):
    id: str | None = None
    from_account_id: str
    to_account_id: str
    amount: float = Field(gt=0)
    currency: str = "USD"
    channel: str = "WIRE"
    ip_address: str = "127.0.0.1"
    ip_country: str = "US"
    is_vpn_or_proxy: bool = False
    destination_country: str = "US"
    timestamp: datetime


class HistoricalEdge(BaseModel):
    id: str
    from_account_id: str
    to_account_id: str
    amount: float = Field(gt=0)
    timestamp: datetime
    ip_address: str | None = None
    ip_country: str | None = None
    destination_country: str | None = None


class DestinationProfile(BaseModel):
    account_id: str
    country: str = "US"
    is_high_risk_jurisdiction: bool = False
    is_watchlisted: bool = False
    prior_inbound_count: int = 0
    unique_senders_24h: int = 0
    account_age_days: int = 365
    baseline_risk: float = Field(default=10.0, ge=0.0, le=100.0)


class AccountHistoryStats(BaseModel):
    account_id: str
    historical_amounts: list[float] = Field(default_factory=list)
    recent_tx_timestamps_from: list[datetime] = Field(default_factory=list)
    recent_tx_amounts_from: list[float] = Field(default_factory=list)
    recent_unique_recipients_24h: int = 0
    known_ips: list[str] = Field(default_factory=list)
    last_ip: str | None = None
    last_ip_country: str | None = None
    last_ip_timestamp: datetime | None = None
    shared_ip_accounts_count: int = 1
    is_new_destination: bool = False


class AnalyzeTransactionRequest(BaseModel):
    transaction: TransactionInput
    account_stats: AccountHistoryStats
    destination_profile: DestinationProfile
    graph_edges: list[HistoricalEdge] = Field(default_factory=list)
    global_amounts: list[float] = Field(default_factory=list)


class RiskFactor(BaseModel):
    key: str
    label: str
    category: str
    raw_score: float = Field(ge=0.0, le=100.0)
    weight: float = Field(ge=0.0, le=1.0)
    contribution: float = Field(ge=0.0, le=100.0)
    severity: RiskLevel
    summary: str
    evidence: dict[str, Any] = Field(default_factory=dict)


class CycleEdgeDetail(BaseModel):
    id: str
    from_account_id: str
    to_account_id: str
    amount: float
    timestamp: str


class DetectedCycle(BaseModel):
    cycle_id: str
    nodes: list[str]
    edge_ids: list[str]
    edges: list[CycleEdgeDetail]
    length: int
    total_amount: float
    min_amount: float
    max_amount: float
    avg_amount: float
    pass_through_ratio: float
    involves_candidate: bool = False
    risk_score: float = Field(ge=0.0, le=100.0)
    severity: RiskLevel


class AnalyzeTransactionResponse(BaseModel):
    overall_score: float = Field(ge=0.0, le=100.0)
    risk_level: RiskLevel
    recommended_action: RecommendedAction
    is_demo_estimate: bool = True
    disclaimer: str = (
        "Demonstration estimate only — not a validated real-world fraud prediction."
    )
    summary: str
    factors: list[RiskFactor]
    detected_cycles: list[DetectedCycle]
    metrics: dict[str, Any]
    analysis_latency_ms: float
    model_version: str


class CycleScanRequest(BaseModel):
    edges: list[HistoricalEdge]
    max_cycle_length: int = Field(default=6, ge=2, le=8)
    max_cycles: int = Field(default=25, ge=1, le=100)


class CycleScanResponse(BaseModel):
    cycles: list[DetectedCycle]
    stats: dict[str, Any]
    analysis_latency_ms: float
    algorithm: str = "three-color-dfs"


class BatchAnalyzeRequest(BaseModel):
    items: list[AnalyzeTransactionRequest]


class BatchAnalyzeResponse(BaseModel):
    results: list[AnalyzeTransactionResponse]
    summary: dict[str, Any]
    analysis_latency_ms: float
