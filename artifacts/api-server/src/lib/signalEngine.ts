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

function calcADX(candles: { high: number; low: number; close: number }[], period = 14): number {
  if (candles.length < period * 2 + 5) return 20;
  const dmPlus: number[] = [];
  const dmMinus: number[] = [];
  const atrRaw: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const up   = candles[i].high - candles[i - 1].high;
    const down = candles[i - 1].low - candles[i].low;
    dmPlus.push(up > down   && up > 0   ? up   : 0);
    dmMinus.push(down > up  && down > 0 ? down : 0);
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low  - candles[i - 1].close)
    );
    atrRaw.push(tr);
  }
  const wilderSmooth = (arr: number[], p: number) => {
    const res: number[] = [];
    let s = arr.slice(0, p).reduce((a, b) => a + b, 0);
    res.push(s);
    for (let i = p; i < arr.length; i++) { s = s - s / p + arr[i]; res.push(s); }
    return res;
  };
  const sDMPlus  = wilderSmooth(dmPlus, period);
  const sDMMinus = wilderSmooth(dmMinus, period);
  const sATR     = wilderSmooth(atrRaw, period);
  const diPlus   = sDMPlus.map((v, i)  => sATR[i] === 0 ? 0 : (v / sATR[i]) * 100);
  const diMinus  = sDMMinus.map((v, i) => sATR[i] === 0 ? 0 : (v / sATR[i]) * 100);
  const dx = diPlus.map((v, i) => { const s = v + diMinus[i]; return s === 0 ? 0 : (Math.abs(v - diMinus[i]) / s) * 100; });
  let adx = dx.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < dx.length; i++) adx = (adx * (period - 1) + dx[i]) / period;
  return isNaN(adx) ? 20 : adx;
}

function stochRSI(closes: number[], rsiPeriod = 14, stochPeriod = 14): { k: number; d: number } {
  const rsiVals: number[] = [];
  for (let i = rsiPeriod; i <= closes.length; i++) rsiVals.push(rsi(closes.slice(0, i), rsiPeriod));
  if (rsiVals.length < stochPeriod) return { k: 50, d: 50 };
  const recent = rsiVals.slice(-stochPeriod);
  const minR = Math.min(...recent), maxR = Math.max(...recent), range = maxR - minR;
  const k = range === 0 ? 50 : ((rsiVals[rsiVals.length - 1] - minR) / range) * 100;
  const dSlice = rsiVals.slice(-3);
  const d = dSlice.reduce((a, b) => a + b, 0) / dSlice.length;
  return { k, d: range === 0 ? 50 : ((d - minR) / range) * 100 };
}

function detectPinBar(candles: { open: number; high: number; low: number; close: number }[]): "bullish" | "bearish" | "none" {
  const c = candles[candles.length - 1];
  const body = Math.abs(c.close - c.open);
  const range = c.high - c.low;
  if (range === 0 || body === 0) return "none";
  const upperWick = c.high - Math.max(c.open, c.close);
  const lowerWick = Math.min(c.open, c.close) - c.low;
  if (lowerWick >= body * 2.5 && upperWick <= body * 0.6 && body <= range * 0.35) return "bullish";
  if (upperWick >= body * 2.5 && lowerWick <= body * 0.6 && body <= range * 0.35) return "bearish";
  return "none";
}

function analyzeSignal(
  symbol: string,
  candles: { open: number; high: number; low: number; close: number; volume: number }[],
  emaFastPeriod: number,
  emaSlowPeriod: number,
  rsiOversold: number,
  rsiOverbought: number
): SignalResult | null {
  if (candles.length < 35) return null;

  const closes  = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);

  const fastEmas = ema(closes, emaFastPeriod);
  const slowEmas = ema(closes, emaSlowPeriod);
  const currentFastEma = fastEmas[fastEmas.length - 1];
  const prevFastEma    = fastEmas[fastEmas.length - 2];
  const currentSlowEma = slowEmas[slowEmas.length - 1];
  const prevSlowEma    = slowEmas[slowEmas.length - 2];

  const currentRsi = rsi(closes, 14);
  const macdResult = macd(closes, 12, 26, 9);
  const macdPrev   = macd(closes.slice(0, -1), 12, 26, 9);
  const bb         = bollingerBands(closes, 20, 2);
  const currentPrice  = closes[closes.length - 1];
  const currentVolume = volumes[volumes.length - 1];
  const avgVolume     = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;

  const atr = calcATR(candles, 14);
  if (atr === 0) return null;

  const adx = calcADX(candles, 14);
  const stoch = stochRSI(closes);
  const pinBar = detectPinBar(candles);

  const emaCrossedUp   = prevFastEma < prevSlowEma && currentFastEma > currentSlowEma;
  const emaCrossedDown = prevFastEma > prevSlowEma && currentFastEma < currentSlowEma;
  const emaBullish = currentFastEma > currentSlowEma;
  const emaBearish = currentFastEma < currentSlowEma;

  const macdBullish    = macdResult.macd > macdResult.signal;
  const macdBearish    = macdResult.macd < macdResult.signal;
  const macdCrossUp    = macdResult.macd > macdResult.signal && macdPrev.macd <= macdPrev.signal;
  const macdCrossDown  = macdResult.macd < macdResult.signal && macdPrev.macd >= macdPrev.signal;
  const macdTurningUp  = macdResult.histogram > macdPrev.histogram && macdResult.histogram < 0;
  const macdTurningDown = macdResult.histogram < macdPrev.histogram && macdResult.histogram > 0;

  const rsiOversoldZone   = currentRsi <= rsiOversold;
  const rsiOverboughtZone = currentRsi >= rsiOverbought;
  const rsiBullishZone    = currentRsi < 50 && currentRsi > rsiOversold;
  const rsiBearishZone    = currentRsi > 50 && currentRsi < rsiOverbought;

  const priceNearBbLower = currentPrice <= bb.lower * 1.002;
  const priceNearBbUpper = currentPrice >= bb.upper * 0.998;
  const volumeSurge = currentVolume > avgVolume * 1.4;
  const volumeOK    = currentVolume > avgVolume * 0.7;

  let buyScore  = 0;
  let sellScore = 0;
  const buyReasons:  string[] = [];
  const sellReasons: string[] = [];
  let strategy = "";

  // ADX — trend strength
  if (adx >= 25) { buyScore += 15; sellScore += 15; }
  else if (adx >= 18) { buyScore += 8; sellScore += 8; }
  else { buyScore -= 8; sellScore -= 8; } // choppy — penalise

  // EMA trend
  if (emaCrossedUp)   { buyScore  += 30; strategy = "EMA Crossover"; buyReasons.push("EMA Cross↑"); }
  if (emaCrossedDown) { sellScore += 30; strategy = "EMA Crossover"; sellReasons.push("EMA Cross↓"); }
  if (emaBullish) { buyScore  += 10; buyReasons.push("EMA Bull"); }
  if (emaBearish) { sellScore += 10; sellReasons.push("EMA Bear"); }

  // MACD
  if (macdCrossUp)    { buyScore  += 18; buyReasons.push("MACD Cross↑"); }
  if (macdCrossDown)  { sellScore += 18; sellReasons.push("MACD Cross↓"); }
  if (macdTurningUp)  { buyScore  += 10; buyReasons.push("MACD Turn↑"); }
  if (macdTurningDown){ sellScore += 10; sellReasons.push("MACD Turn↓"); }
  if (macdBullish)    { buyScore  += 12; }
  if (macdBearish)    { sellScore += 12; }

  // RSI zones
  if (rsiOversoldZone)   { buyScore  += 25; strategy = strategy || "RSI Oversold Bounce"; buyReasons.push("RSI OS"); }
  if (rsiOverboughtZone) { sellScore += 25; strategy = strategy || "RSI Overbought Reject"; sellReasons.push("RSI OB"); }
  if (rsiBullishZone) { buyScore  += 12; buyReasons.push("RSI Zone"); }
  if (rsiBearishZone) { sellScore += 12; sellReasons.push("RSI Zone"); }

  // Bollinger Bands
  if (priceNearBbLower) { buyScore  += 20; strategy = strategy || "BB Lower Bounce"; buyReasons.push("BB Bounce"); }
  if (priceNearBbUpper) { sellScore += 20; strategy = strategy || "BB Upper Reject"; sellReasons.push("BB Reject"); }

  // Volume
  if (volumeSurge && emaBullish) { buyScore  += 12; buyReasons.push("Vol↑"); }
  if (volumeSurge && emaBearish) { sellScore += 12; sellReasons.push("Vol↑"); }
  if (!volumeOK) { buyScore -= 8; sellScore -= 8; }

  // StochRSI
  if (stoch.k < 20 && stoch.d < 25) { buyScore  += 12; buyReasons.push("StochRSI OS"); }
  if (stoch.k > 80 && stoch.d > 75) { sellScore += 12; sellReasons.push("StochRSI OB"); }
  if (stoch.k > stoch.d && stoch.k < 55) { buyScore  += 7; buyReasons.push("Stoch↑"); }
  if (stoch.k < stoch.d && stoch.k > 45) { sellScore += 7; sellReasons.push("Stoch↓"); }

  // Candlestick pattern
  if (pinBar === "bullish") { buyScore  += 12; buyReasons.push("Pin Bar↑"); }
  if (pinBar === "bearish") { sellScore += 12; sellReasons.push("Pin Bar↓"); }

  const minScore = 55;
  const isBuy  = buyScore  > sellScore && buyScore  >= minScore;
  const isSell = sellScore > buyScore  && sellScore >= minScore;

  if (!isBuy && !isSell) return null;

  const direction = isBuy ? "BUY" : "SELL";
  const reasons   = isBuy ? buyReasons : sellReasons;

  // Require at least 3 confirming factors
  if (reasons.length < 3) return null;

  const rawScore = isBuy ? buyScore : sellScore;
  // Confidence: normalise to 60–92
  const rawConfidence = Math.max(60, Math.min(92, 38 + rawScore * 0.40));

  let stopLoss: number, takeProfit1: number, takeProfit2: number, takeProfit3: number;
  if (direction === "BUY") {
    stopLoss    = currentPrice - atr * 1.5;
    takeProfit1 = currentPrice + atr * 1.0;
    takeProfit2 = currentPrice + atr * 2.0;
    takeProfit3 = currentPrice + atr * 3.5;
  } else {
    stopLoss    = currentPrice + atr * 1.5;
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
    confidence: Math.round(rawConfidence),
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

  const macro = await getMacroSentiment().catch((err) => {
    logger.warn({ err }, "Macro sentiment fetch failed");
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
      const candleLimit = isGold ? 150 : 100;
      const candles = await fetchCandles(symbol, "5m", candleLimit);
      if (candles.length < 30) {
        logger.warn({ symbol, count: candles.length }, "Not enough candles");
        continue;
      }

      let signal: ReturnType<typeof analyzeSignal> | ReturnType<typeof analyzeGoldSignal>;

      if (isGold) {
        signal = analyzeGoldSignal(candles);
        if (!signal) { logger.debug({ symbol }, "No gold signal generated"); continue; }
        if (macro) {
          const goldMod = getGoldDirectionalModifier(macro, signal.direction);
          signal.confidence = Math.max(10, Math.min(95, signal.confidence + goldMod));
          logger.info(
            { symbol, goldMod, finalConf: signal.confidence, session: (signal as any).session },
            "Gold signal with macro adjustment"
          );
        }
      } else {
        signal = analyzeSignal(
          symbol,
          candles,
          settings.emaFastPeriod,
          settings.emaSlowPeriod,
          settings.rsiOversold,
          settings.rsiOverbought
        );
        if (!signal) { logger.debug({ symbol }, "No signal generated"); continue; }
        if (macro) {
          const macroMod = getDirectionalModifier(macro, signal.direction);
          signal.confidence = Math.max(10, Math.min(95, signal.confidence + macroMod));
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
          logger.debug({ symbol }, "Duplicate signal suppressed");
          continue;
        }
      }

      let telegramSent = false;
      if (settings.telegramEnabled) {
        telegramSent = await sendTelegramSignal(signal, macro ?? undefined);
      }

      await db.insert(signalsTable).values({ ...signal, telegramSent, outcome: null });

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
      if (currentSettings.engineEnabled) await runSignalEngine();
    } catch (err) {
      logger.error({ err }, "Engine tick error");
    }
  }, intervalMs);
}

export function stopEngine(): void {
  if (engineInterval) { clearInterval(engineInterval); engineInterval = null; }
}
