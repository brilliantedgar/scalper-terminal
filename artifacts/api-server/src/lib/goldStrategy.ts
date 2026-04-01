/**
 * XAU/USD Specialized Scalping Strategy — High-Accuracy Edition
 *
 * Strategy pillars:
 *  1. Session filter       – London/NY sessions preferred; Asian penalised
 *  2. Trend + Slope        – EMA20/50 alignment + EMA direction (slope)
 *  3. Trend Strength       – ADX(14) > 18 required; bonus for ADX > 28
 *  4. Dual RSI             – Fast RSI(6) momentum + Slow RSI(14) zone
 *  5. MACD                 – Histogram turn + signal cross + divergence
 *  6. Bollinger Bands      – Lower bounce / upper rejection / squeeze break
 *  7. Volume               – 1.4× average required for full score
 *  8. Stochastic RSI       – Oversold/overbought + K/D cross
 *  9. Candlestick patterns – Pin bars and engulfing candles at key levels
 * 10. Asian range breakout – London breaks of Asian session range
 * 11. ATR volatility gate  – Skip signals when market is too quiet
 * 12. Confluence gate      – Minimum 3 confirming factors required
 * 13. Macro filter         – Blocks/penalises near FOMC, NFP, CPI (in engine)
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
  if (utcHour >= 13 && utcHour < 17) return "Overlap";
  if (utcHour >= 8  && utcHour < 17) return "London";
  if (utcHour >= 17 && utcHour < 22) return "New York";
  if (utcHour >= 0  && utcHour < 8)  return "Asian";
  return "Off";
}

function sessionScore(session: Session): number {
  switch (session) {
    case "Overlap":  return 15;
    case "London":   return 10;
    case "New York": return 8;
    case "Asian":    return -10;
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
      Math.abs(candles[i].low  - candles[i - 1].close)
    );
    trs.push(tr);
  }
  const slice = trs.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

// ── ADX (Average Directional Index) ──────────────────────────────────────────
// Measures trend strength irrespective of direction (0–100).
// ADX > 18 = trending; > 28 = strong trend; > 40 = very strong trend.

function calcADX(
  candles: { high: number; low: number; close: number }[],
  period = 14
): number {
  if (candles.length < period * 2 + 5) return 20;

  const dmPlus: number[]  = [];
  const dmMinus: number[] = [];
  const atrRaw: number[]  = [];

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

  // Wilder smoothing
  const wilderSmooth = (arr: number[], p: number): number[] => {
    const res: number[] = [];
    let s = arr.slice(0, p).reduce((a, b) => a + b, 0);
    res.push(s);
    for (let i = p; i < arr.length; i++) {
      s = s - s / p + arr[i];
      res.push(s);
    }
    return res;
  };

  const sDMPlus  = wilderSmooth(dmPlus,  period);
  const sDMMinus = wilderSmooth(dmMinus, period);
  const sATR     = wilderSmooth(atrRaw,  period);

  const diPlus  = sDMPlus.map((v, i) => sATR[i] === 0 ? 0 : (v / sATR[i]) * 100);
  const diMinus = sDMMinus.map((v, i) => sATR[i] === 0 ? 0 : (v / sATR[i]) * 100);

  const dx = diPlus.map((v, i) => {
    const sum = v + diMinus[i];
    return sum === 0 ? 0 : (Math.abs(v - diMinus[i]) / sum) * 100;
  });

  // ADX = smoothed DX
  let adx = dx.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < dx.length; i++) {
    adx = (adx * (period - 1) + dx[i]) / period;
  }
  return isNaN(adx) ? 20 : adx;
}

// ── Candlestick Patterns ──────────────────────────────────────────────────────

function detectPinBar(
  candles: { open: number; high: number; low: number; close: number }[]
): "bullish" | "bearish" | "none" {
  const c = candles[candles.length - 1];
  const body  = Math.abs(c.close - c.open);
  const range = c.high - c.low;
  if (range === 0 || body === 0) return "none";

  const upperWick = c.high - Math.max(c.open, c.close);
  const lowerWick = Math.min(c.open, c.close) - c.low;

  // Bullish: hammer — long lower wick ≥ 2.5× body, tiny upper wick, body in top 35%
  if (lowerWick >= body * 2.5 && upperWick <= body * 0.6 && body <= range * 0.35) return "bullish";
  // Bearish: shooting star — long upper wick ≥ 2.5× body, tiny lower wick
  if (upperWick >= body * 2.5 && lowerWick <= body * 0.6 && body <= range * 0.35) return "bearish";
  return "none";
}

function detectEngulfing(
  candles: { open: number; high: number; low: number; close: number }[]
): "bullish" | "bearish" | "none" {
  if (candles.length < 2) return "none";
  const curr = candles[candles.length - 1];
  const prev = candles[candles.length - 2];

  const currBody = Math.abs(curr.close - curr.open);
  const prevBody = Math.abs(prev.close - prev.open);
  if (prevBody === 0 || currBody < prevBody * 1.1) return "none"; // must be larger body

  // Bullish engulfing: prev is bearish, curr is bullish and fully engulfs prev body
  if (prev.close < prev.open && curr.close > curr.open &&
      curr.open <= prev.close && curr.close >= prev.open) return "bullish";
  // Bearish engulfing: prev is bullish, curr is bearish and fully engulfs prev body
  if (prev.close > prev.open && curr.close < curr.open &&
      curr.open >= prev.close && curr.close <= prev.open) return "bearish";
  return "none";
}

// ── Asian Range (last 8 hours before London open) ────────────────────────────

function getAsianRange(
  candles: { high: number; low: number; timestamp: number }[]
): { high: number; low: number } {
  const now = Date.now();
  const eightHoursAgo = now - 8 * 60 * 60 * 1000;
  const asianCandles = candles.filter((c) => c.timestamp >= eightHoursAgo);
  if (asianCandles.length === 0) return { high: 0, low: 0 };
  return {
    high: Math.max(...asianCandles.map((c) => c.high)),
    low:  Math.min(...asianCandles.map((c) => c.low)),
  };
}

// ── Stochastic RSI ─────────────────────────────────────────────────────────

function stochasticRSI(
  closes: number[],
  rsiPeriod = 14,
  stochPeriod = 14
): { k: number; d: number } {
  const rsiValues: number[] = [];
  for (let i = rsiPeriod; i <= closes.length; i++) {
    rsiValues.push(rsi(closes.slice(0, i), rsiPeriod));
  }
  if (rsiValues.length < stochPeriod) return { k: 50, d: 50 };
  const recent = rsiValues.slice(-stochPeriod);
  const minRSI  = Math.min(...recent);
  const maxRSI  = Math.max(...recent);
  const range   = maxRSI - minRSI;
  const k = range === 0 ? 50 : ((rsiValues[rsiValues.length - 1] - minRSI) / range) * 100;
  const dSlice  = rsiValues.slice(-3);
  const d       = dSlice.reduce((a, b) => a + b, 0) / dSlice.length;
  const dStoch  = range === 0 ? 50 : ((d - minRSI) / range) * 100;
  return { k, d: dStoch };
}

// ── MACD Divergence ───────────────────────────────────────────────────────────

function detectMACDDivergence(
  closes: number[],
  macdValues: number[]
): "bullish" | "bearish" | "none" {
  if (closes.length < 6 || macdValues.length < 6) return "none";
  const priceLast = closes[closes.length - 1];
  const pricePrev = closes[closes.length - 4];
  const macdLast  = macdValues[macdValues.length - 1];
  const macdPrev  = macdValues[macdValues.length - 4];

  if (priceLast < pricePrev && macdLast > macdPrev) return "bullish";
  if (priceLast > pricePrev && macdLast < macdPrev) return "bearish";
  return "none";
}

// ── Main Gold Signal Analyser ─────────────────────────────────────────────────

export function analyzeGoldSignal(
  candles: { open: number; high: number; low: number; close: number; volume: number; timestamp: number }[]
): GoldSignalResult | null {
  if (candles.length < 60) return null;

  const closes  = candles.map((c) => c.close);
  const highs   = candles.map((c) => c.high);
  const lows    = candles.map((c) => c.low);
  const volumes = candles.map((c) => c.volume);

  const currentPrice = closes[closes.length - 1];
  const utcHour = new Date().getUTCHours();
  const session = getSession(utcHour);

  // ── ATR ────────────────────────────────────────────────────────────────────
  const atr = calcATR(candles, 14);
  if (atr === 0) return null;

  // ATR volatility gate: skip signals when market is too quiet
  // (gold on 5m should have ATR ≥ 0.06% of price = ~$2.8 at $4700)
  const atrPct = atr / currentPrice;
  if (atrPct < 0.0004) return null; // too quiet, avoid noise

  // ── ADX — Trend Strength ──────────────────────────────────────────────────
  const adx = calcADX(candles, 14);

  // ── Trend: EMA20 / EMA50 + slope ─────────────────────────────────────────
  const ema20arr = ema(closes, 20);
  const ema50arr = ema(closes, 50);
  const ema20      = ema20arr[ema20arr.length - 1];
  const ema20prev  = ema20arr[ema20arr.length - 3]; // 3 bars back for slope
  const ema50      = ema50arr[ema50arr.length - 1];
  const ema50prev  = ema50arr[ema50arr.length - 3];

  const trendUp   = currentPrice > ema20 && ema20 > ema50;
  const trendDown = currentPrice < ema20 && ema20 < ema50;
  const ema20RisingFast   = ema20 > ema20prev * 1.0001; // EMA sloping up
  const ema20FallingFast  = ema20 < ema20prev * 0.9999; // EMA sloping down
  const emaCrossUp   = ema20arr[ema20arr.length - 2] < ema50arr[ema50arr.length - 2] && ema20 > ema50;
  const emaCrossDown = ema20arr[ema20arr.length - 2] > ema50arr[ema50arr.length - 2] && ema20 < ema50;

  // ── RSI (fast=6, slow=14) ─────────────────────────────────────────────────
  const rsiSlow    = rsi(closes, 14);
  const rsiSlowArr = closes.map((_, i) => i >= 14 ? rsi(closes.slice(0, i + 1), 14) : 50);
  const rsiPrev    = rsiSlowArr[rsiSlowArr.length - 2];
  const rsiExitingOversold   = rsiPrev < 32 && rsiSlow >= 32; // RSI recovering
  const rsiExitingOverbought = rsiPrev > 68 && rsiSlow <= 68;
  const rsiFast = rsi(closes, 6);

  // ── MACD (12,26,9) ────────────────────────────────────────────────────────
  const macdResult   = macd(closes, 12, 26, 9);
  const macdPrevCalc = macd(closes.slice(0, -1), 12, 26, 9);
  const macdHist     = macdResult.histogram;
  const macdHistPrev = macdPrevCalc.histogram;
  const macdTurningUp   = macdHist > macdHistPrev && macdHist < 0;
  const macdTurningDown = macdHist < macdHistPrev && macdHist > 0;
  const macdCrossUp     = macdResult.macd > macdResult.signal && macdPrevCalc.macd <= macdPrevCalc.signal;
  const macdCrossDown   = macdResult.macd < macdResult.signal && macdPrevCalc.macd >= macdPrevCalc.signal;

  // ── Bollinger Bands (20, 2) ───────────────────────────────────────────────
  const bb = bollingerBands(closes, 20, 2);
  const bbWidth    = bb.upper - bb.lower;
  const bbWidthPct = bbWidth / bb.middle;
  const bbSqueeze  = bbWidthPct < 0.004;
  const nearBbLower  = currentPrice <= bb.lower * 1.0015;
  const nearBbUpper  = currentPrice >= bb.upper * 0.9985;
  const priceAboveMid = currentPrice > bb.middle;
  const priceBelowMid = currentPrice < bb.middle;

  // ── Volume ────────────────────────────────────────────────────────────────
  const currentVol = volumes[volumes.length - 1];
  const avgVol20   = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
  const volumeSurge = currentVol > avgVol20 * 1.5;
  const volumeOK    = currentVol > avgVol20 * 0.75;

  // ── Stochastic RSI ────────────────────────────────────────────────────────
  const stoch = stochasticRSI(closes, 14, 14);
  const stochOversold   = stoch.k < 22 && stoch.d < 28;
  const stochOverbought = stoch.k > 78 && stoch.d > 72;
  const stochBullCross  = stoch.k > stoch.d && stoch.k < 55;
  const stochBearCross  = stoch.k < stoch.d && stoch.k > 45;

  // ── MACD Divergence ───────────────────────────────────────────────────────
  const macdValues = closes.map((_, i) => {
    if (i < 26) return 0;
    return macd(closes.slice(0, i + 1), 12, 26, 9).macd;
  });
  const divergence = detectMACDDivergence(closes, macdValues);

  // ── Candlestick Patterns ──────────────────────────────────────────────────
  const pinBar    = detectPinBar(candles);
  const engulfing = detectEngulfing(candles);

  // ── Asian Range Breakout ──────────────────────────────────────────────────
  const asianRange   = getAsianRange(candles);
  const breakoutAbove = asianRange.high > 0 && currentPrice > asianRange.high && session !== "Asian";
  const breakoutBelow = asianRange.low  > 0 && currentPrice < asianRange.low  && session !== "Asian";

  // ─────────────────────────────────────────────────────────────────────────
  // SCORING
  // ─────────────────────────────────────────────────────────────────────────
  let buyScore  = 0;
  let sellScore = 0;
  const buyReasons:  string[] = [];
  const sellReasons: string[] = [];

  // Session (applied to both)
  const sessScore = sessionScore(session);
  buyScore  += sessScore;
  sellScore += sessScore;

  // ADX trend strength gate
  if (adx >= 28) { buyScore += 18; sellScore += 18; buyReasons.push(`ADX ${adx.toFixed(0)}`); sellReasons.push(`ADX ${adx.toFixed(0)}`); }
  else if (adx >= 18) { buyScore += 10; sellScore += 10; }
  else { buyScore -= 8; sellScore -= 8; } // ranging market — penalise

  // Trend alignment (most important factor)
  if (trendUp)   { buyScore  += 22; buyReasons.push("Trend↑"); }
  if (trendDown) { sellScore += 22; sellReasons.push("Trend↓"); }
  if (emaCrossUp)   { buyScore  += 18; buyReasons.push("EMA Cross↑"); }
  if (emaCrossDown) { sellScore += 18; sellReasons.push("EMA Cross↓"); }

  // EMA slope confirmation
  if (ema20RisingFast)  { buyScore  += 8; buyReasons.push("EMA Slope↑"); }
  if (ema20FallingFast) { sellScore += 8; sellReasons.push("EMA Slope↓"); }

  // RSI slow (14) — zone scoring
  if (rsiSlow > 45 && rsiSlow < 65)  { buyScore  += 10; buyReasons.push(`RSI ${rsiSlow.toFixed(1)}`); }
  if (rsiSlow < 55 && rsiSlow > 35)  { sellScore += 10; sellReasons.push(`RSI ${rsiSlow.toFixed(1)}`); }
  if (rsiSlow < 35)  { buyScore  += 15; buyReasons.push("RSI Oversold"); }
  if (rsiSlow > 65)  { sellScore += 15; sellReasons.push("RSI Overbought"); }
  if (rsiExitingOversold)   { buyScore  += 10; buyReasons.push("RSI Exit Oversold"); }
  if (rsiExitingOverbought) { sellScore += 10; sellReasons.push("RSI Exit Overbought"); }
  if (rsiSlow > 80)  { buyScore  -= 20; } // dangerously overbought
  if (rsiSlow < 20)  { sellScore -= 20; } // dangerously oversold

  // RSI fast (6) — momentum
  if (rsiFast > 50 && rsiFast < 82) { buyScore  += 8; buyReasons.push("Fast RSI↑"); }
  if (rsiFast < 50 && rsiFast > 18) { sellScore += 8; sellReasons.push("Fast RSI↓"); }

  // MACD
  if (macdResult.macd > macdResult.signal) { buyScore  += 12; buyReasons.push("MACD>Sig"); }
  if (macdResult.macd < macdResult.signal) { sellScore += 12; sellReasons.push("MACD<Sig"); }
  if (macdTurningUp)   { buyScore  += 10; buyReasons.push("MACD Turn↑"); }
  if (macdTurningDown) { sellScore += 10; sellReasons.push("MACD Turn↓"); }
  if (macdCrossUp)     { buyScore  += 14; buyReasons.push("MACD Cross↑"); }
  if (macdCrossDown)   { sellScore += 14; sellReasons.push("MACD Cross↓"); }

  // Bollinger Bands
  if (nearBbLower)   { buyScore  += 14; buyReasons.push("BB Bounce"); }
  if (nearBbUpper)   { sellScore += 14; sellReasons.push("BB Reject"); }
  if (priceAboveMid) { buyScore  += 5; }
  if (priceBelowMid) { sellScore += 5; }
  if (bbSqueeze)     { buyScore  += 8; sellScore += 8; }

  // Volume
  if (volumeSurge)      { buyScore += 12; sellScore += 12; buyReasons.push("Vol Surge"); sellReasons.push("Vol Surge"); }
  else if (!volumeOK)   { buyScore -= 8;  sellScore -= 8; }

  // Stochastic RSI
  if (stochOversold)   { buyScore  += 12; buyReasons.push("StochRSI OS"); }
  if (stochOverbought) { sellScore += 12; sellReasons.push("StochRSI OB"); }
  if (stochBullCross)  { buyScore  += 7;  buyReasons.push("Stoch↑"); }
  if (stochBearCross)  { sellScore += 7;  sellReasons.push("Stoch↓"); }

  // MACD Divergence
  if (divergence === "bullish") { buyScore  += 14; buyReasons.push("Bullish Div"); }
  if (divergence === "bearish") { sellScore += 14; sellReasons.push("Bearish Div"); }

  // Candlestick patterns
  if (pinBar    === "bullish") { buyScore  += 14; buyReasons.push("Pin Bar↑"); }
  if (pinBar    === "bearish") { sellScore += 14; sellReasons.push("Pin Bar↓"); }
  if (engulfing === "bullish") { buyScore  += 12; buyReasons.push("Engulfing↑"); }
  if (engulfing === "bearish") { sellScore += 12; sellReasons.push("Engulfing↓"); }

  // Asian range breakout
  if (breakoutAbove) { buyScore  += 12; buyReasons.push("Asian BO↑"); }
  if (breakoutBelow) { sellScore += 12; sellReasons.push("Asian BO↓"); }

  // ── Decision ──────────────────────────────────────────────────────────────
  const minScore = 65; // higher accuracy bar for gold
  const isBuy    = buyScore  > sellScore && buyScore  >= minScore;
  const isSell   = sellScore > buyScore  && sellScore >= minScore;

  if (!isBuy && !isSell) return null;

  const direction = isBuy ? "BUY" : "SELL";
  const rawScore  = isBuy ? buyScore : sellScore;
  const reasons   = isBuy ? buyReasons : sellReasons;

  // Confluence gate: require at least 3 confirming reasons
  if (reasons.length < 3) return null;

  // Confidence: map score (65–150+) → percentage (62–95)
  const confidence = Math.max(62, Math.min(95, 38 + rawScore * 0.43));

  // ── Strategy label ────────────────────────────────────────────────────────
  let strategy = "Gold Multi-Factor";
  if (reasons.includes("EMA Cross↑") || reasons.includes("EMA Cross↓"))     strategy = "EMA Crossover";
  else if (reasons.includes("BB Bounce"))                                     strategy = "BB Lower Bounce";
  else if (reasons.includes("BB Reject"))                                     strategy = "BB Upper Reject";
  else if (reasons.includes("Bullish Div") || reasons.includes("Bearish Div")) strategy = "MACD Divergence";
  else if (reasons.includes("Asian BO↑")  || reasons.includes("Asian BO↓"))  strategy = "Asian Range Breakout";
  else if (reasons.includes("RSI Oversold"))                                  strategy = "RSI Oversold Bounce";
  else if (reasons.includes("RSI Overbought"))                                strategy = "RSI Overbought Reject";
  else if (reasons.includes("Pin Bar↑")   || reasons.includes("Pin Bar↓"))   strategy = "Pin Bar";
  else if (reasons.includes("Engulfing↑") || reasons.includes("Engulfing↓")) strategy = "Engulfing Pattern";

  // ── ATR-based SL/TP ───────────────────────────────────────────────────────
  // Gold needs wider SL (1.8× ATR) to absorb spread; TP uses progressive R:R.
  const slMult  = 1.8;
  const tp1Mult = 1.2;   // R:R 0.67 (conservative TP1 for partials)
  const tp2Mult = 2.5;   // R:R 1.39
  const tp3Mult = 4.0;   // R:R 2.22

  let stopLoss: number, tp1: number, tp2: number, tp3: number;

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
    scoringBreakdown: `${direction}=${rawScore.toFixed(0)} ADX=${adx.toFixed(1)} [${reasons.slice(0, 6).join(", ")}] | ${session}`,
  };
}
