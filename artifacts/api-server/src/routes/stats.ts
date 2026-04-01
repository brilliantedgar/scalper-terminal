import { Router, type IRouter } from "express";
import { db, signalsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { GetStatsResponse, GetSymbolStatsParams, GetSymbolStatsResponse } from "@workspace/api-zod";
import { desc } from "drizzle-orm";

const router: IRouter = Router();

router.get("/stats", async (_req, res): Promise<void> => {
  const allSignals = await db.select().from(signalsTable);

  const wins = allSignals.filter((s) => s.outcome === "WIN").length;
  const losses = allSignals.filter((s) => s.outcome === "LOSS").length;
  const resolved = wins + losses;
  const winRate = resolved > 0 ? (wins / resolved) * 100 : 0;
  const avgConfidence =
    allSignals.length > 0
      ? allSignals.reduce((sum, s) => sum + s.confidence, 0) / allSignals.length
      : 0;
  const pending = allSignals.filter((s) => !s.outcome).length;

  const symbolMap: Record<string, { wins: number; losses: number; total: number; confidenceSum: number; lastSignalAt: Date | null }> = {};
  for (const sig of allSignals) {
    if (!symbolMap[sig.symbol]) {
      symbolMap[sig.symbol] = { wins: 0, losses: 0, total: 0, confidenceSum: 0, lastSignalAt: null };
    }
    const sm = symbolMap[sig.symbol];
    sm.total++;
    sm.confidenceSum += sig.confidence;
    if (sig.outcome === "WIN") sm.wins++;
    if (sig.outcome === "LOSS") sm.losses++;
    if (!sm.lastSignalAt || sig.createdAt > sm.lastSignalAt) {
      sm.lastSignalAt = sig.createdAt;
    }
  }

  const bySymbol = Object.entries(symbolMap).map(([symbol, data]) => {
    const symResolved = data.wins + data.losses;
    return {
      symbol,
      totalSignals: data.total,
      wins: data.wins,
      losses: data.losses,
      winRate: symResolved > 0 ? (data.wins / symResolved) * 100 : 0,
      avgConfidence: data.total > 0 ? data.confidenceSum / data.total : 0,
      lastSignalAt: data.lastSignalAt ? data.lastSignalAt.toISOString() : null,
    };
  });

  res.json(GetStatsResponse.parse({
    totalSignals: allSignals.length,
    wins,
    losses,
    pending,
    winRate,
    avgConfidence,
    bySymbol,
  }));
});

router.get("/stats/symbol/:symbol", async (req, res): Promise<void> => {
  const params = GetSymbolStatsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const signals = await db
    .select()
    .from(signalsTable)
    .where(eq(signalsTable.symbol, params.data.symbol))
    .orderBy(desc(signalsTable.createdAt));

  const wins = signals.filter((s) => s.outcome === "WIN").length;
  const losses = signals.filter((s) => s.outcome === "LOSS").length;
  const resolved = wins + losses;
  const winRate = resolved > 0 ? (wins / resolved) * 100 : 0;
  const avgConfidence =
    signals.length > 0
      ? signals.reduce((sum, s) => sum + s.confidence, 0) / signals.length
      : 0;
  const lastSignalAt = signals.length > 0 ? signals[0].createdAt.toISOString() : null;

  res.json(GetSymbolStatsResponse.parse({
    symbol: params.data.symbol,
    totalSignals: signals.length,
    wins,
    losses,
    winRate,
    avgConfidence,
    lastSignalAt,
  }));
});

export default router;
