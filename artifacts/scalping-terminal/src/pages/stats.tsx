import { useState } from "react";
import { useGetStats, useGetSymbolStats } from "@workspace/api-client-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Cell, ReferenceLine } from "recharts";

const GOLD_COLOR   = "#F5C842";
const CRYPTO_COLOR = "#6CB4FF";
const GREEN        = "#00C073";
const RED          = "#FF3133";
const ORANGE       = "#F37021";

function symbolColor(sym: string) {
  return sym === "XAUUSD" ? GOLD_COLOR : CRYPTO_COLOR;
}

function StatBox({ label, value, color = "#F0F0F0", sub }: { label: string; value: string | number; color?: string; sub?: string }) {
  return (
    <div className="bg-[#0D0D0D] border border-[#1E1E1E] p-4 flex flex-col gap-1">
      <span className="bb-label">{label}</span>
      <span className="text-2xl font-bold" style={{ color }}>{value}</span>
      {sub && <span className="text-[10px] text-[#505050]">{sub}</span>}
    </div>
  );
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#111] border border-[#252525] px-3 py-2 font-mono text-[11px]">
      <p className="text-[#F37021] font-bold mb-1">{label}</p>
      {payload.map((p: any, i: number) => (
        <p key={i} style={{ color: p.fill || p.color || "#F0F0F0" }}>
          {p.name}: {typeof p.value === "number" ? p.value.toFixed(1) : p.value}{p.name.includes("Rate") || p.name.includes("%") ? "%" : ""}
        </p>
      ))}
    </div>
  );
};

export default function Stats() {
  const [selectedSymbol, setSelectedSymbol] = useState<string>("XAUUSD");
  const { data: stats, isLoading } = useGetStats({ query: { refetchInterval: 30000 } });
  const { data: symbolStats } = useGetSymbolStats(selectedSymbol, { query: { enabled: !!selectedSymbol, refetchInterval: 30000 } });

  if (isLoading) return (
    <div className="flex-1 flex items-center justify-center text-[#505050] tracking-widest text-[11px] bg-[#0A0A0A]">
      LOADING ANALYTICS...
    </div>
  );

  if (!stats) return null;

  const chartData = stats.bySymbol.map((s) => ({
    name: s.symbol,
    "Win Rate": s.winRate,
    Wins:   s.wins,
    Losses: s.losses,
    fill: symbolColor(s.symbol),
  }));

  return (
    <div className="flex-1 overflow-auto bg-[#0A0A0A] flex flex-col">

      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 h-10 bg-[#0D0D0D] border-b border-[#1E1E1E] flex items-center px-4">
        <span className="text-[11px] font-bold text-[#F37021] tracking-widest">PERFORMANCE ANALYTICS</span>
      </div>

      <div className="p-4 flex flex-col gap-4">

        {/* ── Summary Stats ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatBox label="OVERALL WIN RATE" value={`${stats.winRate.toFixed(1)}%`} color={stats.winRate >= 50 ? GREEN : RED} />
          <StatBox label="TOTAL SIGNALS" value={stats.totalSignals} color="#F0F0F0" />
          <StatBox label="WINS / LOSSES" value={`${stats.wins} / ${stats.losses}`} color={GREEN} />
          <StatBox label="AVG CONFIDENCE" value={`${stats.avgConfidence.toFixed(1)}%`} color={ORANGE} />
        </div>

        {/* ── Chart + Symbol Drill-down ─────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          {/* Bar Chart */}
          <div className="lg:col-span-2 bg-[#0D0D0D] border border-[#1E1E1E]">
            <div className="bb-panel-header border-b border-[#1E1E1E]">
              <span className="bb-label">WIN RATE BY SYMBOL</span>
            </div>
            <div className="p-4 h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }} barCategoryGap="30%">
                  <CartesianGrid strokeDasharray="2 4" stroke="#1A1A1A" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="#2A2A2A"
                    tick={{ fill: "#606060", fontSize: 10, fontFamily: "JetBrains Mono, monospace" }}
                    axisLine={{ stroke: "#252525" }}
                    tickLine={false}
                  />
                  <YAxis
                    stroke="#2A2A2A"
                    tick={{ fill: "#606060", fontSize: 10, fontFamily: "JetBrains Mono, monospace" }}
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    axisLine={{ stroke: "#252525" }}
                    tickLine={false}
                  />
                  <ReferenceLine y={50} stroke="#333" strokeDasharray="4 4" label={{ value: "50%", fill: "#404040", fontSize: 9 }} />
                  <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: "#1A1A1A" }} />
                  <Bar dataKey="Win Rate" radius={[0, 0, 0, 0]} maxBarSize={60}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Symbol Focus */}
          <div className="bg-[#0D0D0D] border border-[#1E1E1E] flex flex-col">
            <div className="bb-panel-header border-b border-[#1E1E1E] justify-between">
              <span className="bb-label flex-1">SYMBOL FOCUS</span>
              <Select value={selectedSymbol} onValueChange={setSelectedSymbol}>
                <SelectTrigger className="h-6 w-[110px] text-[10px] bg-[#111] border-[#252525] font-mono tracking-wider">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#111] border-[#252525] text-[10px]">
                  <SelectItem value="XAUUSD">XAUUSD</SelectItem>
                  <SelectItem value="BTCUSDT">BTCUSDT</SelectItem>
                  <SelectItem value="ETHUSDT">ETHUSDT</SelectItem>
                  <SelectItem value="BNBUSDT">BNBUSDT</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {symbolStats ? (
              <div className="flex flex-col gap-0">
                {/* Big win rate */}
                <div className="p-5 text-center border-b border-[#1E1E1E]">
                  <p className="bb-label mb-2">WIN RATE</p>
                  <p className="text-5xl font-bold" style={{ color: symbolColor(selectedSymbol) }}>
                    {symbolStats.winRate.toFixed(1)}%
                  </p>
                </div>
                {/* Stats grid */}
                <div className="grid grid-cols-2 divide-x divide-y divide-[#1A1A1A]">
                  {[
                    { label: "WINS",     val: symbolStats.wins,                      color: GREEN  },
                    { label: "LOSSES",   val: symbolStats.losses,                    color: RED    },
                    { label: "SIGNALS",  val: symbolStats.totalSignals,              color: "#F0F0F0" },
                    { label: "AVG CONF", val: `${symbolStats.avgConfidence.toFixed(1)}%`, color: ORANGE },
                  ].map(({ label, val, color }) => (
                    <div key={label} className="p-3 text-center">
                      <p className="bb-label mb-1">{label}</p>
                      <p className="text-lg font-bold" style={{ color }}>{val}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-[#505050] text-[11px] tracking-widest">
                NO DATA
              </div>
            )}
          </div>
        </div>

        {/* ── Symbol Breakdown Table ─────────────────────────────────── */}
        <div className="bg-[#0D0D0D] border border-[#1E1E1E]">
          <div className="bb-panel-header border-b border-[#1E1E1E]">
            <span className="bb-label">SYMBOL BREAKDOWN</span>
          </div>
          <table className="w-full border-collapse text-[11px] font-mono">
            <thead>
              <tr className="bg-[#111] border-b border-[#1E1E1E]">
                {["SYMBOL", "TOTAL", "WINS", "LOSSES", "WIN RATE", "AVG CONF", "PENDING"].map((h) => (
                  <th key={h} className="px-4 py-2 text-left text-[9px] font-bold tracking-widest text-[#505050] border-r border-[#1A1A1A] last:border-r-0">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stats.bySymbol.map((s, i) => (
                <tr key={s.symbol} className="border-b border-[#141414]" style={{ background: i % 2 === 0 ? "#0D0D0D" : "#0A0A0A" }}>
                  <td className="px-4 py-2.5 font-bold tracking-wider border-r border-[#141414]" style={{ color: symbolColor(s.symbol) }}>
                    {s.symbol}
                  </td>
                  <td className="px-4 py-2.5 text-[#A0A0A0] border-r border-[#141414]">{s.totalSignals}</td>
                  <td className="px-4 py-2.5 font-bold border-r border-[#141414]" style={{ color: GREEN }}>{s.wins}</td>
                  <td className="px-4 py-2.5 font-bold border-r border-[#141414]" style={{ color: RED }}>{s.losses}</td>
                  <td className="px-4 py-2.5 font-bold border-r border-[#141414]" style={{ color: s.winRate >= 50 ? GREEN : RED }}>
                    {s.winRate.toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 border-r border-[#141414]" style={{ color: ORANGE }}>
                    {s.avgConfidence.toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 text-[#F5C842]">
                    {s.totalSignals - s.wins - s.losses}
                  </td>
                </tr>
              ))}
              {/* Total row */}
              <tr className="border-t-2 border-[#252525] font-bold" style={{ background: "#111" }}>
                <td className="px-4 py-2.5 text-[#F37021] tracking-widest border-r border-[#1E1E1E]">TOTAL</td>
                <td className="px-4 py-2.5 text-[#F0F0F0] border-r border-[#1E1E1E]">{stats.totalSignals}</td>
                <td className="px-4 py-2.5 border-r border-[#1E1E1E]" style={{ color: GREEN }}>{stats.wins}</td>
                <td className="px-4 py-2.5 border-r border-[#1E1E1E]" style={{ color: RED }}>{stats.losses}</td>
                <td className="px-4 py-2.5 border-r border-[#1E1E1E]" style={{ color: stats.winRate >= 50 ? GREEN : RED }}>
                  {stats.winRate.toFixed(1)}%
                </td>
                <td className="px-4 py-2.5 border-r border-[#1E1E1E]" style={{ color: ORANGE }}>
                  {stats.avgConfidence.toFixed(1)}%
                </td>
                <td className="px-4 py-2.5 text-[#F5C842]">{stats.pending}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
