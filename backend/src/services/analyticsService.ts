/**
 * SQL Analytics powered by PostgreSQL CTEs (WITH) and Window Functions
 * (LAG, AVG() OVER, SUM() OVER, RANK(), NTILE(), PERCENT_RANK()).
 */

import { prisma } from "../db";

function safeNum(val: unknown): number {
  if (val === null || val === undefined) return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export async function getOverviewAnalytics() {
  const [kpiRows, dailyRows, riskDistRows, channelRows, topAccountsRows] = await Promise.all([
    prisma.$queryRaw<Array<Record<string, unknown>>>`
      WITH txn_stats AS (
        SELECT
          COUNT(*)::int AS total_transactions,
          COALESCE(SUM(amount), 0) AS total_volume,
          COALESCE(AVG(amount), 0) AS avg_amount,
          COALESCE(AVG(risk_score), 0) AS avg_risk_score,
          COUNT(*) FILTER (WHERE status IN ('HELD', 'UNDER_REVIEW'))::int AS held_count,
          COUNT(*) FILTER (WHERE status = 'BLOCKED')::int AS blocked_count,
          COUNT(*) FILTER (WHERE risk_level IN ('HIGH', 'CRITICAL'))::int AS high_risk_count,
          COALESCE(SUM(amount) FILTER (WHERE risk_level IN ('HIGH', 'CRITICAL')), 0) AS high_risk_volume,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours')::int AS last_24h_count
        FROM transactions
      ),
      alert_stats AS (
        SELECT
          COUNT(*) FILTER (WHERE status IN ('OPEN', 'ESCALATED'))::int AS open_alerts,
          COUNT(*) FILTER (WHERE severity = 'CRITICAL' AND status IN ('OPEN', 'ESCALATED'))::int AS critical_alerts
        FROM alerts
      ),
      account_stats AS (
        SELECT
          COUNT(*)::int AS total_accounts,
          COUNT(*) FILTER (WHERE status = 'FROZEN')::int AS frozen_accounts,
          COUNT(*) FILTER (WHERE is_watchlisted = true)::int AS watchlisted_accounts
        FROM accounts
      )
      SELECT * FROM txn_stats, alert_stats, account_stats;
    `,
    prisma.$queryRaw<Array<Record<string, unknown>>>`
      WITH daily AS (
        SELECT
          DATE_TRUNC('day', created_at)::date AS day,
          COUNT(*)::int AS tx_count,
          COALESCE(SUM(amount), 0) AS volume,
          COALESCE(AVG(risk_score), 0) AS avg_risk,
          COUNT(*) FILTER (WHERE risk_level IN ('HIGH', 'CRITICAL'))::int AS suspicious_count
        FROM transactions
        WHERE created_at >= NOW() - INTERVAL '21 days'
        GROUP BY DATE_TRUNC('day', created_at)::date
      )
      SELECT
        day::text AS date,
        tx_count,
        ROUND(volume::numeric, 2) AS volume,
        ROUND(avg_risk::numeric, 2) AS avg_risk,
        suspicious_count,
        ROUND(AVG(volume) OVER (ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)::numeric, 2) AS rolling_3d_avg_volume,
        ROUND(SUM(volume) OVER (ORDER BY day)::numeric, 2) AS cumulative_volume,
        LAG(tx_count, 1, 0) OVER (ORDER BY day)::int AS prev_day_count
      FROM daily
      ORDER BY day ASC;
    `,
    prisma.$queryRaw<Array<Record<string, unknown>>>`
      WITH buckets AS (
        SELECT
          risk_level::text AS level,
          COUNT(*)::int AS count,
          COALESCE(SUM(amount), 0) AS volume,
          COALESCE(AVG(risk_score), 0) AS avg_score
        FROM transactions
        GROUP BY risk_level
      )
      SELECT
        level,
        count,
        ROUND(volume::numeric, 2) AS volume,
        ROUND(avg_score::numeric, 2) AS avg_score,
        ROUND((count::numeric / NULLIF(SUM(count) OVER (), 0)) * 100, 1) AS share_pct
      FROM buckets
      ORDER BY CASE level
        WHEN 'LOW' THEN 1
        WHEN 'MEDIUM' THEN 2
        WHEN 'HIGH' THEN 3
        WHEN 'CRITICAL' THEN 4
      END;
    `,
    prisma.$queryRaw<Array<Record<string, unknown>>>`
      WITH channel_agg AS (
        SELECT
          channel::text AS channel,
          COUNT(*)::int AS count,
          COALESCE(SUM(amount), 0) AS volume,
          COALESCE(AVG(risk_score), 0) AS avg_risk
        FROM transactions
        GROUP BY channel
      )
      SELECT
        channel,
        count,
        ROUND(volume::numeric, 2) AS volume,
        ROUND(avg_risk::numeric, 2) AS avg_risk,
        RANK() OVER (ORDER BY volume DESC)::int AS volume_rank
      FROM channel_agg
      ORDER BY volume DESC;
    `,
    prisma.$queryRaw<Array<Record<string, unknown>>>`
      WITH account_activity AS (
        SELECT
          a.id,
          a.code,
          a.holder_name,
          a.country,
          a.account_type::text AS account_type,
          a.status::text AS status,
          a.is_watchlisted,
          COUNT(t.id)::int AS tx_count,
          COALESCE(SUM(t.amount), 0) AS total_outflow,
          COALESCE(AVG(t.risk_score), 0) AS avg_risk,
          COALESCE(MAX(t.risk_score), 0) AS max_risk,
          COUNT(t.id) FILTER (WHERE t.risk_level IN ('HIGH', 'CRITICAL'))::int AS high_risk_txns
        FROM accounts a
        LEFT JOIN transactions t ON t.from_account_id = a.id
        GROUP BY a.id
      )
      SELECT
        *,
        RANK() OVER (ORDER BY avg_risk DESC, high_risk_txns DESC)::int AS risk_rank,
        ROUND((PERCENT_RANK() OVER (ORDER BY total_outflow ASC) * 100)::numeric, 1) AS outflow_percentile
      FROM account_activity
      WHERE tx_count > 0
      ORDER BY avg_risk DESC, max_risk DESC
      LIMIT 8;
    `,
  ]);

  const kpi = kpiRows[0] ?? {};
  return {
    kpis: {
      totalTransactions: safeNum(kpi.total_transactions),
      totalVolume: safeNum(kpi.total_volume),
      avgAmount: safeNum(kpi.avg_amount),
      avgRiskScore: Number(safeNum(kpi.avg_risk_score).toFixed(1)),
      heldCount: safeNum(kpi.held_count),
      blockedCount: safeNum(kpi.blocked_count),
      highRiskCount: safeNum(kpi.high_risk_count),
      highRiskVolume: safeNum(kpi.high_risk_volume),
      last24hCount: safeNum(kpi.last_24h_count),
      openAlerts: safeNum(kpi.open_alerts),
      criticalAlerts: safeNum(kpi.critical_alerts),
      totalAccounts: safeNum(kpi.total_accounts),
      frozenAccounts: safeNum(kpi.frozen_accounts),
      watchlistedAccounts: safeNum(kpi.watchlisted_accounts),
    },
    dailyTrends: dailyRows.map((r) => ({
      date: String(r.date),
      txCount: safeNum(r.tx_count),
      volume: safeNum(r.volume),
      avgRisk: safeNum(r.avg_risk),
      suspiciousCount: safeNum(r.suspicious_count),
      rolling3dAvgVolume: safeNum(r.rolling_3d_avg_volume),
      cumulativeVolume: safeNum(r.cumulative_volume),
      prevDayCount: safeNum(r.prev_day_count),
    })),
    riskDistribution: riskDistRows.map((r) => ({
      level: String(r.level),
      count: safeNum(r.count),
      volume: safeNum(r.volume),
      avgScore: safeNum(r.avg_score),
      sharePct: safeNum(r.share_pct),
    })),
    channelBreakdown: channelRows.map((r) => ({
      channel: String(r.channel),
      count: safeNum(r.count),
      volume: safeNum(r.volume),
      avgRisk: safeNum(r.avg_risk),
      volumeRank: safeNum(r.volume_rank),
    })),
    topRiskyAccounts: topAccountsRows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      holderName: String(r.holder_name),
      country: String(r.country),
      accountType: String(r.account_type),
      status: String(r.status),
      isWatchlisted: Boolean(r.is_watchlisted),
      txCount: safeNum(r.tx_count),
      totalOutflow: safeNum(r.total_outflow),
      avgRisk: Number(safeNum(r.avg_risk).toFixed(1)),
      maxRisk: Number(safeNum(r.max_risk).toFixed(1)),
      highRiskTxns: safeNum(r.high_risk_txns),
      riskRank: safeNum(r.risk_rank),
      outflowPercentile: safeNum(r.outflow_percentile),
    })),
  };
}

export async function getDeepSqlAnalytics() {
  const [scoreBuckets, hourlyPattern, destinationLeaderboard, velocityWindowRows, zscoreOutliers] =
    await Promise.all([
      prisma.$queryRaw<Array<Record<string, unknown>>>`
        WITH binned AS (
          SELECT
            LEAST(90, FLOOR(risk_score / 10) * 10)::int AS bucket_start,
            amount
          FROM transactions
        )
        SELECT
          (bucket_start::text || '-' || (bucket_start + 10)::text) AS range_label,
          bucket_start,
          COUNT(*)::int AS count,
          ROUND(SUM(amount)::numeric, 2) AS volume
        FROM binned
        GROUP BY bucket_start
        ORDER BY bucket_start ASC;
      `,
      prisma.$queryRaw<Array<Record<string, unknown>>>`
        WITH hours AS (
          SELECT
            EXTRACT(HOUR FROM created_at)::int AS hour_of_day,
            amount,
            risk_score
          FROM transactions
        )
        SELECT
          hour_of_day,
          COUNT(*)::int AS tx_count,
          ROUND(SUM(amount)::numeric, 2) AS volume,
          ROUND(AVG(risk_score)::numeric, 1) AS avg_risk
        FROM hours
        GROUP BY hour_of_day
        ORDER BY hour_of_day ASC;
      `,
      prisma.$queryRaw<Array<Record<string, unknown>>>`
        WITH dest_stats AS (
          SELECT
            destination_country AS country,
            COUNT(*)::int AS tx_count,
            COUNT(DISTINCT from_account_id)::int AS unique_senders,
            COALESCE(SUM(amount), 0) AS total_volume,
            COALESCE(AVG(risk_score), 0) AS avg_risk,
            COUNT(*) FILTER (WHERE risk_level IN ('HIGH', 'CRITICAL'))::int AS flagged_count
          FROM transactions
          GROUP BY destination_country
        )
        SELECT
          country,
          tx_count,
          unique_senders,
          ROUND(total_volume::numeric, 2) AS total_volume,
          ROUND(avg_risk::numeric, 1) AS avg_risk,
          flagged_count,
          DENSE_RANK() OVER (ORDER BY avg_risk DESC)::int AS risk_rank
        FROM dest_stats
        ORDER BY avg_risk DESC, total_volume DESC;
      `,
      // Rolling velocity burst detection using SQL window RANGE/PRECEDING
      prisma.$queryRaw<Array<Record<string, unknown>>>`
        WITH ordered AS (
          SELECT
            t.id,
            t.reference,
            a.code AS from_code,
            a.holder_name AS from_holder,
            t.amount,
            t.risk_score,
            t.created_at,
            COUNT(*) OVER (
              PARTITION BY t.from_account_id
              ORDER BY t.created_at
              RANGE BETWEEN INTERVAL '1 hour' PRECEDING AND CURRENT ROW
            )::int AS txns_in_prev_1h,
            ROUND(SUM(t.amount) OVER (
              PARTITION BY t.from_account_id
              ORDER BY t.created_at
              RANGE BETWEEN INTERVAL '1 hour' PRECEDING AND CURRENT ROW
            )::numeric, 2) AS amount_in_prev_1h,
            LAG(t.created_at) OVER (
              PARTITION BY t.from_account_id
              ORDER BY t.created_at
            ) AS prev_tx_time
          FROM transactions t
          JOIN accounts a ON a.id = t.from_account_id
        )
        SELECT
          reference,
          from_code,
          from_holder,
          ROUND(amount::numeric, 2) AS amount,
          ROUND(risk_score::numeric, 1) AS risk_score,
          created_at,
          txns_in_prev_1h,
          amount_in_prev_1h,
          ROUND(COALESCE(EXTRACT(EPOCH FROM (created_at - prev_tx_time)) / 60.0, 0)::numeric, 1) AS minutes_since_prev
        FROM ordered
        WHERE txns_in_prev_1h >= 2
        ORDER BY txns_in_prev_1h DESC, created_at DESC
        LIMIT 12;
      `,
      // Statistical Z-score outlier computation directly inside PostgreSQL CTE + window
      prisma.$queryRaw<Array<Record<string, unknown>>>`
        WITH global_stats AS (
          SELECT
            AVG(amount) AS g_mean,
            NULLIF(STDDEV_SAMP(amount), 0) AS g_std
          FROM transactions
        ),
        scored AS (
          SELECT
            t.reference,
            fa.code AS from_code,
            ta.code AS to_code,
            t.amount,
            t.risk_score,
            t.risk_level::text AS risk_level,
            t.destination_country,
            ((t.amount - gs.g_mean) / gs.g_std) AS z_score,
            NTILE(4) OVER (ORDER BY t.amount ASC) AS amount_quartile
          FROM transactions t
          JOIN accounts fa ON fa.id = t.from_account_id
          JOIN accounts ta ON ta.id = t.to_account_id
          CROSS JOIN global_stats gs
        )
        SELECT
          reference,
          from_code,
          to_code,
          ROUND(amount::numeric, 2) AS amount,
          ROUND(risk_score::numeric, 1) AS risk_score,
          risk_level,
          destination_country,
          ROUND(z_score::numeric, 2) AS z_score,
          amount_quartile::int AS amount_quartile
        FROM scored
        ORDER BY z_score DESC
        LIMIT 10;
      `,
    ]);

  return {
    sqlTechniques: [
      "Common Table Expressions (WITH)",
      "ROLLING AVG/SUM OVER (ROWS BETWEEN)",
      "RANGE BETWEEN INTERVAL '1 hour' PRECEDING",
      "LAG() temporal gap analysis",
      "RANK() / DENSE_RANK() leaderboards",
      "NTILE(4) quartiles & PERCENT_RANK()",
    ],
    scoreHistogram: scoreBuckets.map((r) => ({
      range: String(r.range_label),
      bucketStart: safeNum(r.bucket_start),
      count: safeNum(r.count),
      volume: safeNum(r.volume),
    })),
    hourlyPattern: hourlyPattern.map((r) => ({
      hour: safeNum(r.hour_of_day),
      label: `${String(safeNum(r.hour_of_day)).padStart(2, "0")}:00`,
      txCount: safeNum(r.tx_count),
      volume: safeNum(r.volume),
      avgRisk: safeNum(r.avg_risk),
    })),
    destinationLeaderboard: destinationLeaderboard.map((r) => ({
      country: String(r.country),
      txCount: safeNum(r.tx_count),
      uniqueSenders: safeNum(r.unique_senders),
      totalVolume: safeNum(r.total_volume),
      avgRisk: safeNum(r.avg_risk),
      flaggedCount: safeNum(r.flagged_count),
      riskRank: safeNum(r.risk_rank),
    })),
    velocityBursts: velocityWindowRows.map((r) => ({
      reference: String(r.reference),
      fromCode: String(r.from_code),
      fromHolder: String(r.from_holder),
      amount: safeNum(r.amount),
      riskScore: safeNum(r.risk_score),
      createdAt: r.created_at,
      txnsInPrev1h: safeNum(r.txns_in_prev_1h),
      amountInPrev1h: safeNum(r.amount_in_prev_1h),
      minutesSincePrev: safeNum(r.minutes_since_prev),
    })),
    zscoreOutliers: zscoreOutliers.map((r) => ({
      reference: String(r.reference),
      fromCode: String(r.from_code),
      toCode: String(r.to_code),
      amount: safeNum(r.amount),
      riskScore: safeNum(r.risk_score),
      riskLevel: String(r.risk_level),
      destinationCountry: String(r.destination_country),
      zScore: safeNum(r.z_score),
      amountQuartile: safeNum(r.amount_quartile),
    })),
  };
}
