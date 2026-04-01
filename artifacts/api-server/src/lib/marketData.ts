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
  XAUUSD: 3120,
  BTCUSDT: 83000,
  ETHUSDT: 1800,
  BNBUSDT: 590,
};

// ── Yahoo Finance (OANDA-sourced spot gold + forex) ───────────────────────────
// Yahoo Finance sources XAU/USD from OANDA via their forex feed.
// Ticker: XAUUSD=X (spot gold vs USD)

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
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0",
        "Accept": "application/json",
      },
    });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`Yahoo Finance HTTP ${response.status}`);

    const json = await response.json() as {
      chart: {
        result: Array<{
          timestamp: number[];
          indicators: {
            quote: Array<{
              open: (number | null)[];
              high: (number | null)[];
              low: (number | null)[];
              close: (number | null)[];
              volume: (number | null)[];
            }>;
          };
        }> | null;
        error: { message: string } | null;
      };
    };

    if (json.chart.error) throw new Error(`Yahoo Finance error: ${json.chart.error.message}`);
    const result = json.chart.result?.[0];
    if (!result || !result.timestamp) throw new Error("No data in Yahoo Finance response");

    const { timestamp, indicators } = result;
    const quote = indicators.quote[0];

    const candles: Candle[] = [];
    for (let i = 0; i < timestamp.length; i++) {
      const o = quote.open[i];
      const h = quote.high[i];
      const l = quote.low[i];
      const c = quote.close[i];
      const v = quote.volume[i];
      if (o == null || h == null || l == null || c == null) continue;
      candles.push({
        timestamp: timestamp[i] * 1000,
        open: o,
        high: h,
        low: l,
        close: c,
        volume: v ?? 10000,
      });
    }

    // Return the most recent `limit` candles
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
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`Binance futures ${response.status}`);
    const data = await response.json() as string[][];
    return data.map((k) => ({
      timestamp: Number(k[0]),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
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
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`Binance spot ${response.status}`);
    const data = await response.json() as string[][];
    return data.map((k) => ({
      timestamp: Number(k[0]),
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
      volume: parseFloat(k[5]),
    }));
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// ── CoinGecko ────────────────────────────────────────────────────────────────

async function fetchFromCoinGecko(symbol: string): Promise<Candle[]> {
  const coinMap: Record<string, string> = {
    BTCUSDT: "bitcoin",
    ETHUSDT: "ethereum",
    BNBUSDT: "binancecoin",
    XAUUSD: "tether-gold",
    XAUUSDT: "tether-gold",
  };
  const coinId = coinMap[symbol];
  if (!coinId) throw new Error(`No CoinGecko mapping for ${symbol}`);

  const url = `https://api.coingecko.com/api/v3/coins/${coinId}/ohlc?vs_currency=usd&days=1`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`CoinGecko ${response.status}`);
    const data = await response.json() as [number, number, number, number, number][];
    if (!Array.isArray(data) || data.length === 0) throw new Error("Empty CoinGecko response");
    return data.map((k) => ({
      timestamp: k[0],
      open: k[1],
      high: k[2],
      low: k[3],
      close: k[4],
      volume: 10000 + Math.random() * 50000,
    }));
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

// ── Realistic candle generator (fallback) ─────────────────────────────────────

function generateRealisticCandles(symbol: string, count: number = 100): Candle[] {
  const basePrice = SYMBOL_BASE_PRICES[symbol] ?? 1000;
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
      open,
      high,
      low,
      close: price,
      volume: 5000 + Math.random() * 50000,
    });
  }
  return candles;
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function fetchCandles(
  symbol: string,
  interval: string = "5m",
  limit: number = 100
): Promise<Candle[]> {

  // XAU/USD: Yahoo Finance (OANDA-sourced) is the primary, highest-quality source
  if (symbol === "XAUUSD") {
    const sources = [
      {
        name: "Yahoo Finance / OANDA (XAUUSD=X)",
        fn: () => fetchFromYahooFinance("XAUUSD=X", interval, limit),
      },
      {
        name: "Yahoo Finance / OANDA (GC=F futures)",
        fn: () => fetchFromYahooFinance("GC=F", interval, limit),
      },
      {
        name: "CoinGecko (tether-gold)",
        fn: () => fetchFromCoinGecko("XAUUSD"),
      },
    ];

    for (const source of sources) {
      try {
        const candles = await source.fn();
        if (candles.length >= 30) {
          logger.info({ symbol, source: source.name, count: candles.length, latestClose: candles[candles.length - 1].close }, "XAU/USD market data fetched");
          return candles;
        }
        logger.debug({ symbol, source: source.name, count: candles.length }, "Too few XAU candles, trying next");
      } catch (err) {
        logger.debug({ symbol, source: source.name, err: String(err) }, "XAU/USD source failed, trying next");
      }
    }

    logger.warn({ symbol }, "All XAU/USD external sources failed — using generated candles");
    return generateRealisticCandles(symbol, limit);
  }

  // Binance Futures crypto symbols
  const sources = [
    { name: "Binance Futures", fn: () => fetchFromBinanceFutures(symbol, interval, limit) },
    { name: "Binance Spot",    fn: () => fetchFromBinanceSpot(symbol, interval, limit) },
    { name: "CoinGecko",       fn: () => fetchFromCoinGecko(symbol) },
  ];

  for (const source of sources) {
    try {
      const candles = await source.fn();
      if (candles.length >= 20) {
        logger.debug({ symbol, source: source.name, count: candles.length }, "Market data fetched");
        return candles;
      }
      logger.debug({ symbol, source: source.name, count: candles.length }, "Too few candles from source, trying next");
    } catch (err) {
      logger.debug({ symbol, source: source.name, err: String(err) }, "Market data source failed, trying next");
    }
  }

  logger.info({ symbol }, "Using generated candles (all external sources unavailable)");
  return generateRealisticCandles(symbol, limit);
}

export function getLatestPrice(candles: Candle[]): number {
  return candles[candles.length - 1].close;
}
