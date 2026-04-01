import { logger } from "./logger";

export interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  timestamp: number;
}

const SYMBOL_BASE_PRICES: Record<string, number> = {
  XAUUSD:  3120,
  BTCUSDT: 83000,
  ETHUSDT: 1800,
  BNBUSDT: 590,
};

// ── Shared TradingView scanner types ─────────────────────────────────────────

interface TVQuote {
  close: number;
  open:  number;
  high:  number;
  low:   number;
}

interface TVCache {
  data:     TVQuote;
  cachedAt: number;
}

const TV_CACHE_TTL_MS = 30 * 1000; // 30 seconds

async function queryTradingViewScanner(
  tickers: string[],
  scannerHost: "global" | "crypto" = "global"
): Promise<Map<string, TVQuote>> {
  const url = `https://scanner.tradingview.com/${scannerHost}/scan`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Origin":     "https://www.tradingview.com",
      "Referer":    "https://www.tradingview.com/",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    },
    body: JSON.stringify({
      symbols: { tickers, query: { types: [] } },
      columns: ["close", "open", "high", "low"],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`TradingView ${scannerHost}/scan HTTP ${res.status}`);
  const json = await res.json() as {
    data?: Array<{ s: string; d: [number, number, number, number] }>;
  };
  const result = new Map<string, TVQuote>();
  for (const entry of json.data ?? []) {
    if (entry.d[0] == null) continue;
    result.set(entry.s, {
      close: entry.d[0],
      open:  entry.d[1] ?? entry.d[0],
      high:  entry.d[2] ?? entry.d[0],
      low:   entry.d[3] ?? entry.d[0],
    });
  }
  return result;
}

// ── TradingView TVC:GOLD (FX:XAUUSD) live quote ──────────────────────────────
// Uses the global scanner because TVC:GOLD is a TradingView native commodity.
// Provides real-time close/high/low every 30 s; Yahoo Finance supplies history.

let tvGoldCache: TVCache | null = null;

async function fetchTradingViewGold(): Promise<TVQuote | null> {
  if (tvGoldCache && Date.now() - tvGoldCache.cachedAt < TV_CACHE_TTL_MS) {
    return tvGoldCache.data;
  }
  try {
    const map = await queryTradingViewScanner(["TVC:GOLD"], "global");
    const quote = map.get("TVC:GOLD");
    if (!quote) throw new Error("TVC:GOLD not found in TradingView response");
    tvGoldCache = { data: quote, cachedAt: Date.now() };
    logger.info(
      { tvSymbol: "TVC:GOLD", price: quote.close, high: quote.high, low: quote.low },
      "TradingView TVC:GOLD (FX:XAUUSD) live quote fetched"
    );
    return quote;
  } catch (err) {
    logger.debug({ err: String(err) }, "TradingView gold quote failed — using cache or skipping");
    return tvGoldCache?.data ?? null;
  }
}

// ── TradingView Binance PERP live quotes ──────────────────────────────────────
// Binance perpetual futures on TradingView use the BINANCE:<SYMBOL>PERP naming.
// We batch all three symbols in a single scanner request (one HTTP call), then
// cache each result individually at 30 s TTL.
//
// TradingView symbol mapping:
//   BTCUSDT  →  BINANCE:BTCUSDTPERP
//   ETHUSDT  →  BINANCE:ETHUSDTPERP
//   BNBUSDT  →  BINANCE:BNBUSDTPERP
//
// Fallback chain (tried in order):
//   1. BINANCE:BTCUSDTPERP  (Binance PERP — perpetual)
//   2. BINANCE:BTCUSDT      (Binance spot, if perp ticker unavailable)
//   3. null → don't patch the candle

const CRYPTO_TV_SYMBOLS: Record<string, string[]> = {
  BTCUSDT: ["BINANCE:BTCUSDTPERP", "BINANCE:BTCUSDT"],
  ETHUSDT: ["BINANCE:ETHUSDTPERP", "BINANCE:ETHUSDT"],
  BNBUSDT: ["BINANCE:BNBUSDTPERP", "BINANCE:BNBUSDT"],
};

// All primary perp tickers batched together for a single scanner call
const ALL_PERP_TICKERS = ["BINANCE:BTCUSDTPERP", "BINANCE:ETHUSDTPERP", "BINANCE:BNBUSDTPERP"];
const ALL_SPOT_TICKERS = ["BINANCE:BTCUSDT",     "BINANCE:ETHUSDT",     "BINANCE:BNBUSDT"];

const tvCryptoCache: Record<string, TVCache> = {};

// Batch fetch all perp quotes in one call; falls back to spot if needed.
async function refreshTVCryptoBatch(): Promise<void> {
  const now = Date.now();

  // Check if any symbol needs refreshing
  const needsRefresh = Object.keys(CRYPTO_TV_SYMBOLS).some(
    (sym) => !tvCryptoCache[sym] || now - tvCryptoCache[sym].cachedAt >= TV_CACHE_TTL_MS
  );
  if (!needsRefresh) return;

  // Try perp tickers first (single batch call)
  try {
    const map = await queryTradingViewScanner(ALL_PERP_TICKERS, "crypto");
    for (const [sym, candidates] of Object.entries(CRYPTO_TV_SYMBOLS)) {
      const quote = map.get(candidates[0]);
      if (quote) {
        tvCryptoCache[sym] = { data: quote, cachedAt: now };
        logger.info(
          { tvSymbol: candidates[0], price: quote.close, high: quote.high, low: quote.low },
          `TradingView Binance PERP live quote fetched`
        );
      }
    }
    // If all 3 filled, done
    if (Object.keys(CRYPTO_TV_SYMBOLS).every((s) => tvCryptoCache[s]?.cachedAt === now)) return;
  } catch (err) {
    logger.debug({ err: String(err) }, "TradingView crypto/scan PERP batch failed — trying spot");
  }

  // Fall back: try spot tickers for any that didn't get filled
  const missingSymbols = Object.keys(CRYPTO_TV_SYMBOLS).filter(
    (s) => !tvCryptoCache[s] || tvCryptoCache[s].cachedAt !== now
  );
  if (missingSymbols.length === 0) return;

  const spotTickers = missingSymbols.map((s) => CRYPTO_TV_SYMBOLS[s][1]).filter(Boolean);
  try {
    const spotMap = await queryTradingViewScanner(spotTickers, "crypto");
    for (const sym of missingSymbols) {
      const spotTicker = CRYPTO_TV_SYMBOLS[sym]?.[1];
      if (!spotTicker) continue;
      const quote = spotMap.get(spotTicker);
      if (quote) {
        tvCryptoCache[sym] = { data: quote, cachedAt: now };
        logger.info(
          { tvSymbol: spotTicker, price: quote.close },
          `TradingView Binance Spot (PERP fallback) quote fetched`
        );
      }
    }
  } catch (err) {
    logger.debug({ err: String(err) }, "TradingView crypto/scan Spot fallback also failed");
  }
}

async function getTVCryptoQuote(symbol: string): Promise<TVQuote | null> {
  try {
    await refreshTVCryptoBatch();
  } catch { /* silent */ }
  return tvCryptoCache[symbol]?.data ?? null;
}

// ── Yahoo Finance (OANDA-sourced spot gold + forex) ───────────────────────────

const YF_INTERVAL_MAP: Record<string, string> = {
  "1m":  "1m",
  "5m":  "5m",
  "15m": "15m",
  "1h":  "60m",
  "4h":  "1h",
  "1d":  "1d",
};

const YF_RANGE_MAP: Record<string, string> = {
  "1m":  "1d",
  "5m":  "5d",
  "15m": "5d",
  "1h":  "1mo",
  "4h":  "3mo",
  "1d":  "1y",
};

async function fetchFromYahooFinance(ticker: string, interval: string, limit: number): Promise<Candle[]> {
  const yfInterval = YF_INTERVAL_MAP[interval] ?? "5m";
  const yfRange    = YF_RANGE_MAP[interval] ?? "5d";
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${yfInterval}&range=${yfRange}&includePrePost=false`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" },
    });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`Yahoo Finance HTTP ${response.status}`);

    const json = await response.json() as {
      chart: {
        result: Array<{
          timestamp: number[];
          indicators: {
            quote: Array<{
              open:   (number | null)[];
              high:   (number | null)[];
              low:    (number | null)[];
              close:  (number | null)[];
              volume: (number | null)[];
            }>;
          };
        }> | null;
        error: { message: string } | null;
      };
    };

    if (json.chart.error) throw new Error(`Yahoo Finance error: ${json.chart.error.message}`);
    const result = json.chart.result?.[0];
    if (!result?.timestamp) throw new Error("No data in Yahoo Finance response");

    const { timestamp, indicators } = result;
    const quote = indicators.quote[0];
    const candles: Candle[] = [];

    for (let i = 0; i < timestamp.length; i++) {
      const o = quote.open[i], h = quote.high[i], l = quote.low[i], c = quote.close[i], v = quote.volume[i];
      if (o == null || h == null || l == null || c == null) continue;
      candles.push({ timestamp: timestamp[i] * 1000, open: o, high: h, low: l, close: c, volume: v ?? 10_000 });
    }

    const sliced = candles.slice(-limit);
    if (sliced.length < 20) throw new Error(`Yahoo Finance: only ${sliced.length} valid candles`);
    return sliced;
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// ── Binance Futures ───────────────────────────────────────────────────────────

async function fetchFromBinanceFutures(symbol: string, interval: string, limit: number): Promise<Candle[]> {
  const url = `https://fapi.binance.com/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`Binance futures ${response.status}`);
    const data = await response.json() as string[][];
    return data.map((k) => ({
      timestamp: Number(k[0]),
      open:   parseFloat(k[1]),
      high:   parseFloat(k[2]),
      low:    parseFloat(k[3]),
      close:  parseFloat(k[4]),
      volume: parseFloat(k[5]),
    }));
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// ── Binance Spot ──────────────────────────────────────────────────────────────

async function fetchFromBinanceSpot(symbol: string, interval: string, limit: number): Promise<Candle[]> {
  const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`Binance spot ${response.status}`);
    const data = await response.json() as string[][];
    return data.map((k) => ({
      timestamp: Number(k[0]),
      open:   parseFloat(k[1]),
      high:   parseFloat(k[2]),
      low:    parseFloat(k[3]),
      close:  parseFloat(k[4]),
      volume: parseFloat(k[5]),
    }));
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// ── CoinGecko ─────────────────────────────────────────────────────────────────

async function fetchFromCoinGecko(symbol: string): Promise<Candle[]> {
  const coinMap: Record<string, string> = {
    BTCUSDT:  "bitcoin",
    ETHUSDT:  "ethereum",
    BNBUSDT:  "binancecoin",
    XAUUSD:   "tether-gold",
    XAUUSDT:  "tether-gold",
  };
  const coinId = coinMap[symbol];
  if (!coinId) throw new Error(`No CoinGecko mapping for ${symbol}`);

  const url = `https://api.coingecko.com/api/v3/coins/${coinId}/ohlc?vs_currency=usd&days=1`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`CoinGecko ${response.status}`);
    const data = await response.json() as [number, number, number, number, number][];
    if (!Array.isArray(data) || data.length === 0) throw new Error("Empty CoinGecko response");
    return data.map((k) => ({
      timestamp: k[0], open: k[1], high: k[2], low: k[3], close: k[4],
      volume: 10_000 + Math.random() * 50_000,
    }));
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// ── Realistic candle generator (final fallback) ───────────────────────────────

function generateRealisticCandles(symbol: string, count: number = 100): Candle[] {
  const basePrice  = SYMBOL_BASE_PRICES[symbol] ?? 1000;
  const volatility = basePrice * 0.0015;
  const candles: Candle[] = [];
  const now = Date.now();
  const intervalMs = 5 * 60 * 1000;
  let price = basePrice * (0.995 + Math.random() * 0.01);

  for (let i = count; i >= 0; i--) {
    const trend = Math.sin(i / 15) * volatility * 0.5;
    const noise = (Math.random() - 0.5) * volatility * 2;
    const open = price;
    price = Math.max(price + trend + noise, basePrice * 0.8);
    const high = Math.max(open, price) + Math.random() * volatility * 0.5;
    const low  = Math.min(open, price) - Math.random() * volatility * 0.5;
    candles.push({
      timestamp: now - i * intervalMs,
      open, high, low, close: price,
      volume: 5_000 + Math.random() * 50_000,
    });
  }
  return candles;
}

// ── Helper: apply TradingView live quote to latest candle ─────────────────────

function applyTVQuoteToCandles(candles: Candle[], quote: TVQuote): Candle[] {
  if (candles.length === 0) return candles;
  const last = candles[candles.length - 1];
  candles[candles.length - 1] = {
    ...last,
    close: quote.close,
    high:  Math.max(last.high, quote.high, quote.close),
    low:   Math.min(last.low,  quote.low,  quote.close),
  };
  return candles;
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function fetchCandles(
  symbol: string,
  interval: string = "5m",
  limit: number = 100
): Promise<Candle[]> {

  // ── XAU/USD: Yahoo Finance (history) + TradingView TVC:GOLD (live price) ────
  if (symbol === "XAUUSD") {
    let candles: Candle[] | null = null;

    const histSources = [
      { name: "Yahoo Finance / XAUUSD=X", fn: () => fetchFromYahooFinance("XAUUSD=X", interval, limit) },
      { name: "Yahoo Finance / GC=F",     fn: () => fetchFromYahooFinance("GC=F",      interval, limit) },
      { name: "CoinGecko",                fn: () => fetchFromCoinGecko("XAUUSD") },
    ];
    for (const src of histSources) {
      try {
        const result = await src.fn();
        if (result.length >= 30) { candles = result; break; }
      } catch { /* try next */ }
    }

    if (!candles) {
      logger.warn({ symbol }, "All XAU/USD historical sources failed — using generated candles");
      candles = generateRealisticCandles(symbol, limit);
    }

    const tvQuote = await fetchTradingViewGold();
    if (tvQuote) {
      candles = applyTVQuoteToCandles(candles, tvQuote);
      logger.info(
        { symbol, source: "TradingView TVC:GOLD + Yahoo Finance", tvPrice: tvQuote.close, tvHigh: tvQuote.high, tvLow: tvQuote.low, candleCount: candles.length },
        "XAU/USD: TradingView TVC:GOLD live price applied to latest candle"
      );
    } else {
      logger.info(
        { symbol, source: "Yahoo Finance only", candleCount: candles.length, latestClose: candles[candles.length - 1].close },
        "XAU/USD: using Yahoo Finance price (TradingView unavailable)"
      );
    }

    return candles;
  }

  // ── Crypto (BTCUSDT, ETHUSDT, BNBUSDT): history + TradingView Binance PERP ──
  // History: Binance Futures → Binance Spot → CoinGecko → generated candles.
  // Live price: TradingView BINANCE:<SYMBOL>PERP patches the latest candle.
  const isCrypto = symbol in CRYPTO_TV_SYMBOLS;

  let candles: Candle[] | null = null;
  let usedSource = "";

  const sources = [
    { name: "Binance Futures", fn: () => fetchFromBinanceFutures(symbol, interval, limit) },
    { name: "Binance Spot",    fn: () => fetchFromBinanceSpot(symbol, interval, limit) },
    { name: "CoinGecko",       fn: () => fetchFromCoinGecko(symbol) },
  ];

  for (const source of sources) {
    try {
      const result = await source.fn();
      if (result.length >= 20) {
        candles = result;
        usedSource = source.name;
        logger.debug({ symbol, source: source.name, count: result.length }, "Crypto history fetched");
        break;
      }
      logger.debug({ symbol, source: source.name, count: result.length }, "Too few candles, trying next source");
    } catch (err) {
      logger.debug({ symbol, source: source.name, err: String(err) }, "Market data source failed, trying next");
    }
  }

  if (!candles) {
    logger.info({ symbol }, "Using generated candles (all external sources unavailable)");
    candles = generateRealisticCandles(symbol, limit);
    usedSource = "generated";
  }

  // Patch latest candle with TradingView Binance PERP live price
  if (isCrypto) {
    const tvQuote = await getTVCryptoQuote(symbol);
    if (tvQuote) {
      const tvSymbol = tvCryptoCache[symbol] ? CRYPTO_TV_SYMBOLS[symbol][0] : "unknown";
      candles = applyTVQuoteToCandles(candles, tvQuote);
      logger.info(
        {
          symbol,
          source: `TradingView Binance PERP + ${usedSource}`,
          tvSymbol,
          tvPrice: tvQuote.close,
          tvHigh:  tvQuote.high,
          tvLow:   tvQuote.low,
          candleCount: candles.length,
        },
        "Crypto: TradingView Binance PERP live price applied to latest candle"
      );
    } else {
      logger.debug({ symbol, source: usedSource }, "TradingView PERP unavailable — using historical close only");
    }
  }

  return candles;
}

export function getLatestPrice(candles: Candle[]): number {
  return candles[candles.length - 1].close;
}
