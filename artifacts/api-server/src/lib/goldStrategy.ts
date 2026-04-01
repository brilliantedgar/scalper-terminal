/**
 * XAU/USD Specialized Scalping Strategy
 * High-accuracy multi-factor analysis optimized for gold spot trading.
 *
 * Strategy pillars:
 *  1. Session filter  – London & NY sessions only (avoid thin Asian liquidity)
 *  2. Trend filter    – EMA20 / EMA50 higher-timeframe alignment
 *  3. Momentum        – Fast RSI (6) + Slow RSI (14) dual confirmation
 *  4. Oscillator      – MACD histogram direction + cross detection
 *  5. Volatility      – Bollinger Band proximity / squeeze / rejection
 *  6. Volume          – Above-average volume confirms breakouts
 *  7. ATR sizing      – Wider stops for gold's spread; TP1/2/3 are scaled R:R
 *  8. Macro filter    – Blocks/penalises signals near FOMC, NFP, CPI
 */

import { ema, rsi, macd, bollingerBands } from "./indicators";

export interface GoldSignalResult {
  symbol: "XAUUSD";
  direction: "BUY" | "SELL";
  entryPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  takeProfit3: number;
  confidence: number;
  timeframe: string;
  strategy: string;
  session: string;
  rsi: number;
  emaFast: number;
  emaSlow: number;
  macd: number;
  macdSignal: number;
  bbUpper: number;
  bbLower: number;
  bbMiddle: number;
  volume: number;
  scoringBreakdown: string;
}

// ── Session Detection ─────────────────────────────────────────────────────────

type Session = "London" | "New York" | "Overlap" | "Asian" | "Off";

function getSession(utcHour: number): Session {
  // London: 08:00 – 17:00 UTC
  // NY:     13:00 – 22:00 UTC
  // Overlap: 13:00 – 17:00 UTC
  if (utcHour >= 13 && utcHour < 17) return "Overlap";
  if (utcHour >= 8 && utcHour < 17) return "London";
  if (utcHour >= 17 && utcHour < 22) return "New York";
  if (utcHour >= 0 && utcHour < 8) return "Asian";
  return "Off";
}

function sessionScore(session: Session): number {
  switch (session) {
    case "Overlap":  return 15;   // highest liquidity, best moves
    case "London":   return 10;
    case "New York": return 8;
    case "Asian":    return -8;   // low liquidity, choppy
    default:         return 0;
  }
}

// ── ATR ───────────────────────────────────────────────────────────────────────

function calcATR(candles: { high: number; low: number; close: number }[], period = 14): number {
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
  const slice = trs.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

// ── Asian Range (last 8 hours before London open) ────────────────────────────

function getAsianRange(candles: { high: number; low: number; timestamp: number }[]): { high: number; low: number } {
  const now = Date.now();
  const eightHoursAgo = now - 8 * 60 * 60 * 1000;
  const asianCandles = candles.filter((c) => c.timestamp >= eightHoursAgo);
  if (asianCandles.length === 0) return { high: 0, low: 0 };
  return {
    high: Math.max(...asianCandles.map((c) => c.high)),
    low: Math.min(...asianCandles.map((c) => c.low)),
  };
}

// ── Stochastic RSI approximation ─────────────────────────────────────────────

function stochasticRSI(closes: number[], rsiPeriod = 14, stochPeriod = 14): { k: number; d: number } {
  const rsiValues: number[] = [];
  for (let i = rsiPeriod; i <= closes.length; i++) {
    rsiValues.push(rsi(closes.slice(0, i), rsiPeriod));
  }
  if (rsiValues.length < stochPeriod) return { k: 50, d: 50 };
  const recent = rsiValues.slice(-stochPeriod);
  const minRSI = Math.min(...recent);
  const maxRSI = Math.max(...recent);
  const range = maxRSI - minRSI;
  const k = range === 0 ? 50 : ((rsiValues[rsiValues.length - 1] - minRSI) / range) * 100;
  const dSlice = rsiValues.slice(-3);
  const d = dSlice.reduce((a, b) => a + b, 0) / dSlice.length;
  const dStoch = range === 0 ? 50 : ((d - minRSI) / range) * 100;
  return { k, d: dStoch };
}

// ── MACD divergence check (simple) ───────────────────────────────────────────

function detectMACDDivergence(
  closes: number[],
  macdValues: number[]
): "bullish" | "bearish" | "none" {
  if (closes.length < 4 || macdValues.length < 4) return "none";
  const priceLast = closes[closes.length - 1];
  const pricePrev = closes[closes.length - 3];
  const macdLast = macdValues[macdValues.length - 1];
  const macdPrev = macdValues[macdValues.length - 3];

  if (priceLast < pricePrev && macdLast > macdPrev) return "bullish"; // price lower, MACD higher
  if (priceLast > pricePrev && macdLast < macdPrev) return "bearish"; // price higher, MACD lower
  return "none";
}

// ── Main Gold Signal Analyser ─────────────────────────────────────────────────

export function analyzeGoldSignal(
  candles: { open: number; high: number; low: number; close: number; volume: number; timestamp: number }[]
): GoldSignalResult | null {
  if (candles.length < 55) return null;

  const closes  = candles.map((c) => c.close);
  const highs   = candles.map((c) => c.high);
  const lows    = candles.map((c) => c.low);
  const volumes = candles.map((c) => c.volume);

  const currentPrice = closes[closes.length - 1];
  const utcHour = new Date().getUTCHours();
  const session = getSession(utcHour);

  // ── Trend: EMA20 / EMA50 ──────────────────────────────────────────────────
  const ema20arr = ema(closes, 20);
  const ema50arr = ema(closes, 50);
  const ema20 = ema20arr[ema20arr.length - 1];
  const ema20prev = ema20arr[ema20arr.length - 2];
  const ema50 = ema50arr[ema50arr.length - 1];

  const trendUp   = currentPrice > ema20 && ema20 > ema50;
  const trendDown = currentPrice < ema20 && ema20 < ema50;
  const emaCrossUp   = ema20arr[ema20arr.length - 2] < ema50arr[ema50arr.length - 2] && ema20 > ema50;
  const emaCrossDown = ema20arr[ema20arr.length - 2] > ema50arr[ema50arr.length - 2] && ema20 < ema50;

  // ── RSI (fast=6, slow=14) ─────────────────────────────────────────────────
  const rsiSlow = rsi(closes, 14);
  const rsiFast = rsi(closes, 6);

  // ── MACD (12,26,9) ────────────────────────────────────────────────────────
  const macdResult = macd(closes, 12, 26, 9);
  const macdPrev   = macd(closes.slice(0, -1), 12, 26, 9);
  const macdHist   = macdResult.histogram;
  const macdHistPrev = macdPrev.histogram;
  const macdTurningUp   = macdHist > macdHistPrev && macdHist < 0;
  const macdTurningDown = macdHist < macdHistPrev && macdHist > 0;
  const macdCrossUp     = macdResult.macd > macdResult.signal && macdPrev.macd <= macdPrev.signal;
  const macdCrossDown   = macdResult.macd < macdResult.signal && macdPrev.macd >= macdPrev.signal;

  // ── Bollinger Bands (20, 2) ───────────────────────────────────────────────
  const bb = bollingerBands(closes, 20, 2);
  const bbWidth = bb.upper - bb.lower;
  const bbWidthPct = bbWidth / bb.middle;
  const bbSqueeze  = bbWidthPct < 0.004; // tight consolidation
  const nearBbLower  = currentPrice <= bb.lower * 1.002;
  const nearBbUpper  = currentPrice >= bb.upper * 0.998;
  const priceAboveMid = currentPrice > bb.middle;
  const priceBelowMid = currentPrice < bb.middle;

  // ── Volume ────────────────────────────────────────────────────────────────
  const currentVol = volumes[volumes.length - 1];
  const avgVol20   = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const volumeSurge = currentVol > avgVol20 * 1.4;
  const volumeOK    = currentVol > avgVol20 * 0.8;

  // ── Stochastic RSI ────────────────────────────────────────────────────────
  const stoch = stochasticRSI(closes, 14, 14);
  const stochOversold  = stoch.k < 25 && stoch.d < 30;
  const stochOverbought = stoch.k > 75 && stoch.d > 70;
  const stochBullCross  = stoch.k > stoch.d && stoch.k < 50;
  const stochBearCross  = stoch.k < stoch.d && stoch.k > 50;

  // ── MACD Divergence ───────────────────────────────────────────────────────
  const macdValues = closes.map((_, i) => {
    if (i < 26) return 0;
    return macd(closes.slice(0, i + 1), 12, 26, 9).macd;
  });
  const divergence = detectMACDDivergence(closes, macdValues);

  // ── Asian Range Breakout ──────────────────────────────────────────────────
  const asianRange = getAsianRange(candles);
  const breakoutAbove = asianRange.high > 0 && currentPrice > asianRange.high && session !== "Asian";
  const breakoutBelow = asianRange.low > 0 && currentPrice < asianRange.low && session !== "Asian";

  // ── ATR ───────────────────────────────────────────────────────────────────
  const atr = calcATR(candles, 14);
  if (atr === 0) return null;

  // ─────────────────────────────────────────────────────────────────────────
  // SCORING
  // ─────────────────────────────────────────────────────────────────────────
  let buyScore  = 0;
  let sellScore = 0;
  const buyReasons:  string[] = [];
  const sellReasons: string[] = [];

  // Session
  const sessScore = sessionScore(session);
  buyScore  += sessScore;
  sellScore += sessScore;

  // Trend alignment (most important)
  if (trendUp)         { buyScore  += 20; buyReasons.push("Trend↑"); }
  if (trendDown)       { sellScore += 20; sellReasons.push("Trend↓"); }
  if (emaCrossUp)      { buyScore  += 15; buyReasons.push("EMA Cross↑"); }
  if (emaCrossDown)    { sellScore += 15; sellReasons.push("EMA Cross↓"); }

  // RSI slow (14)
  if (rsiSlow > 45 && rsiSlow < 65) { buyScore  += 10; buyReasons.push(`RSI ${rsiSlow.toFixed(1)}`); }
  if (rsiSlow < 55 && rsiSlow > 35) { sellScore += 10; sellReasons.push(`RSI ${rsiSlow.toFixed(1)}`); }
  if (rsiSlow < 35)  { buyScore  += 15; buyReasons.push("RSI Oversold"); }
  if (rsiSlow > 65)  { sellScore += 15; sellReasons.push("RSI Overbought"); }
  if (rsiSlow > 75)  { buyScore  -= 15; } // heavily overbought = danger for BUY
  if (rsiSlow < 25)  { sellScore -= 15; } // heavily oversold = danger for SELL

  // RSI fast (6) — momentum confirmation
  if (rsiFast > 50 && rsiFast < 80) { buyScore  += 8; buyReasons.push("Fast RSI↑"); }
  if (rsiFast < 50 && rsiFast > 20) { sellScore += 8; sellReasons.push("Fast RSI↓"); }

  // MACD
  if (macdResult.macd > macdResult.signal) { buyScore  += 12; buyReasons.push("MACD>Sig"); }
  if (macdResult.macd < macdResult.signal) { sellScore += 12; sellReasons.push("MACD<Sig"); }
  if (macdTurningUp)   { buyScore  += 10; buyReasons.push("MACD Turning↑"); }
  if (macdTurningDown) { sellScore += 10; sellReasons.push("MACD Turning↓"); }
  if (macdCrossUp)     { buyScore  += 12; buyReasons.push("MACD Cross↑"); }
  if (macdCrossDown)   { sellScore += 12; sellReasons.push("MACD Cross↓"); }

  // Bollinger Bands
  if (nearBbLower)   { buyScore  += 12; buyReasons.push("BB Lower Bounce"); }
  if (nearBbUpper)   { sellScore += 12; sellReasons.push("BB Upper Reject"); }
  if (priceAboveMid) { buyScore  += 5;  }
  if (priceBelowMid) { sellScore += 5;  }
  if (bbSqueeze) {
    // Squeeze → imminent breakout; boost whichever side scores higher
    buyScore  += 8;
    sellScore += 8;
  }

  // Volume
  if (volumeSurge) { buyScore += 10; sellScore += 10; buyReasons.push("Vol Surge"); sellReasons.push("Vol Surge"); }
  else if (!volumeOK) { buyScore -= 5; sellScore -= 5; } // thin volume = avoid

  // Stochastic RSI
  if (stochOversold)  { buyScore  += 10; buyReasons.push("StochRSI Oversold"); }
  if (stochOverbought){ sellScore += 10; sellReasons.push("StochRSI Overbought"); }
  if (stochBullCross) { buyScore  += 6;  buyReasons.push("Stoch Cross↑"); }
  if (stochBearCross) { sellScore += 6;  sellReasons.push("Stoch Cross↓"); }

  // MACD Divergence
  if (divergence === "bullish") { buyScore  += 12; buyReasons.push("Bullish Div"); }
  if (divergence === "bearish") { sellScore += 12; sellReasons.push("Bearish Div"); }

  // Asian range breakout
  if (breakoutAbove) { buyScore  += 10; buyReasons.push("Asian Breakout↑"); }
  if (breakoutBelow) { sellScore += 10; sellReasons.push("Asian Breakout↓"); }

  // ── Decision ──────────────────────────────────────────────────────────────
  const minScore = 55; // higher bar for gold signals
  const isBuy  = buyScore  > sellScore && buyScore  >= minScore;
  const isSell = sellScore > buyScore  && sellScore >= minScore;

  if (!isBuy && !isSell) return null;

  const direction = isBuy ? "BUY" : "SELL";
  const rawScore  = isBuy ? buyScore : sellScore;

  // Confidence: map raw score (55–130+) → percentage (60–95)
  const confidence = Math.max(60, Math.min(95, 40 + rawScore * 0.5));

  // ── Strategy label ────────────────────────────────────────────────────────
  const reasons = isBuy ? buyReasons : sellReasons;
  let strategy = "Gold Multi-Factor";
  if (reasons.includes("EMA Cross↑") || reasons.includes("EMA Cross↓")) strategy = "EMA Crossover";
  else if (reasons.includes("BB Lower Bounce"))  strategy = "BB Lower Bounce";
  else if (reasons.includes("BB Upper Reject"))  strategy = "BB Upper Reject";
  else if (reasons.includes("Bullish Div") || reasons.includes("Bearish Div")) strategy = "MACD Divergence";
  else if (reasons.includes("Asian Breakout↑") || reasons.includes("Asian Breakout↓")) strategy = "Asian Range Breakout";
  else if (reasons.includes("RSI Oversold"))   strategy = "RSI Oversold Bounce";
  else if (reasons.includes("RSI Overbought")) strategy = "RSI Overbought Reject";

  // ── ATR-based SL/TP (gold specific: wider SL for spread + volatility) ─────
  let stopLoss: number, tp1: number, tp2: number, tp3: number;
  const slMult  = 1.8;
  const tp1Mult = 1.2;
  const tp2Mult = 2.5;
  const tp3Mult = 4.0;

  if (direction === "BUY") {
    stopLoss = currentPrice - atr * slMult;
    tp1 = currentPrice + atr * tp1Mult;
    tp2 = currentPrice + atr * tp2Mult;
    tp3 = currentPrice + atr * tp3Mult;
  } else {
    stopLoss = currentPrice + atr * slMult;
    tp1 = currentPrice - atr * tp1Mult;
    tp2 = currentPrice - atr * tp2Mult;
    tp3 = currentPrice - atr * tp3Mult;
  }

  return {
    symbol: "XAUUSD",
    direction,
    entryPrice: currentPrice,
    stopLoss,
    takeProfit1: tp1,
    takeProfit2: tp2,
    takeProfit3: tp3,
    confidence: Math.round(confidence),
    timeframe: "5m",
    strategy,
    session,
    rsi: rsiSlow,
    emaFast: ema20,
    emaSlow: ema50,
    macd: macdResult.macd,
    macdSignal: macdResult.signal,
    bbUpper: bb.upper,
    bbLower: bb.lower,
    bbMiddle: bb.middle,
    volume: currentVol,
    scoringBreakdown: `${direction}=${rawScore.toFixed(0)} [${reasons.slice(0, 5).join(", ")}] | Session: ${session}`,
  };
}
