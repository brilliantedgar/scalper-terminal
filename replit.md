# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server (signal engine + Telegram)
│   └── scalping-terminal/  # React + Vite frontend (trading dashboard)
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts (single workspace package)
│   └── src/                # Individual .ts scripts
├── pnpm-workspace.yaml     # pnpm workspace
├── tsconfig.base.json      # Shared TS options
├── tsconfig.json           # Root TS project references
└── package.json            # Root package with hoisted devDeps
```

## Scalping Terminal Features

### Signal Engine (`artifacts/api-server/src/lib/signalEngine.ts`)
- Multi-factor technical analysis: EMA crossover, RSI(6+14), MACD, Bollinger Bands, volume confirmation
- ADX(14) trend strength filter for both gold and crypto strategies
- StochRSI overbought/oversold detection
- Pin bar and engulfing candlestick pattern recognition
- Minimum 3-factor confluence gate (prevents low-quality signals)
- Confidence scoring 0-100 based on indicator confluence
- ATR-based dynamic stop loss and take profit levels (3 targets)
- 5-minute cooldown per symbol/direction to prevent duplicates
- Configurable minimum confidence threshold (default 65%)

### Gold Strategy (`artifacts/api-server/src/lib/goldStrategy.ts`)
- Specialized XAU/USD strategy with 13 technical factors
- ADX(14) required > 18 (prevents ranging market signals)
- EMA20/EMA50 trend + slope alignment
- MACD histogram turn + cross + divergence
- Bollinger Bands bounce/rejection
- Stochastic RSI oversold/overbought zones
- Pin bar (hammer/shooting star) + engulfing candle patterns
- Asian range breakout detection
- ATR volatility gate (atrPct < 0.0004 = skip quiet markets)
- London/NY/Overlap session scoring; Asian session penalised
- Minimum score 65 + minimum 3 confirming reasons required

### Market Data (`artifacts/api-server/src/lib/marketData.ts`)
- **XAU/USD**: Yahoo Finance history (XAUUSD=X / GC=F) + TradingView TVC:GOLD live price patch (30 s cache)
- **Crypto PERP**: Batches BINANCE:BTCUSDTPERP / ETHUSDTPERP / BNBUSDTPERP in one TradingView crypto/scan call; falls back to spot if PERP unavailable; patches latest candle for each symbol
- History fallback chain: Binance Futures → Binance Spot → CoinGecko → realistic generated candles
- All TradingView quotes are individually cached at 30 s TTL; the batch call is shared across all 3 crypto symbols

### Telegram Integration (`artifacts/api-server/src/lib/telegram.ts`)
- Formatted signal alerts with HTML parse mode
- Entry, SL, TP1/TP2/TP3, confidence bar, indicator values

### Database Schema
- `signals` table: all signal data with outcome tracking
- `settings` table: engine configuration (interval, thresholds, symbols)

### API Routes
- `GET /api/signals` — list signals (filterable by symbol/direction)
- `GET /api/signals/latest` — latest signal per symbol
- `PATCH /api/signals/:id/outcome` — mark WIN/LOSS
- `GET /api/stats` — overall performance stats
- `GET /api/stats/symbol/:symbol` — per-symbol stats
- `GET /api/settings` — engine config
- `PATCH /api/settings` — update engine config
- `POST /api/engine/trigger` — manual scan trigger

### Required Secrets
- `TELEGRAM_BOT_TOKEN` — from @BotFather on Telegram
- `TELEGRAM_CHAT_ID` — target chat/group/channel ID
- `SESSION_SECRET` — session signing secret
- `DATABASE_URL` — auto-provisioned by Replit
