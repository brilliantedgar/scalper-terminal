import { pgTable, serial, boolean, integer, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const settingsTable = pgTable("settings", {
  id: serial("id").primaryKey(),
  engineEnabled: boolean("engine_enabled").notNull().default(true),
  scanIntervalSeconds: integer("scan_interval_seconds").notNull().default(60),
  minConfidence: integer("min_confidence").notNull().default(65),
  symbols: text("symbols").array().notNull().default(["XAUUSD", "BTCUSDT", "ETHUSDT", "BNBUSDT"]),
  telegramEnabled: boolean("telegram_enabled").notNull().default(true),
  rsiOversold: integer("rsi_oversold").notNull().default(30),
  rsiOverbought: integer("rsi_overbought").notNull().default(70),
  emaFastPeriod: integer("ema_fast_period").notNull().default(9),
  emaSlowPeriod: integer("ema_slow_period").notNull().default(21),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertSettingsSchema = createInsertSchema(settingsTable).omit({ id: true, updatedAt: true });
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Settings = typeof settingsTable.$inferSelect;
