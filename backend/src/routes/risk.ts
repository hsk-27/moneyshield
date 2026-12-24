import { Router } from "express";
import { prisma } from "../db";
import { getRiskModelInfo, scanGraphCycles } from "../services/riskClient";
import { CycleScanQuerySchema } from "../validation/schemas";

export const riskRouter = Router();

riskRouter.get("/model", async (_req, res, next) => {
  try {
    const info = await getRiskModelInfo();
    res.json(info);
  } catch (err) {
    res.status(503).json({
      error: "RISK_SERVICE_UNAVAILABLE",
      message: err instanceof Error ? err.message : "Could not reach Python FastAPI risk service.",
    });
  }
});

riskRouter.get("/cycles", async (req, res, next) => {
  try {
    const query = CycleScanQuerySchema.parse(req.query);
    const txns = await prisma.transaction.findMany({
      orderBy: { createdAt: "desc" },
      take: 400,
      include: {
        fromAccount: { select: { id: true, code: true, holderName: true, country: true, accountType: true, isWatchlisted: true, status: true } },
        toAccount: { select: { id: true, code: true, holderName: true, country: true, accountType: true, isWatchlisted: true, status: true } },
      },
    });

    const edges = txns.map((t) => ({
      id: t.reference,
      from_account_id: t.fromAccount.code,
      to_account_id: t.toAccount.code,
      amount: Number(t.amount),
      timestamp: t.createdAt.toISOString(),
      ip_address: t.ipAddress,
      ip_country: t.ipCountry,
      destination_country: t.destinationCountry,
    }));

    const scanResult = await scanGraphCycles(edges, query.maxCycleLength, query.maxCycles);

    // Build graph node/edge visualization payload for the frontend
    const nodeMap = new Map<string, { code: string; holderName: string; country: string; accountType: string; isWatchlisted: boolean; status: string }>();
    for (const t of txns) {
      nodeMap.set(t.fromAccount.code, t.fromAccount);
      nodeMap.set(t.toAccount.code, t.toAccount);
    }

    const cycleNodesSet = new Set<string>();
    const cycleEdgesSet = new Set<string>();
    for (const c of scanResult.cycles) {
      c.nodes.forEach((n) => cycleNodesSet.add(n));
      c.edge_ids.forEach((id) => cycleEdgesSet.add(id));
    }

    res.json({
      ...scanResult,
      graph: {
        nodes: Array.from(nodeMap.values()).map((n) => ({
          ...n,
          inCycle: cycleNodesSet.has(n.code),
        })),
        edges: edges.slice(0, 120).map((e) => ({
          ...e,
          inCycle: cycleEdgesSet.has(e.id),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});
