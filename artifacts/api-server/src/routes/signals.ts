import { Router, type IRouter } from "express";
import { desc, eq, and } from "drizzle-orm";
import { db, signalsTable } from "@workspace/db";
import {
  GetSignalsQueryParams,
  GetSignalParams,
  GetSignalResponse,
  GetSignalsResponse,
  GetLatestSignalsResponse,
  UpdateSignalOutcomeParams,
  UpdateSignalOutcomeBody,
  UpdateSignalOutcomeResponse,
  TriggerEngineResponse,
} from "@workspace/api-zod";
import { runSignalEngine } from "../lib/signalEngine";

const router: IRouter = Router();

router.get("/signals", async (req, res): Promise<void> => {
  const params = GetSignalsQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const { symbol, direction, limit } = params.data;
  const queryLimit = limit ?? 50;

  let query = db.select().from(signalsTable).orderBy(desc(signalsTable.createdAt)).limit(queryLimit);

  const conditions = [];
  if (symbol) conditions.push(eq(signalsTable.symbol, symbol));
  if (direction) conditions.push(eq(signalsTable.direction, direction));

  const rows = conditions.length > 0
    ? await db.select().from(signalsTable).where(and(...conditions)).orderBy(desc(signalsTable.createdAt)).limit(queryLimit)
    : await query;

  res.json(GetSignalsResponse.parse(rows));
});

router.get("/signals/latest", async (_req, res): Promise<void> => {
  const allSymbols = await db
    .selectDistinct({ symbol: signalsTable.symbol })
    .from(signalsTable);

  const latestSignals = [];
  for (const { symbol } of allSymbols) {
    const [latest] = await db
      .select()
      .from(signalsTable)
      .where(eq(signalsTable.symbol, symbol))
      .orderBy(desc(signalsTable.createdAt))
      .limit(1);
    if (latest) latestSignals.push(latest);
  }

  res.json(GetLatestSignalsResponse.parse(latestSignals));
});

router.get("/signals/:id", async (req, res): Promise<void> => {
  const params = GetSignalParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [signal] = await db.select().from(signalsTable).where(eq(signalsTable.id, params.data.id));
  if (!signal) {
    res.status(404).json({ error: "Signal not found" });
    return;
  }

  res.json(GetSignalResponse.parse(signal));
});

router.patch("/signals/:id/outcome", async (req, res): Promise<void> => {
  const params = UpdateSignalOutcomeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = UpdateSignalOutcomeBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [updated] = await db
    .update(signalsTable)
    .set({ outcome: body.data.outcome, updatedAt: new Date() })
    .where(eq(signalsTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Signal not found" });
    return;
  }

  res.json(UpdateSignalOutcomeResponse.parse(updated));
});

router.post("/engine/trigger", async (req, res): Promise<void> => {
  req.log.info("Manual engine trigger requested");
  const result = await runSignalEngine();
  res.json(TriggerEngineResponse.parse({
    triggered: true,
    newSignals: result.newSignals,
    symbols: result.symbols,
  }));
});

export default router;
