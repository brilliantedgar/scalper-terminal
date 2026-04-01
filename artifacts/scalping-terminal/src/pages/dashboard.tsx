import { useGetSignals, useGetStats, useGetLatestSignals, useGetMacroSentiment } from "@workspace/api-client-react";
import { formatPrice, formatPriceCompact, formatDate } from "@/lib/format";
import { AlertTriangle, Send } from "lucide-react";

// ── Helpers ───────────────────────────────────────────────────────────────────

function fngColor(v: number) {
  if (v <= 20) return "#FF3133";
  if (v <= 40) return "#FF8C42";
  if (v <= 60) return "#F5C842";
  if (v <= 80) return "#7ECF8E";
  return "#00C073";
}

function fngLabel(v: number) {
  if (v <= 20) return "EXTREME FEAR";
  if (v <= 40) return "FEAR";
  if (v <= 60) return "NEUTRAL";
  if (v <= 80) return "GREED";
  return "EXTREME GREED";
}

function impactColor(impact: string) {
  if (impact === "HIGH")   return "#FF3133";
  if (impact === "MEDIUM") return "#F5C842";
  return "#606060";
}

// ── Sub-components ────────────────────────────────────────────────────────────

function PanelHeader({ label, right }: { label: string; right?: React.ReactNode }) {
  return (
    <div className="bb-panel-header">
      <span className="bb-label flex-1">{label}</span>
      {right}
    </div>
  );
}

function StatCell({ label, value, color = "#F0F0F0", sub }: { label: string; value: string | number; color?: string; sub?: string }) {
  return (
    <div className="bb-panel border-r border-b border-[#1E1E1E] p-3 flex flex-col gap-1">
      <span className="bb-label">{label}</span>
      <span className="text-xl font-bold" style={{ color }}>{value}</span>
      {sub && <span className="text-[10px]" style={{ color: "#606060" }}>{sub}</span>}
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { data: stats } = useGetStats({ query: { refetchInterval: 10000 } });
  const { data: signals } = useGetSignals({ limit: 12 }, { query: { refetchInterval: 10000 } });
  const { data: latestSignals } = useGetLatestSignals({ query: { refetchInterval: 10000 } });
  const { data: macro } = useGetMacroSentiment({ query: { refetchInterval: 5 * 60 * 1000 } });

  const highImpactToday = macro?.todayEvents?.filter((e) => e.impact === "HIGH") ?? [];
  const fng = macro?.fearGreed?.value ?? 0;

  return (
    <div className="flex-1 overflow-auto bg-[#0A0A0A] flex flex-col">

      {/* ── Top Ticker Bar ─────────────────────────────────────────────── */}
      <div className="flex-shrink-0 h-9 bg-[#0D0D0D] border-b border-[#1E1E1E] flex items-center px-4 gap-6">
        <span className="text-[10px] font-bold text-[#F37021] tracking-widest">XSCALP TERMINAL</span>
        <span className="text-[#1E1E1E]">|</span>
        {highImpactToday.length > 0 && (
          <span className="flex items-center gap-1 text-[10px] text-[#FF3133] font-bold tracking-wider">
            <AlertTriangle className="h-3 w-3" />
            HIGH-IMPACT TODAY: {highImpactToday.map(e => e.name).join(" · ")}
          </span>
        )}
        <div className="flex-1" />
        {latestSignals?.slice(0, 4).map(sig => (
          <div key={sig.id} className="flex items-center gap-1.5 text-[10px] font-mono">
            <span style={{ color: sig.symbol === 'XAUUSD' ? '#F5C842' : '#6CB4FF' }}>{sig.symbol}</span>
            <span style={{ color: sig.direction === 'BUY' ? '#00C073' : '#FF3133' }} className="font-bold">{sig.direction}</span>
            <span className="text-[#858585]">{formatPriceCompact(sig.entryPrice)}</span>
          </div>
        ))}
      </div>

      {/* ── Stats Row ──────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 grid grid-cols-4 border-b border-[#1E1E1E]">
        <StatCell
          label="WIN RATE"
          value={`${(stats?.winRate ?? 0).toFixed(1)}%`}
          color={stats?.winRate ?? 0 >= 50 ? "#00C073" : "#FF3133"}
          sub={`${stats?.wins ?? 0}W / ${stats?.losses ?? 0}L`}
        />
        <StatCell label="TOTAL SIGNALS" value={stats?.totalSignals ?? 0} sub="all time" />
        <StatCell
          label="PENDING"
          value={stats?.pending ?? 0}
          color="#F5C842"
          sub="open positions"
        />
        <StatCell
          label="AVG CONFIDENCE"
          value={`${(stats?.avgConfidence ?? 0).toFixed(1)}%`}
          color="#F37021"
          sub="signal quality"
        />
      </div>

      {/* ── Macro Sentiment ────────────────────────────────────────────── */}
      <div className="flex-shrink-0 border-b border-[#1E1E1E]">
        <div className="bb-panel-header border-b border-[#1E1E1E]">
          <span className="bb-label flex-1">MACRO INTELLIGENCE</span>
          <span className="text-[10px] text-[#505050]">Fear &amp; Greed · Bias · Events</span>
        </div>

        <div className="grid grid-cols-3 divide-x divide-[#1E1E1E]">

          {/* Fear & Greed */}
          <div className="p-4">
            <p className="bb-label mb-3">CRYPTO FEAR &amp; GREED INDEX</p>
            {macro?.fearGreed ? (
              <>
                <div className="flex items-end gap-4 mb-3">
                  <span className="text-5xl font-bold leading-none" style={{ color: fngColor(fng), fontVariantNumeric: 'tabular-nums' }}>
                    {fng}
                  </span>
                  <div className="pb-1 flex flex-col gap-0.5">
                    <span className="text-[11px] font-bold tracking-wider" style={{ color: fngColor(fng) }}>{fngLabel(fng)}</span>
                    <span className="text-[10px] text-[#505050]">{macro.fearGreed.classification}</span>
                  </div>
                </div>
                {/* BB-style gauge bar */}
                <div className="relative h-3 bg-[#1A1A1A] border border-[#2A2A2A] mb-1">
                  <div
                    className="absolute left-0 top-0 bottom-0 transition-all"
                    style={{ width: `${fng}%`, background: fngColor(fng) }}
                  />
                  {/* Tick marks */}
                  {[20,40,60,80].map(t => (
                    <div key={t} className="absolute top-0 bottom-0 w-px bg-[#2A2A2A]" style={{ left: `${t}%` }} />
                  ))}
                </div>
                <div className="flex justify-between text-[9px] text-[#404040]">
                  <span>FEAR</span><span>NEUTRAL</span><span>GREED</span>
                </div>
              </>
            ) : (
              <div className="text-[#505050] text-xs py-4">FETCHING DATA...</div>
            )}
          </div>

          {/* Macro Bias */}
          <div className="p-4">
            <p className="bb-label mb-3">MARKET BIAS</p>
            {macro ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span
                    className="text-lg font-bold tracking-widest px-3 py-1 border"
                    style={{
                      color:        macro.sentimentBias === "BULLISH" ? "#00C073" : macro.sentimentBias === "BEARISH" ? "#FF3133" : "#F5C842",
                      borderColor:  macro.sentimentBias === "BULLISH" ? "#00C073" : macro.sentimentBias === "BEARISH" ? "#FF3133" : "#F5C842",
                      background:   macro.sentimentBias === "BULLISH" ? "#00C07310" : macro.sentimentBias === "BEARISH" ? "#FF313310" : "#F5C84210",
                    }}
                  >
                    {macro.sentimentBias}
                  </span>
                  {macro.confidenceModifier !== 0 && (
                    <span className="text-[11px] font-mono" style={{ color: macro.confidenceModifier > 0 ? "#00C073" : "#FF3133" }}>
                      {macro.confidenceModifier > 0 ? "+" : ""}{macro.confidenceModifier}% ADJ
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#858585] leading-relaxed">{macro.summary}</p>

                <div className="border-l-2 border-[#F5C842] pl-3">
                  <p className="text-[10px] text-[#F5C842] font-bold tracking-wider mb-1">XAU/USD</p>
                  <p className="text-[10px] text-[#A09060] leading-relaxed">{macro.goldImpact}</p>
                </div>
                <div className="border-l-2 border-[#6CB4FF] pl-3">
                  <p className="text-[10px] text-[#6CB4FF] font-bold tracking-wider mb-1">CRYPTO</p>
                  <p className="text-[10px] text-[#607090] leading-relaxed">{macro.cryptoImpact}</p>
                </div>
              </div>
            ) : <div className="text-[#505050] text-xs">LOADING...</div>}
          </div>

          {/* Events */}
          <div className="p-4">
            <p className="bb-label mb-3">ECONOMIC CALENDAR</p>
            {macro ? (
              <div className="space-y-1">
                {macro.todayEvents?.map((ev, i) => (
                  <div key={i} className="flex items-start gap-2 py-1.5 border-b border-[#1A1A1A]">
                    <span className="text-[10px] font-bold w-6 mt-0.5" style={{ color: impactColor(ev.impact) }}>!!!</span>
                    <div className="min-w-0">
                      <div className="flex gap-2 items-center mb-0.5">
                        <span className="text-[9px] font-bold tracking-wider" style={{ color: impactColor(ev.impact) }}>{ev.impact}</span>
                        <span className="text-[9px] text-[#FF3133] font-bold">● TODAY</span>
                      </div>
                      <p className="text-[11px] text-[#E0E0E0] font-bold">{ev.name}</p>
                    </div>
                  </div>
                ))}
                {macro.upcomingEvents.slice(0, 5).map((ev, i) => (
                  <div key={i} className="flex items-start gap-2 py-1.5 border-b border-[#1A1A1A] last:border-0">
                    <span className="text-[10px] font-mono text-[#404040] w-6 shrink-0 mt-0.5">
                      {ev.impact === "HIGH" ? "HI" : ev.impact === "MEDIUM" ? "MD" : "LO"}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold" style={{ color: impactColor(ev.impact) }}>{ev.name}</p>
                      <p className="text-[9px] text-[#505050] font-mono">{ev.date}</p>
                    </div>
                  </div>
                ))}
                {!macro.upcomingEvents.length && !macro.todayEvents?.length && (
                  <p className="text-[11px] text-[#505050]">NO MAJOR EVENTS SCHEDULED</p>
                )}
              </div>
            ) : <div className="text-[#505050] text-xs">LOADING...</div>}
          </div>

        </div>
      </div>

      {/* ── Latest Signals ─────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto">
        <div className="bb-panel-header border-b border-[#1E1E1E] sticky top-0 z-10">
          <span className="bb-label flex-1">LATEST SIGNALS</span>
          <span className="text-[10px] text-[#505050]">REAL-TIME · AUTO-REFRESH 10s</span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 divide-x divide-y divide-[#1E1E1E]">
          {signals?.map((signal) => {
            const isBuy  = signal.direction === "BUY";
            const isGold = signal.symbol === "XAUUSD";
            const conf   = signal.confidence;
            const confColor = conf >= 75 ? "#00C073" : conf >= 65 ? "#F5C842" : "#FF8C42";

            return (
              <div key={signal.id} className="bg-[#0D0D0D] p-0 flex flex-col" data-testid={`card-signal-${signal.id}`}>
                {/* Card Header */}
                <div className="flex items-center justify-between px-3 py-2 border-b border-[#1A1A1A]"
                  style={{ background: isGold ? "#140E00" : "#000D1A" }}>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold tracking-wider"
                      style={{ color: isGold ? "#F5C842" : "#6CB4FF" }}>
                      {signal.symbol}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 border"
                      style={{
                        color:       isBuy ? "#00C073" : "#FF3133",
                        borderColor: isBuy ? "#00C073" : "#FF3133",
                        background:  isBuy ? "#00C07315" : "#FF313315",
                      }}>
                      {signal.direction}
                    </span>
                  </div>
                  <span className="text-[9px] text-[#505050] font-mono">{formatDate(signal.createdAt)}</span>
                </div>

                {/* Price Grid */}
                <div className="grid grid-cols-2 gap-0 border-b border-[#1A1A1A]">
                  <div className="px-3 py-2 border-r border-[#1A1A1A]">
                    <p className="bb-label mb-1">ENTRY</p>
                    <p className="text-[13px] font-bold text-[#F0F0F0]">{formatPrice(signal.entryPrice, signal.symbol)}</p>
                  </div>
                  <div className="px-3 py-2">
                    <p className="bb-label mb-1">STOP LOSS</p>
                    <p className="text-[13px] font-bold text-[#FF3133]">{formatPrice(signal.stopLoss, signal.symbol)}</p>
                  </div>
                </div>

                {/* Take Profits */}
                <div className="grid grid-cols-3 border-b border-[#1A1A1A]">
                  {[
                    { label: "TP1", val: signal.takeProfit1, color: "#7ECF8E" },
                    { label: "TP2", val: signal.takeProfit2, color: "#00C073" },
                    { label: "TP3", val: signal.takeProfit3, color: "#00A05A" },
                  ].map(({ label, val, color }) => (
                    <div key={label} className="px-2 py-1.5 border-r last:border-r-0 border-[#1A1A1A] text-center">
                      <p className="bb-label mb-0.5">{label}</p>
                      <p className="text-[10px] font-bold" style={{ color }}>{formatPriceCompact(val)}</p>
                    </div>
                  ))}
                </div>

                {/* Confidence + meta */}
                <div className="px-3 py-2 flex items-center justify-between gap-3 border-b border-[#1A1A1A]">
                  <div className="flex items-center gap-2 flex-1">
                    <span className="bb-label">CONF</span>
                    <span className="text-[12px] font-bold" style={{ color: confColor }}>{conf}%</span>
                    <div className="flex-1 h-1 bg-[#1A1A1A] relative">
                      <div className="absolute left-0 top-0 bottom-0 transition-all" style={{ width: `${conf}%`, background: confColor }} />
                    </div>
                  </div>
                  {signal.telegramSent && <Send className="h-3 w-3 shrink-0" style={{ color: "#6CB4FF" }} />}
                </div>

                {/* Strategy + outcome */}
                <div className="px-3 py-2 flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="text-[9px] text-[#505050] truncate">{signal.strategy}</p>
                    <p className="text-[9px] text-[#404040]">RSI {signal.rsi.toFixed(1)} · MACD {signal.macd.toFixed(2)}</p>
                  </div>
                  {signal.outcome ? (
                    <span className="text-[10px] font-bold px-2 py-0.5 border"
                      style={{
                        color:       signal.outcome === "WIN" ? "#00C073" : "#FF3133",
                        borderColor: signal.outcome === "WIN" ? "#00C073" : "#FF3133",
                      }}>
                      {signal.outcome}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2 py-0.5 border border-[#404040] text-[#606060]">
                      PENDING
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {(!signals || signals.length === 0) && (
            <div className="col-span-4 py-16 text-center text-[#505050] text-xs tracking-widest">
              SCANNING MARKETS... NO SIGNALS YET
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
