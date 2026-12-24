import { TransactionChannel } from "@prisma/client";
import { prisma } from "../db";
import { AppError } from "../middleware/errorHandler";
import { createTransaction } from "./transactionService";

export type SimulationScenario =
  | "normal"
  | "zscore_spike"
  | "velocity_burst"
  | "mule_ring"
  | "ip_anomaly"
  | "high_risk_destination";

async function getAccountOrThrow(code: string) {
  const acc = await prisma.account.findFirst({ where: { OR: [{ code }, { id: code }] } });
  if (!acc) throw new AppError(404, "ACCOUNT_NOT_FOUND", `Demo account '${code}' not found.`);
  return acc;
}

export async function runSimulationScenario(
  scenario: SimulationScenario,
  fromOverride?: string,
  toOverride?: string
) {
  const createdTransactions = [];

  if (scenario === "normal") {
    const from = fromOverride ? await getAccountOrThrow(fromOverride) : await getAccountOrThrow("ACC-1001");
    const to = toOverride ? await getAccountOrThrow(toOverride) : await getAccountOrThrow("ACC-1008");
    const amt = Number((420 + Math.random() * 880).toFixed(2));
    createdTransactions.push(
      await createTransaction({
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: amt,
        channel: TransactionChannel.ACH,
        description: "[SIM] Routine supplier invoice payment",
        ipAddress: from.knownIps[0] ?? "203.0.113.10",
        ipCountry: from.country,
        isVpnOrProxy: false,
        destinationCountry: to.country,
        isSimulated: true,
      })
    );
  } else if (scenario === "zscore_spike") {
    const from = fromOverride ? await getAccountOrThrow(fromOverride) : await getAccountOrThrow("ACC-1002");
    const to = toOverride ? await getAccountOrThrow(toOverride) : await getAccountOrThrow("ACC-1008");
    createdTransactions.push(
      await createTransaction({
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: 32500,
        channel: TransactionChannel.WIRE,
        description: "[SIM] Statistical Z-score outlier wire spike",
        ipAddress: "198.51.100.12",
        ipCountry: "US",
        isVpnOrProxy: false,
        destinationCountry: to.country,
        isSimulated: true,
      })
    );
  } else if (scenario === "velocity_burst") {
    const from = fromOverride ? await getAccountOrThrow(fromOverride) : await getAccountOrThrow("ACC-1003");
    const targets = ["ACC-1004", "ACC-1008", "ACC-3002", "ACC-3003", "ACC-4001"];
    for (let i = 0; i < 4; i++) {
      const to = await getAccountOrThrow(targets[i % targets.length]);
      createdTransactions.push(
        await createTransaction({
          fromAccountId: from.id,
          toAccountId: to.id,
          amount: 2450 - i * 40,
          channel: TransactionChannel.INSTANT,
          description: `[SIM] Velocity structuring burst #${i + 1}/4`,
          ipAddress: i >= 2 ? "45.155.205.77" : "203.0.113.45",
          ipCountry: i >= 2 ? "SG" : "GB",
          isVpnOrProxy: i >= 2,
          destinationCountry: to.country,
          isSimulated: true,
        })
      );
    }
  } else if (scenario === "mule_ring") {
    // Creates a fresh 3-node cycle across ACC-1007 -> ACC-3003 -> ACC-2002 -> ACC-1007
    const a = await getAccountOrThrow("ACC-1007");
    const b = await getAccountOrThrow("ACC-3003");
    const c = await getAccountOrThrow("ACC-2002");
    const ring = [
      { from: a, to: b, amt: 9500, note: "Leg 1/3 (Layering out)" },
      { from: b, to: c, amt: 9320, note: "Leg 2/3 (Shell hop)" },
      { from: c, to: a, amt: 9150, note: "Leg 3/3 (Cycle return)" },
    ];
    for (const hop of ring) {
      createdTransactions.push(
        await createTransaction({
          fromAccountId: hop.from.id,
          toAccountId: hop.to.id,
          amount: hop.amt,
          channel: TransactionChannel.CRYPTO_BRIDGE,
          description: `[SIM] Money-mule 3-cycle — ${hop.note}`,
          ipAddress: "185.220.101.4",
          ipCountry: hop.from.country,
          isVpnOrProxy: true,
          destinationCountry: hop.to.country,
          isSimulated: true,
        })
      );
    }
  } else if (scenario === "ip_anomaly") {
    const from = fromOverride ? await getAccountOrThrow(fromOverride) : await getAccountOrThrow("ACC-1005");
    const to = toOverride ? await getAccountOrThrow(toOverride) : await getAccountOrThrow("ACC-1004");
    createdTransactions.push(
      await createTransaction({
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: 6400,
        channel: TransactionChannel.WIRE,
        description: "[SIM] TOR exit / impossible travel IP anomaly",
        ipAddress: "185.220.102.7",
        ipCountry: "RU",
        isVpnOrProxy: true,
        destinationCountry: "US",
        isSimulated: true,
      })
    );
  } else if (scenario === "high_risk_destination") {
    const from = fromOverride ? await getAccountOrThrow(fromOverride) : await getAccountOrThrow("ACC-1001");
    const to = toOverride ? await getAccountOrThrow(toOverride) : await getAccountOrThrow("ACC-4001");
    createdTransactions.push(
      await createTransaction({
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: 16800,
        channel: TransactionChannel.WIRE,
        description: "[SIM] Transfer to watchlisted offshore collector (BZ)",
        ipAddress: "203.0.113.10",
        ipCountry: "US",
        isVpnOrProxy: false,
        destinationCountry: to.country,
        isSimulated: true,
      })
    );
  }

  return {
    scenario,
    count: createdTransactions.length,
    transactions: createdTransactions.map((c) => c.record),
    alertsGenerated: createdTransactions.filter((c) => c.alert !== null).length,
  };
}
