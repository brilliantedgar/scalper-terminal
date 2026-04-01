import { db, signalsTable, settingsTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { ema, rsi, macd, bollingerBands } from "./indicators";
import { fetchCandles } from "./marketData";
import { sendTelegramSignal } from "./telegram";
import { getMacroSentiment, getDirectionalModifier, getGoldDirectionalModifier } from "./macroNews";
import { analyzeGoldSignal } from "./goldStrategy";
import { logger } from "./logger";

interface SignalResult {
  symbol: string;
  direction: "BUY" | "SELL";
  entryPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  takeProfit3: number;
  confidence: number;
  timeframe: string;
  strategy: string;
  rsi: number;
  emaFast: number;
  emaSlow: number;
  macd: number;
  macdSignal: number;
  bbUpper: number;
  bbLower: number;
  bbMiddle: number;
  volume: number;
}

function calcATR(candles: { high: number; low: number; close: number }[], period: number = 14): number {
  if (candles.length < 2) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)
    );
    trs.push(tr);
  }
  const recent = trs.slice(-period);
  return recent.reduce((a, b) => a + b, 0) / recent.length;
}

function analyzeSignal(
  symbol: string,
  closes: number[],
  highs: number[],
  lows: number[],
  volumes: number[],
  emaFastPeriod: number,
  emaSlowPeriod: number,
  rsiOversold: number,
  rsiOverbought: number
): SignalResult | null {
  if (closes.length < 30) return null;

  const fastEmas = ema(closes, emaFastPeriod);
  const slowEmas = ema(closes, emaSlowPeriod);
  const currentFastEma = fastEmas[fastEmas.length - 1];
  const prevFastEma = fastEmas[fastEmas.length - 2];
  const currentSlowEma = slowEmas[slowEmas.length - 1];
  const prevSlowEma = slowEmas[slowEmas.length - 2];

  const currentRsi = rsi(closes, 14);
  const macdResult = macd(closes, 12, 26, 9);
  const bb = bollingerBands(closes, 20, 2);
  const currentPrice = closes[closes.length - 1];
  const currentVolume = volumes[volumes.length - 1];
  const avgVolume = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;

  const atr = calcATR(
    closes.map((c, i) => ({ high: highs[i] ?? c, low: lows[i] ?? c, close: c })),
    14
  );

  const emaCrossedUp = prevFastEma < prevSlowEma && currentFastEma > currentSlowEma;
  const emaCrossedDown = prevFastEma > prevSlowEma && currentFastEma < currentSlowEma;
  const emaBullish = currentFastEma > currentSlowEma;
  const emaBearish = currentFastEma < currentSlowEma;

  const macdBullish = macdResult.macd > macdResult.signal;
  const macdBearish = macdResult.macd < macdResult.signal;
  const macdCrossUp = macdResult.histogram > 0 && macdResult.macd < 0;
  const macdCrossDown = macdResult.histogram < 0 && macdResult.macd > 0;

  const rsiBullishZone = currentRsi < 50 && currentRsi > rsiOversold;
  const rsiBearishZone = currentRsi > 50 && currentRsi < rsiOverbought;
  const rsiOversoldZone = currentRsi <= rsiOversold;
  const rsiOverboughtZone = currentRsi >= rsiOverbought;

  const priceNearBbLower = currentPrice <= bb.lower * 1.002;
  const priceNearBbUpper = currentPrice >= bb.upper * 0.998;

  const volumeSurge = currentVolume > avgVolume * 1.3;

  let buyScore = 0;
  let sellScore = 0;
  let strategy = "";

  if (emaCrossedUp) { buyScore += 30; strategy = "EMA Crossover"; }
  if (emaBullish) buyScore += 10;
  if (macdBullish) buyScore += 15;
  if (macdCrossUp) buyScore += 10;
  if (rsiBullishZone) buyScore += 15;
  if (rsiOversoldZone) { buyScore += 25; strategy = strategy || "RSI Oversold Bounce"; }
  if (priceNearBbLower) { buyScore += 20; strategy = strategy || "BB Lower Bounce"; }
  if (volumeSurge && emaBullish) buyScore += 10;

  if (emaCrossedDown) { sellScore += 30; strategy = strategy || "EMA Crossover"; }
  if (emaBearish) sellScore += 10;
  if (macdBearish) sellScore += 15;
  if (macdCrossDown) sellScore += 10;
  if (rsiBearishZone) sellScore += 15;
  if (rsiOverboughtZone) { sellScore += 25; strategy = strategy || "RSI Overbought Reject"; }
  if (priceNearBbUpper) { sellScore += 20; strategy = strategy || "BB Upper Reject"; }
  if (volumeSurge && emaBearish) sellScore += 10;

  const isBuy = buyScore > sellScore && buyScore >= 50;
  const isSell = sellScore > buyScore && sellScore >= 50;

  if (!isBuy && !isSell) return null;

  const direction = isBuy ? "BUY" : "SELL";
  const rawConfidence = isBuy ? Math.min(buyScore, 95) : Math.min(sellScore, 95);

  if (atr === 0) return null;

  let stopLoss: number;
  let takeProfit1: number;
  let takeProfit2: number;
  let takeProfit3: number;

  if (direction === "BUY") {
    stopLoss = currentPrice - atr * 1.5;
    takeProfit1 = currentPrice + atr * 1.0;
    takeProfit2 = currentPrice + atr * 2.0;
    takeProfit3 = currentPrice + atr * 3.5;
  } else {
    stopLoss = currentPrice + atr * 1.5;
    takeProfit1 = currentPrice - atr * 1.0;
    takeProfit2 = currentPrice - atr * 2.0;
    takeProfit3 = currentPrice - atr * 3.5;
  }

  if (!strategy) strategy = "Multi-Factor Confluence";

  return {
    symbol,
    direction,
    entryPrice: currentPrice,
    stopLoss,
    takeProfit1,
    takeProfit2,
    takeProfit3,
    confidence: rawConfidence,
    timeframe: "5m",
    strategy,
    rsi: currentRsi,
    emaFast: currentFastEma,
    emaSlow: currentSlowEma,
    macd: macdResult.macd,
    macdSignal: macdResult.signal,
    bbUpper: bb.upper,
    bbLower: bb.lower,
    bbMiddle: bb.middle,
    volume: currentVolume,
  };
}

async function getOrCreateSettings() {
  const rows = await db.select().from(settingsTable).limit(1);
  if (rows.length > 0) return rows[0];
  const [created] = await db.insert(settingsTable).values({}).returning();
  return created;
}

export async function runSignalEngine(): Promise<{ newSignals: number; symbols: string[] }> {
  const settings = await getOrCreateSettings();
  if (!settings.engineEnabled) {
    logger.info("Signal engine is disabled");
    return { newSignals: 0, symbols: [] };
  }

  // Fetch macro sentiment once per engine run (cached internally)
  const macro = await getMacroSentiment().catch((err) => {
    logger.warn({ err }, "Macro sentiment fetch failed, skipping macro adjustments");
    return null;
  });

  if (macro) {
    logger.info(
      { fng: macro.fearGreed?.value, modifier: macro.confidenceModifier, bias: macro.sentimentBias },
      "Macro context loaded"
    );
  }

  const symbols = settings.symbols ?? ["XAUUSD", "BTCUSDT", "ETHUSDT", "BNBUSDT"];
  let newSignals = 0;
  const signalledSymbols: string[] = [];

  for (const symbol of symbols) {
    try {
      const isGold = symbol === "XAUUSD";
      // Gold needs more candles for indicators like EMA50 + StochRSI
      const candleLimit = isGold ? 150 : 100;
      const candles = await fetchCandles(symbol, "5m", candleLimit);
      if (candles.length < 30) {
        logger.warn({ symbol, count: candles.length }, "Not enough candles");
        continue;
      }

      let signal: ReturnType<typeof analyzeSignal> | ReturnType<typeof analyzeGoldSignal>;

      if (isGold) {
        // ── XAU/USD: Specialized gold scalping strategy ──────────────────
        signal = analyzeGoldSignal(candles);
        if (!signal) {
          logger.debug({ symbol }, "No gold signal generated");
          continue;
        }
        // Apply gold-specific macro modifier (safe-haven logic)
        if (macro) {
          const goldMod = getGoldDirectionalModifier(macro, signal.direction);
          signal.confidence = Math.max(10, Math.min(95, signal.confidence + goldMod));
          logger.info(
            { symbol, goldMod, finalConf: signal.confidence, session: (signal as any).session },
            "Gold signal with macro adjustment"
          );
        }
      } else {
        // ── Crypto: Generic multi-factor strategy ────────────────────────
        const closes = candles.map((c) => c.close);
        const highs = candles.map((c) => c.high);
        const lows = candles.map((c) => c.low);
        const volumes = candles.map((c) => c.volume);

        signal = analyzeSignal(
          symbol,
          closes,
          highs,
          lows,
          volumes,
          settings.emaFastPeriod,
          settings.emaSlowPeriod,
          settings.rsiOversold,
          settings.rsiOverbought
        );

        if (!signal) {
          logger.debug({ symbol }, "No signal generated");
          continue;
        }

        // Apply crypto macro modifier
        if (macro) {
          const macroMod = getDirectionalModifier(macro, signal.direction);
          signal.confidence = Math.max(10, Math.min(95, signal.confidence + macroMod));
          logger.debug({ symbol, macroMod, finalConfidence: signal.confidence }, "Macro modifier applied");
        }
      }

      if (signal.confidence < settings.minConfidence) {
        logger.debug({ symbol, confidence: signal.confidence }, "Signal below confidence threshold");
        continue;
      }

      const recentSignals = await db
        .select()
        .from(signalsTable)
        .where(eq(signalsTable.symbol, symbol))
        .orderBy(desc(signalsTable.createdAt))
        .limit(1);

      if (recentSignals.length > 0) {
        const last = recentSignals[0];
        const minutesSince = (Date.now() - last.createdAt.getTime()) / 1000 / 60;
        if (minutesSince < 5 && last.direction === signal.direction) {
          logger.debug({ symbol }, "Duplicate signal suppressed (cooldown)");
          continue;
        }
      }

      let telegramSent = false;
      if (settings.telegramEnabled) {
        telegramSent = await sendTelegramSignal(signal, macro ?? undefined);
      }

      await db.insert(signalsTable).values({
        ...signal,
        telegramSent,
        outcome: null,
      });

      newSignals++;
      signalledSymbols.push(symbol);
      logger.info({ symbol, direction: signal.direction, confidence: signal.confidence }, "Signal generated");
    } catch (err) {
      logger.error({ err, symbol }, "Error processing symbol");
    }
  }

  return { newSignals, symbols: signalledSymbols };
}

let engineInterval: NodeJS.Timeout | null = null;

export async function startEngine(): Promise<void> {
  const settings = await getOrCreateSettings();
  const intervalMs = (settings.scanIntervalSeconds ?? 60) * 1000;

  logger.info({ intervalMs }, "Starting signal engine");
  await runSignalEngine();

  engineInterval = setInterval(async () => {
    try {
      const currentSettings = await getOrCreateSettings();
      if (currentSettings.engineEnabled) {
        await runSignalEngine();
      }
    } catch (err) {
      logger.error({ err }, "Engine tick error");
    }
  }, intervalMs);
}

export function stopEngine(): void {
  if (engineInterval) {
    clearInterval(engineInterval);
    engineInterval = null;
  }
}
