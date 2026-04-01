import { pgTable, serial, text, real, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const signalsTable = pgTable("signals", {
  id: serial("id").primaryKey(),
  symbol: text("symbol").notNull(),
  direction: text("direction").notNull(),
  entryPrice: real("entry_price").notNull(),
  stopLoss: real("stop_loss").notNull(),
  takeProfit1: real("take_profit1").notNull(),
  takeProfit2: real("take_profit2").notNull(),
  takeProfit3: real("take_profit3").notNull(),
  confidence: real("confidence").notNull(),
  timeframe: text("timeframe").notNull(),
  strategy: text("strategy").notNull(),
  rsi: real("rsi").notNull(),
  emaFast: real("ema_fast").notNull(),
  emaSlow: real("ema_slow").notNull(),
  macd: real("macd").notNull(),
  macdSignal: real("macd_signal").notNull(),
  bbUpper: real("bb_upper").notNull(),
  bbLower: real("bb_lower").notNull(),
  bbMiddle: real("bb_middle").notNull(),
  volume: real("volume").notNull(),
  outcome: text("outcome"),
  telegramSent: boolean("telegram_sent").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertSignalSchema = createInsertSchema(signalsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertSignal = z.infer<typeof insertSignalSchema>;
export type Signal = typeof signalsTable.$inferSelect;
