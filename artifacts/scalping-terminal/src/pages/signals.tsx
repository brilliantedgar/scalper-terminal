import { useState } from "react";
import { useGetSignals, useGetSignal, useUpdateSignalOutcome, getGetSignalsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { formatPrice, formatDate } from "@/lib/format";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Send, Check, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

function fmtPrice(v: number, sym: string) { return formatPrice(v, sym); }

function ConfBar({ value }: { value: number }) {
  const color = value >= 75 ? "#00C073" : value >= 65 ? "#F5C842" : "#FF8C42";
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] font-bold w-8 text-right" style={{ color }}>{value}%</span>
      <div className="w-14 h-1.5 bg-[#1A1A1A]">
        <div style={{ width: `${value}%`, background: color, height: "100%" }} />
      </div>
    </div>
  );
}

export default function Signals() {
  const [symbolFilter, setSymbolFilter] = useState<string>("ALL");
  const [directionFilter, setDirectionFilter] = useState<string>("ALL");
  const [selectedSignalId, setSelectedSignalId] = useState<number | null>(null);

  const queryParams: any = {};
  if (symbolFilter !== "ALL") queryParams.symbol = symbolFilter;
  if (directionFilter !== "ALL") queryParams.direction = directionFilter;

  const { data: signals, isLoading } = useGetSignals(queryParams, { query: { refetchInterval: 10000 } });
  const { data: signalDetails } = useGetSignal(selectedSignalId as number, { query: { enabled: !!selectedSignalId } });
  const updateOutcome = useUpdateSignalOutcome();
  const queryClient  = useQueryClient();
  const { toast }    = useToast();

  const handleUpdateOutcome = (id: number, outcome: "WIN" | "LOSS", e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    updateOutcome.mutate({ id, data: { outcome } }, {
      onSuccess: () => {
        toast({ title: "Outcome updated", description: `Signal marked as ${outcome}` });
        queryClient.invalidateQueries({ queryKey: getGetSignalsQueryKey() });
        if (selectedSignalId === id) queryClient.invalidateQueries({ queryKey: ["/api/signals", id] });
      },
    });
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#0A0A0A]">

      {/* ── Toolbar ──────────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 h-10 bg-[#0D0D0D] border-b border-[#1E1E1E] flex items-center px-4 gap-4">
        <span className="text-[11px] font-bold text-[#F37021] tracking-widest">SIGNAL HISTORY</span>
        <div className="h-4 w-px bg-[#252525]" />
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-[#505050] tracking-wider">SYMBOL</span>
          <Select value={symbolFilter} onValueChange={setSymbolFilter}>
            <SelectTrigger
              className="h-7 w-[110px] text-[10px] bg-[#111] border-[#252525] text-[#B0B0B0] font-mono tracking-wider"
              data-testid="filter-symbol"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#111] border-[#252525] text-[10px]">
              <SelectItem value="ALL">ALL</SelectItem>
              <SelectItem value="XAUUSD">XAUUSD</SelectItem>
              <SelectItem value="BTCUSDT">BTCUSDT</SelectItem>
              <SelectItem value="ETHUSDT">ETHUSDT</SelectItem>
              <SelectItem value="BNBUSDT">BNBUSDT</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-[#505050] tracking-wider">DIR</span>
          <Select value={directionFilter} onValueChange={setDirectionFilter}>
            <SelectTrigger
              className="h-7 w-[90px] text-[10px] bg-[#111] border-[#252525] text-[#B0B0B0] font-mono tracking-wider"
              data-testid="filter-direction"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#111] border-[#252525] text-[10px]">
              <SelectItem value="ALL">ALL</SelectItem>
              <SelectItem value="BUY">BUY</SelectItem>
              <SelectItem value="SELL">SELL</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1" />
        <span className="text-[10px] text-[#404040]">{signals?.length ?? 0} SIGNALS</span>
      </div>

      {/* ── Table ────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-[11px] font-mono">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[#111111] border-b border-[#252525]">
              {["TIME", "SYMBOL", "DIR", "ENTRY", "STOP LOSS", "TP1 / TP2 / TP3", "CONF", "INDICATORS", "STRATEGY", "OUTCOME", ""].map((h) => (
                <th key={h} className="px-3 py-2 text-left text-[9px] font-bold tracking-widest text-[#505050] whitespace-nowrap border-r border-[#1A1A1A] last:border-r-0">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={11} className="text-center py-12 text-[#404040] tracking-widest">LOADING...</td></tr>
            ) : signals?.length === 0 ? (
              <tr><td colSpan={11} className="text-center py-12 text-[#404040] tracking-widest">NO SIGNALS MATCH FILTER</td></tr>
            ) : (
              signals?.map((signal, idx) => {
                const isBuy  = signal.direction === "BUY";
                const isGold = signal.symbol === "XAUUSD";
                const rowBg  = idx % 2 === 0 ? "#0D0D0D" : "#0A0A0A";

                return (
                  <tr
                    key={signal.id}
                    className="group border-b border-[#141414] cursor-pointer transition-colors hover:bg-[#1A1A1A]"
                    style={{ background: rowBg }}
                    onClick={() => setSelectedSignalId(signal.id)}
                    data-testid={`row-signal-${signal.id}`}
                  >
                    {/* Time */}
                    <td className="px-3 py-2 text-[#505050] whitespace-nowrap border-r border-[#141414]">
                      {formatDate(signal.createdAt)}
                    </td>

                    {/* Symbol */}
                    <td className="px-3 py-2 border-r border-[#141414]">
                      <span className="font-bold tracking-wider" style={{ color: isGold ? "#F5C842" : "#6CB4FF" }}>
                        {signal.symbol}
                      </span>
                    </td>

                    {/* Direction */}
                    <td className="px-3 py-2 border-r border-[#141414]">
                      <span className="font-bold text-[11px] px-2 py-0.5 border"
                        style={{
                          color:       isBuy ? "#00C073" : "#FF3133",
                          borderColor: isBuy ? "#00C073" : "#FF3133",
                          background:  isBuy ? "#00C07310" : "#FF313310",
                        }}>
                        {signal.direction}
                      </span>
                    </td>

                    {/* Entry */}
                    <td className="px-3 py-2 text-right text-[#E0E0E0] font-bold border-r border-[#141414]">
                      {fmtPrice(signal.entryPrice, signal.symbol)}
                    </td>

                    {/* Stop Loss */}
                    <td className="px-3 py-2 text-right border-r border-[#141414]" style={{ color: "#FF3133" }}>
                      {fmtPrice(signal.stopLoss, signal.symbol)}
                    </td>

                    {/* Take Profits */}
                    <td className="px-3 py-2 border-r border-[#141414]">
                      <div className="flex flex-col gap-0.5">
                        <span style={{ color: "#7ECF8E" }}><span className="text-[#404040]">TP1 </span>{fmtPrice(signal.takeProfit1, signal.symbol)}</span>
                        <span style={{ color: "#00C073" }}><span className="text-[#404040]">TP2 </span>{fmtPrice(signal.takeProfit2, signal.symbol)}</span>
                        <span style={{ color: "#00A05A" }}><span className="text-[#404040]">TP3 </span>{fmtPrice(signal.takeProfit3, signal.symbol)}</span>
                      </div>
                    </td>

                    {/* Confidence */}
                    <td className="px-3 py-2 border-r border-[#141414]">
                      <ConfBar value={signal.confidence} />
                    </td>

                    {/* Indicators */}
                    <td className="px-3 py-2 border-r border-[#141414]">
                      <div className="flex flex-col gap-0.5 text-[10px] text-[#505050]">
                        <span>RSI <span className="text-[#808080]">{signal.rsi.toFixed(1)}</span></span>
                        <span>MACD <span className="text-[#808080]">{signal.macd.toFixed(2)}</span></span>
                        <span>EMA <span className="text-[#808080]">{formatPrice(signal.emaFast, signal.symbol)}</span></span>
                      </div>
                    </td>

                    {/* Strategy */}
                    <td className="px-3 py-2 border-r border-[#141414] max-w-[120px]">
                      <span className="text-[10px] text-[#606060] truncate block">{signal.strategy}</span>
                      {signal.telegramSent && <Send className="h-3 w-3 mt-0.5" style={{ color: "#6CB4FF" }} />}
                    </td>

                    {/* Outcome */}
                    <td className="px-3 py-2 border-r border-[#141414]">
                      {signal.outcome ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 border"
                          style={{
                            color:       signal.outcome === "WIN" ? "#00C073" : "#FF3133",
                            borderColor: signal.outcome === "WIN" ? "#00C073" : "#FF3133",
                          }}>
                          {signal.outcome}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#606060] border border-[#303030] px-2 py-0.5">PENDING</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-3 py-2">
                      {!signal.outcome && (
                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            className="h-6 w-6 flex items-center justify-center border border-[#00C073] text-[#00C073] hover:bg-[#00C07320] transition-colors"
                            onClick={(e) => handleUpdateOutcome(signal.id, "WIN", e)}
                            disabled={updateOutcome.isPending}
                            data-testid={`btn-win-${signal.id}`}
                            title="Mark WIN"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                          <button
                            className="h-6 w-6 flex items-center justify-center border border-[#FF3133] text-[#FF3133] hover:bg-[#FF313320] transition-colors"
                            onClick={(e) => handleUpdateOutcome(signal.id, "LOSS", e)}
                            disabled={updateOutcome.isPending}
                            data-testid={`btn-loss-${signal.id}`}
                            title="Mark LOSS"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Detail Dialog ─────────────────────────────────────────────────── */}
      <Dialog open={!!selectedSignalId} onOpenChange={(open) => !open && setSelectedSignalId(null)}>
        <DialogContent className="max-w-[520px] bg-[#0D0D0D] border border-[#252525] p-0 font-mono">
          {signalDetails ? (
            <>
              {/* Header */}
              <div className="bg-[#111] border-b border-[#252525] px-5 py-4">
                <DialogTitle className="sr-only">Signal Details</DialogTitle>
                <DialogDescription className="sr-only">Signal analysis details</DialogDescription>
                <div className="flex items-center gap-3">
                  <span className="text-base font-bold tracking-widest"
                    style={{ color: signalDetails.symbol === "XAUUSD" ? "#F5C842" : "#6CB4FF" }}>
                    {signalDetails.symbol}
                  </span>
                  <span className="text-sm font-bold px-3 py-1 border"
                    style={{
                      color:       signalDetails.direction === "BUY" ? "#00C073" : "#FF3133",
                      borderColor: signalDetails.direction === "BUY" ? "#00C073" : "#FF3133",
                      background:  signalDetails.direction === "BUY" ? "#00C07315" : "#FF313315",
                    }}>
                    {signalDetails.direction}
                  </span>
                  {signalDetails.outcome && (
                    <span className="ml-auto text-sm font-bold px-3 py-1 border"
                      style={{
                        color:       signalDetails.outcome === "WIN" ? "#00C073" : "#FF3133",
                        borderColor: signalDetails.outcome === "WIN" ? "#00C073" : "#FF3133",
                      }}>
                      {signalDetails.outcome}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-[#505050] mt-2 tracking-wider">
                  {new Date(signalDetails.createdAt).toUTCString()} · {signalDetails.strategy}
                </p>
              </div>

              {/* Price Grid */}
              <div className="grid grid-cols-2 divide-x divide-[#1E1E1E] border-b border-[#1E1E1E]">
                <div className="p-4">
                  <p className="bb-label mb-2">ENTRY PRICE</p>
                  <p className="text-2xl font-bold text-[#F0F0F0]">{formatPrice(signalDetails.entryPrice, signalDetails.symbol)}</p>
                </div>
                <div className="p-4">
                  <p className="bb-label mb-2" style={{ color: "#FF3133" }}>STOP LOSS</p>
                  <p className="text-2xl font-bold" style={{ color: "#FF3133" }}>{formatPrice(signalDetails.stopLoss, signalDetails.symbol)}</p>
                </div>
              </div>

              {/* Take Profits */}
              <div className="grid grid-cols-3 divide-x divide-[#1E1E1E] border-b border-[#1E1E1E]">
                {[
                  { label: "TAKE PROFIT 1", val: signalDetails.takeProfit1, color: "#7ECF8E" },
                  { label: "TAKE PROFIT 2", val: signalDetails.takeProfit2, color: "#00C073" },
                  { label: "TAKE PROFIT 3", val: signalDetails.takeProfit3, color: "#00A05A" },
                ].map(({ label, val, color }) => (
                  <div key={label} className="p-3 text-center">
                    <p className="bb-label mb-2">{label}</p>
                    <p className="text-base font-bold" style={{ color }}>{formatPrice(val, signalDetails.symbol)}</p>
                  </div>
                ))}
              </div>

              {/* Indicators */}
              <div className="p-4 border-b border-[#1E1E1E]">
                <p className="bb-label mb-3">TECHNICAL INDICATORS</p>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: "RSI (14)", val: signalDetails.rsi.toFixed(2), color: signalDetails.rsi < 30 ? "#00C073" : signalDetails.rsi > 70 ? "#FF3133" : "#F0F0F0" },
                    { label: "MACD",    val: signalDetails.macd.toFixed(4),       color: "#F0F0F0" },
                    { label: "CONFIDENCE", val: `${signalDetails.confidence}%`,   color: signalDetails.confidence >= 70 ? "#00C073" : "#F5C842" },
                  ].map(({ label, val, color }) => (
                    <div key={label} className="bg-[#111] border border-[#1E1E1E] p-3">
                      <p className="bb-label mb-1.5">{label}</p>
                      <p className="text-sm font-bold" style={{ color }}>{val}</p>
                    </div>
                  ))}
                  <div className="col-span-3 bg-[#111] border border-[#1E1E1E] p-3 flex justify-between">
                    <div>
                      <p className="bb-label mb-1.5">EMA FAST / SLOW</p>
                      <p className="text-sm font-bold text-[#F0F0F0]">
                        {formatPrice(signalDetails.emaFast, signalDetails.symbol)} / {formatPrice(signalDetails.emaSlow, signalDetails.symbol)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="bb-label mb-1.5">VOLUME</p>
                      <p className="text-sm font-bold text-[#F0F0F0]">{signalDetails.volume.toLocaleString()}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Actions */}
              {!signalDetails.outcome && (
                <div className="p-4 flex gap-3 justify-end">
                  <Button
                    variant="outline"
                    className="border-[#00C073] text-[#00C073] hover:bg-[#00C07315] gap-2 font-mono tracking-wider text-[11px]"
                    onClick={() => handleUpdateOutcome(signalDetails.id, "WIN")}
                    disabled={updateOutcome.isPending}
                  >
                    <Check className="h-4 w-4" /> MARK WIN
                  </Button>
                  <Button
                    variant="outline"
                    className="border-[#FF3133] text-[#FF3133] hover:bg-[#FF313315] gap-2 font-mono tracking-wider text-[11px]"
                    onClick={() => handleUpdateOutcome(signalDetails.id, "LOSS")}
                    disabled={updateOutcome.isPending}
                  >
                    <X className="h-4 w-4" /> MARK LOSS
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-[#505050] tracking-widest">LOADING DETAILS...</div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
