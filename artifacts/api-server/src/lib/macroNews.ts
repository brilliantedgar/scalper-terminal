import { logger } from "./logger";

export interface EconomicEvent {
  date: string;
  name: string;
  impact: "HIGH" | "MEDIUM" | "LOW";
  description: string;
  type: "FOMC" | "NFP" | "CPI" | "PPI" | "GDP" | "FOMC_MINUTES" | "OTHER";
}

export interface FearGreedData {
  value: number;
  classification: string;
  timestamp: string;
}

export interface MacroSentiment {
  fearGreed: FearGreedData | null;
  upcomingEvents: EconomicEvent[];
  todayEvents: EconomicEvent[];
  sentimentBias: "BULLISH" | "BEARISH" | "NEUTRAL";
  confidenceModifier: number;
  cryptoImpact: string;
  goldImpact: string;
  summary: string;
  fetchedAt: string;
}

// ── Economic Calendar ────────────────────────────────────────────────────────
// FOMC meeting decision dates (second day of the 2-day meeting) 2025-2026
const FOMC_DECISION_DATES: string[] = [
  "2025-01-29", "2025-03-19", "2025-05-07", "2025-06-18",
  "2025-07-30", "2025-09-17", "2025-10-29", "2025-12-10",
  "2026-01-28", "2026-03-19", "2026-04-29", "2026-06-10",
  "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09",
];

// FOMC minutes are released ~3 weeks after each meeting
const FOMC_MINUTES_DATES: string[] = [
  "2025-02-19", "2025-04-09", "2025-05-28", "2025-07-09",
  "2025-08-20", "2025-10-08", "2025-11-19", "2025-12-31",
  "2026-02-18", "2026-04-08", "2026-05-20", "2026-07-01",
];

// CPI release dates (US Bureau of Labor Statistics)
const CPI_DATES: string[] = [
  "2025-01-15", "2025-02-12", "2025-03-12", "2025-04-10",
  "2025-05-13", "2025-06-11", "2025-07-15", "2025-08-12",
  "2025-09-10", "2025-10-15", "2025-11-12", "2025-12-10",
  "2026-01-14", "2026-02-11", "2026-03-11", "2026-04-10",
  "2026-05-13", "2026-06-10", "2026-07-14",
];

// PPI release dates (a week before or after CPI roughly)
const PPI_DATES: string[] = [
  "2025-01-14", "2025-02-13", "2025-03-13", "2025-04-11",
  "2025-05-15", "2025-06-12", "2025-07-15", "2025-08-14",
  "2025-09-11", "2025-10-14", "2025-11-13", "2025-12-11",
  "2026-01-15", "2026-02-12", "2026-03-12", "2026-04-11",
];

// NFP = first Friday of each month (US Non-Farm Payrolls)
function getFirstFridayOfMonth(year: number, month: number): string {
  const d = new Date(year, month - 1, 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
}

function buildNFPDates(): string[] {
  const dates: string[] = [];
  for (let y = 2025; y <= 2026; y++) {
    for (let m = 1; m <= 12; m++) {
      dates.push(getFirstFridayOfMonth(y, m));
    }
  }
  return dates;
}

const NFP_DATES = buildNFPDates();

function buildCalendar(): EconomicEvent[] {
  const events: EconomicEvent[] = [];

  for (const date of FOMC_DECISION_DATES) {
    events.push({
      date,
      name: "FOMC Rate Decision",
      impact: "HIGH",
      type: "FOMC",
      description: "Federal Open Market Committee interest rate decision. High crypto volatility expected.",
    });
  }

  for (const date of FOMC_MINUTES_DATES) {
    events.push({
      date,
      name: "FOMC Meeting Minutes",
      impact: "MEDIUM",
      type: "FOMC_MINUTES",
      description: "Detailed minutes from the prior FOMC meeting. Can move markets on hawkish/dovish tone.",
    });
  }

  for (const date of NFP_DATES) {
    events.push({
      date,
      name: "Non-Farm Payrolls (NFP)",
      impact: "HIGH",
      type: "NFP",
      description: "US jobs report. Stronger-than-expected = bearish for crypto (risk-off). Weaker = bullish.",
    });
  }

  for (const date of CPI_DATES) {
    events.push({
      date,
      name: "US CPI Inflation",
      impact: "HIGH",
      type: "CPI",
      description: "US Consumer Price Index. Hot CPI = Fed stays hawkish = bearish crypto. Cool CPI = bullish.",
    });
  }

  for (const date of PPI_DATES) {
    events.push({
      date,
      name: "US PPI (Producer Prices)",
      impact: "MEDIUM",
      type: "PPI",
      description: "Producer price inflation, leading indicator for CPI. Moves risk assets moderately.",
    });
  }

  return events;
}

const ECONOMIC_CALENDAR = buildCalendar();

function toDateStr(d: Date): string {
  return d.toISOString().split("T")[0];
}

export function getUpcomingEvents(daysAhead = 7): EconomicEvent[] {
  const today = toDateStr(new Date());
  const future = toDateStr(new Date(Date.now() + daysAhead * 86400000));
  return ECONOMIC_CALENDAR.filter((e) => e.date >= today && e.date <= future).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

export function getTodayEvents(): EconomicEvent[] {
  const today = toDateStr(new Date());
  return ECONOMIC_CALENDAR.filter((e) => e.date === today);
}

// ── Fear & Greed Index ───────────────────────────────────────────────────────
let fearGreedCache: { data: FearGreedData; cachedAt: number } | null = null;
const FEAR_GREED_TTL_MS = 15 * 60 * 1000; // 15 min

export async function getFearAndGreedIndex(): Promise<FearGreedData | null> {
  if (fearGreedCache && Date.now() - fearGreedCache.cachedAt < FEAR_GREED_TTL_MS) {
    return fearGreedCache.data;
  }
  try {
    const res = await fetch("https://api.alternative.me/fng/?limit=1", {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json() as { data: { value: string; value_classification: string; timestamp: string }[] };
    const d = json.data[0];
    const data: FearGreedData = {
      value: parseInt(d.value, 10),
      classification: d.value_classification,
      timestamp: d.timestamp,
    };
    fearGreedCache = { data, cachedAt: Date.now() };
    logger.info({ fng: data.value, label: data.classification }, "Fear & Greed fetched");
    return data;
  } catch (err) {
    logger.warn({ err }, "Could not fetch Fear & Greed index");
    return fearGreedCache?.data ?? null;
  }
}

// ── Macro Sentiment Composer ─────────────────────────────────────────────────
let macroCache: { data: MacroSentiment; cachedAt: number } | null = null;
const MACRO_TTL_MS = 10 * 60 * 1000; // 10 min

export async function getMacroSentiment(): Promise<MacroSentiment> {
  if (macroCache && Date.now() - macroCache.cachedAt < MACRO_TTL_MS) {
    return macroCache.data;
  }

  const [fearGreed, todayEvents, upcomingEvents] = await Promise.all([
    getFearAndGreedIndex(),
    Promise.resolve(getTodayEvents()),
    Promise.resolve(getUpcomingEvents(7)),
  ]);

  let confidenceModifier = 0;
  let sentimentBias: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
  const summaryParts: string[] = [];

  // ── Fear & Greed impact ──────────────────────────────────────────────────
  if (fearGreed) {
    const v = fearGreed.value;
    if (v <= 20) {
      confidenceModifier -= 5;
      sentimentBias = "BEARISH";
      summaryParts.push(`Extreme Fear (${v}) — markets deeply risk-off`);
    } else if (v <= 40) {
      confidenceModifier -= 2;
      sentimentBias = "BEARISH";
      summaryParts.push(`Fear (${v}) — cautious crypto environment`);
    } else if (v <= 60) {
      sentimentBias = "NEUTRAL";
      summaryParts.push(`Neutral sentiment (${v})`);
    } else if (v <= 80) {
      confidenceModifier += 3;
      sentimentBias = "BULLISH";
      summaryParts.push(`Greed (${v}) — bullish crypto momentum`);
    } else {
      confidenceModifier += 2;
      sentimentBias = "BULLISH";
      summaryParts.push(`Extreme Greed (${v}) — potential overbought risk`);
    }
  }

  // ── Today's high-impact events ───────────────────────────────────────────
  const highImpactToday = todayEvents.filter((e) => e.impact === "HIGH");
  if (highImpactToday.length > 0) {
    confidenceModifier -= 12;
    summaryParts.push(`⚠️ HIGH-IMPACT event TODAY: ${highImpactToday.map((e) => e.name).join(", ")} — extreme caution`);
  }

  // ── Imminent high-impact events (within 24h) ─────────────────────────────
  const tomorrow = toDateStr(new Date(Date.now() + 86400000));
  const tomorrowHighImpact = upcomingEvents.filter(
    (e) => e.date === tomorrow && e.impact === "HIGH"
  );
  if (tomorrowHighImpact.length > 0 && highImpactToday.length === 0) {
    confidenceModifier -= 6;
    summaryParts.push(`⚡ Major event TOMORROW: ${tomorrowHighImpact.map((e) => e.name).join(", ")}`);
  }

  const cryptoImpact = buildCryptoImpact(fearGreed, todayEvents, upcomingEvents);
  const goldImpact   = buildGoldImpact(fearGreed, todayEvents, upcomingEvents);

  const result: MacroSentiment = {
    fearGreed,
    upcomingEvents,
    todayEvents,
    sentimentBias,
    confidenceModifier: Math.max(-20, Math.min(10, confidenceModifier)),
    cryptoImpact,
    goldImpact,
    summary: summaryParts.length > 0 ? summaryParts.join(" | ") : "No major macro catalysts",
    fetchedAt: new Date().toISOString(),
  };

  macroCache = { data: result, cachedAt: Date.now() };
  return result;
}

function buildCryptoImpact(
  fearGreed: FearGreedData | null,
  todayEvents: EconomicEvent[],
  upcoming: EconomicEvent[]
): string {
  const parts: string[] = [];
  if (todayEvents.some((e) => e.type === "FOMC")) parts.push("FOMC rate decision today — expect extreme volatility in BTC/ETH");
  if (todayEvents.some((e) => e.type === "NFP")) parts.push("NFP today — strong jobs = risk-off pressure on crypto");
  if (todayEvents.some((e) => e.type === "CPI")) parts.push("CPI today — hot inflation = Fed hawkish = BTC bearish");

  const next = upcoming.find((e) => e.impact === "HIGH" && e.date > toDateStr(new Date()));
  if (next) parts.push(`Next major event: ${next.name} on ${next.date}`);

  if (fearGreed) {
    if (fearGreed.value < 30) parts.push("Capitulation territory — watch for reversal bounces");
    if (fearGreed.value > 75) parts.push("Euphoria risk — overbought signals more reliable");
  }

  return parts.length > 0 ? parts.join(". ") : "Macro environment is calm — technicals dominate.";
}

function buildGoldImpact(
  fearGreed: FearGreedData | null,
  todayEvents: EconomicEvent[],
  upcoming: EconomicEvent[]
): string {
  const parts: string[] = [];

  // Gold reacts OPPOSITE to crypto on risk sentiment
  if (todayEvents.some((e) => e.type === "FOMC"))
    parts.push("FOMC today — rate hike = initial gold sell-off; hold for reversal. Dovish = strong gold BUY.");
  if (todayEvents.some((e) => e.type === "NFP"))
    parts.push("NFP today — strong jobs = USD up = gold down. Weak jobs = gold rally.");
  if (todayEvents.some((e) => e.type === "CPI"))
    parts.push("CPI today — hot CPI = inflation hedge demand but Fed hawks; wait for first move to confirm direction.");
  if (todayEvents.some((e) => e.type === "PPI"))
    parts.push("PPI today — upstream inflation signal; moderate gold impact.");
  if (todayEvents.some((e) => e.type === "FOMC_MINUTES"))
    parts.push("FOMC Minutes today — hawkish tone = gold pressure; dovish wording = gold lift.");

  const next = upcoming.find((e) => e.impact === "HIGH" && e.date > toDateStr(new Date()));
  if (next) parts.push(`Next major gold catalyst: ${next.name} on ${next.date}.`);

  if (fearGreed) {
    const v = fearGreed.value;
    if (v <= 25) parts.push("Extreme Fear in markets — safe-haven demand supports GOLD BUY.");
    else if (v <= 40) parts.push("Market fear environment — mild safe-haven bid for gold.");
    else if (v >= 80) parts.push("Extreme Greed — risk-on flows reduce gold demand; SELL bias for gold.");
    else if (v >= 65) parts.push("Greed reading — risk-on headwinds for gold; lighter BUY signals.");
  }

  return parts.length > 0
    ? parts.join(" ")
    : "No major gold catalysts — technicals dominate. London session breakouts most reliable.";
}

// ── Crypto directional modifier (risk-on/risk-off = crypto follows) ───────────
export function getDirectionalModifier(
  macro: MacroSentiment,
  direction: "BUY" | "SELL"
): number {
  let modifier = macro.confidenceModifier;

  if (macro.fearGreed) {
    const v = macro.fearGreed.value;
    // Fear favors SELL crypto, Greed favors BUY crypto
    if (direction === "BUY" && v <= 25) modifier -= 8;
    if (direction === "BUY" && v >= 75) modifier += 5;
    if (direction === "SELL" && v <= 25) modifier += 5;
    if (direction === "SELL" && v >= 75) modifier -= 5;
  }

  return Math.max(-20, Math.min(10, modifier));
}

// ── Gold directional modifier (safe-haven = INVERSE to crypto) ───────────────
export function getGoldDirectionalModifier(
  macro: MacroSentiment,
  direction: "BUY" | "SELL"
): number {
  let modifier = 0;

  // Event penalty — avoid trading XAU/USD around major news
  const highImpactToday = macro.todayEvents.filter((e) => e.impact === "HIGH");
  if (highImpactToday.some((e) => ["FOMC", "NFP"].includes(e.type))) {
    modifier -= 15; // FOMC & NFP = most volatile for gold
  } else if (highImpactToday.some((e) => ["CPI", "PPI"].includes(e.type))) {
    modifier -= 10;
  } else if (highImpactToday.length > 0) {
    modifier -= 6;
  }

  // Tomorrow warning
  const tomorrow = toDateStr(new Date(Date.now() + 86400000));
  const tomorrowHigh = macro.upcomingEvents.filter((e) => e.date === tomorrow && e.impact === "HIGH");
  if (tomorrowHigh.length > 0 && highImpactToday.length === 0) modifier -= 5;

  // Fear & Greed — gold is a SAFE HAVEN so fear = bullish gold, greed = bearish gold
  if (macro.fearGreed) {
    const v = macro.fearGreed.value;
    if (direction === "BUY") {
      if (v <= 20) modifier += 10;       // Extreme Fear → strong safe-haven buy
      else if (v <= 40) modifier += 5;   // Fear → mild safe-haven demand
      else if (v >= 80) modifier -= 8;   // Extreme Greed → risk-on, gold sells off
      else if (v >= 65) modifier -= 4;   // Greed → mild headwind
    } else { // SELL gold
      if (v >= 80) modifier += 8;        // Extreme Greed → gold sells off, SELL confirmed
      else if (v >= 65) modifier += 4;   // Greed → mild SELL support
      else if (v <= 20) modifier -= 8;   // Extreme Fear → safe-haven bid opposes SELL
      else if (v <= 40) modifier -= 4;   // Fear → mild headwind for SELL
    }
  }

  return Math.max(-20, Math.min(12, modifier));
}
