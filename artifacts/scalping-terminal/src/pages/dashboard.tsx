import { useGetSignals, useGetStats, useGetLatestSignals, useGetMacroSentiment } from "@workspace/api-client-react";
import { formatPrice, formatPriceCompact, formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Send, Target, TrendingDown, TrendingUp, Activity, AlertTriangle, Newspaper, Calendar } from "lucide-react";

function fngColor(v: number) {
  if (v <= 20) return "text-red-600";
  if (v <= 40) return "text-orange-500";
  if (v <= 60) return "text-yellow-400";
  if (v <= 80) return "text-lime-400";
  return "text-green-400";
}

function fngBgColor(v: number) {
  if (v <= 20) return "bg-red-600";
  if (v <= 40) return "bg-orange-500";
  if (v <= 60) return "bg-yellow-400";
  if (v <= 80) return "bg-lime-400";
  return "bg-green-400";
}

function fngEmoji(v: number) {
  if (v <= 20) return "😱";
  if (v <= 40) return "😨";
  if (v <= 60) return "😐";
  if (v <= 80) return "😏";
  return "🤑";
}

function impactBadge(impact: string) {
  if (impact === "HIGH") return "bg-red-500/20 text-red-400 border-red-500/30";
  if (impact === "MEDIUM") return "bg-yellow-500/20 text-yellow-400 border-yellow-500/30";
  return "bg-muted text-muted-foreground border-muted";
}

function biasBadge(bias: string) {
  if (bias === "BULLISH") return "bg-green-500/20 text-green-400 border-green-500/30";
  if (bias === "BEARISH") return "bg-red-500/20 text-red-400 border-red-500/30";
  return "bg-muted text-muted-foreground border-muted";
}

export default function Dashboard() {
  const { data: stats } = useGetStats({ query: { refetchInterval: 10000 } });
  const { data: signals } = useGetSignals({ limit: 20 }, { query: { refetchInterval: 10000 } });
  const { data: latestSignals } = useGetLatestSignals({ query: { refetchInterval: 10000 } });
  const { data: macro } = useGetMacroSentiment({ query: { refetchInterval: 5 * 60 * 1000 } });

  const hasTodayEvents = (macro?.todayEvents?.length ?? 0) > 0;
  const highImpactToday = macro?.todayEvents?.filter((e) => e.impact === "HIGH") ?? [];

  return (
    <div className="flex-1 overflow-auto bg-background p-6">
      <div className="mb-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Real-Time Dashboard</h1>
          <div className="hidden md:flex items-center gap-4 bg-muted/50 px-4 py-2 rounded-md border border-border">
            <span className="text-xs text-muted-foreground uppercase font-bold">LATEST:</span>
            {latestSignals?.slice(0, 3).map(sig => (
              <div key={sig.id} className="flex items-center gap-2 text-xs font-mono">
                <span className={sig.symbol === 'XAUUSD' ? 'text-amber-500' : 'text-blue-400'}>{sig.symbol}</span>
                <span className={sig.direction === 'BUY' ? 'text-green-500' : 'text-red-500'}>{sig.direction}</span>
                <span>{formatPrice(sig.entryPrice, sig.symbol)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Stats Bar */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="bg-card border-border">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Win Rate</p>
                <p className="text-2xl font-bold" data-testid="stat-winrate">{stats?.winRate.toFixed(1) || 0}%</p>
              </div>
              <Target className="h-8 w-8 text-primary opacity-50" />
            </CardContent>
          </Card>
          <Card className="bg-card border-border">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Signals</p>
                <p className="text-2xl font-bold" data-testid="stat-totalsignals">{stats?.totalSignals || 0}</p>
              </div>
              <Activity className="h-8 w-8 text-blue-500 opacity-50" />
            </CardContent>
          </Card>
          <Card className="bg-card border-border">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Wins / Losses</p>
                <p className="text-2xl font-bold text-green-500" data-testid="stat-wl">
                  {stats?.wins || 0} <span className="text-muted-foreground text-sm font-normal">/</span> <span className="text-red-500">{stats?.losses || 0}</span>
                </p>
              </div>
              <TrendingUp className="h-8 w-8 text-green-500 opacity-50" />
            </CardContent>
          </Card>
          <Card className="bg-card border-border">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Pending</p>
                <p className="text-2xl font-bold text-yellow-500" data-testid="stat-pending">{stats?.pending || 0}</p>
              </div>
              <TrendingDown className="h-8 w-8 text-yellow-500 opacity-50" />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Macro Sentiment Panel ──────────────────────────────────────────── */}
      <div className="mb-6">
        <h2 className="text-lg font-semibold border-b border-border pb-2 mb-4 flex items-center gap-2">
          <Newspaper className="h-5 w-5 text-blue-400" />
          Macro Sentiment
          {highImpactToday.length > 0 && (
            <span className="ml-1 flex items-center gap-1 text-red-400 text-sm font-normal">
              <AlertTriangle className="h-4 w-4" />
              HIGH-IMPACT EVENT TODAY
            </span>
          )}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Fear & Greed Index */}
          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase font-bold mb-3">Crypto Fear &amp; Greed</p>
              {macro?.fearGreed ? (
                <>
                  <div className="flex items-end gap-3 mb-3">
                    <span className={`text-5xl font-mono font-bold ${fngColor(macro.fearGreed.value)}`}>
                      {macro.fearGreed.value}
                    </span>
                    <div className="pb-1">
                      <span className="text-2xl">{fngEmoji(macro.fearGreed.value)}</span>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-muted overflow-hidden mb-2">
                    <div
                      className={`h-full rounded-full transition-all ${fngBgColor(macro.fearGreed.value)}`}
                      style={{ width: `${macro.fearGreed.value}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-muted-foreground mb-3">
                    <span>Extreme Fear</span>
                    <span>Extreme Greed</span>
                  </div>
                  <Badge variant="outline" className={`text-xs ${fngColor(macro.fearGreed.value)}`}>
                    {macro.fearGreed.classification}
                  </Badge>
                </>
              ) : (
                <div className="text-muted-foreground text-sm py-4 text-center">Loading F&G data...</div>
              )}
            </CardContent>
          </Card>

          {/* Market Bias & Impact */}
          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase font-bold mb-3">Macro Bias</p>
              {macro ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={`text-sm font-semibold px-3 py-1 ${biasBadge(macro.sentimentBias)}`}>
                      {macro.sentimentBias}
                    </Badge>
                    {macro.confidenceModifier !== 0 && (
                      <span className={`text-xs font-mono ${macro.confidenceModifier > 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {macro.confidenceModifier > 0 ? `+${macro.confidenceModifier}` : macro.confidenceModifier}% adj
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{macro.summary}</p>

                  {/* XAU/USD Gold Impact */}
                  <div className="border border-amber-500/20 bg-amber-500/5 rounded p-2">
                    <p className="text-[10px] text-amber-400 font-semibold uppercase mb-1">XAU/USD Outlook</p>
                    <p className="text-[10px] text-amber-300/80 leading-relaxed">{macro.goldImpact}</p>
                  </div>

                  {/* Crypto Impact */}
                  <div className="border border-blue-500/20 bg-blue-500/5 rounded p-2">
                    <p className="text-[10px] text-blue-400 font-semibold uppercase mb-1">Crypto Outlook</p>
                    <p className="text-[10px] text-blue-300/80 leading-relaxed">{macro.cryptoImpact}</p>
                  </div>
                </div>
              ) : (
                <div className="text-muted-foreground text-sm py-4 text-center">Loading...</div>
              )}
            </CardContent>
          </Card>

          {/* Upcoming Events */}
          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase font-bold mb-3 flex items-center gap-1">
                <Calendar className="h-3 w-3" /> Upcoming Events
              </p>
              {macro ? (
                <div className="space-y-2">
                  {hasTodayEvents && macro.todayEvents.map((ev, i) => (
                    <div key={i} className="flex items-start gap-2 p-2 rounded bg-red-500/5 border border-red-500/20">
                      <AlertTriangle className="h-3 w-3 text-red-400 mt-0.5 flex-shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 mb-0.5">
                          <Badge variant="outline" className={`text-[9px] px-1 py-0 ${impactBadge(ev.impact)}`}>{ev.impact}</Badge>
                          <span className="text-[9px] text-red-400 font-bold">TODAY</span>
                        </div>
                        <p className="text-xs font-semibold text-foreground leading-tight">{ev.name}</p>
                      </div>
                    </div>
                  ))}
                  {macro.upcomingEvents.slice(0, hasTodayEvents ? 3 : 4).map((ev, i) => (
                    <div key={i} className="flex items-start gap-2 py-1.5 border-b border-border last:border-0">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1 mb-0.5">
                          <Badge variant="outline" className={`text-[9px] px-1 py-0 ${impactBadge(ev.impact)}`}>{ev.impact}</Badge>
                          <span className="text-[9px] text-muted-foreground font-mono">{ev.date}</span>
                        </div>
                        <p className="text-xs text-foreground leading-tight">{ev.name}</p>
                      </div>
                    </div>
                  ))}
                  {!macro.upcomingEvents.length && !hasTodayEvents && (
                    <p className="text-xs text-muted-foreground">No major events in next 7 days</p>
                  )}
                </div>
              ) : (
                <div className="text-muted-foreground text-sm py-4 text-center">Loading...</div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Latest Signals ─────────────────────────────────────────────────── */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold border-b border-border pb-2">Latest Signals</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {signals?.map((signal) => {
            const isBuy = signal.direction === 'BUY';
            const isGold = signal.symbol === 'XAUUSD';

            return (
              <Card key={signal.id} className="bg-card border-border flex flex-col" data-testid={`card-signal-${signal.id}`}>
                <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={`font-mono ${isGold ? 'text-amber-500 border-amber-500/20 bg-amber-500/10' : 'text-blue-400 border-blue-400/20 bg-blue-400/10'}`}>
                      {signal.symbol}
                    </Badge>
                    <Badge variant={isBuy ? "default" : "destructive"} className={`font-bold ${isBuy ? 'bg-green-500/20 text-green-500 hover:bg-green-500/30' : 'bg-red-500/20 text-red-500 hover:bg-red-500/30'}`}>
                      {signal.direction}
                    </Badge>
                  </div>
                  <span className="text-xs text-muted-foreground font-mono">{formatDate(signal.createdAt)}</span>
                </CardHeader>
                <CardContent className="p-4 pt-2 flex-1 flex flex-col">
                  <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm font-mono mb-4">
                    <div>
                      <span className="text-muted-foreground text-xs block">ENTRY</span>
                      <span className="font-bold">{formatPrice(signal.entryPrice, signal.symbol)}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs block">STOP LOSS</span>
                      <span className="text-red-400">{formatPrice(signal.stopLoss, signal.symbol)}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-muted-foreground text-xs block mb-1">TAKE PROFITS</span>
                      <div className="grid grid-cols-3 gap-1">
                        <div className="bg-green-500/5 border border-green-500/20 rounded px-1 py-1 text-center min-w-0">
                          <span className="text-[9px] text-muted-foreground block">TP1</span>
                          <span className="font-mono text-[9px] text-green-400 font-semibold block leading-tight">{formatPriceCompact(signal.takeProfit1)}</span>
                        </div>
                        <div className="bg-green-500/5 border border-green-500/20 rounded px-1 py-1 text-center min-w-0">
                          <span className="text-[9px] text-muted-foreground block">TP2</span>
                          <span className="font-mono text-[9px] text-green-500 font-semibold block leading-tight">{formatPriceCompact(signal.takeProfit2)}</span>
                        </div>
                        <div className="bg-green-500/5 border border-green-500/20 rounded px-1 py-1 text-center min-w-0">
                          <span className="text-[9px] text-muted-foreground block">TP3</span>
                          <span className="font-mono text-[9px] text-green-600 font-semibold block leading-tight">{formatPriceCompact(signal.takeProfit3)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-auto space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-muted-foreground">Confidence</span>
                        <span className={signal.confidence >= 70 ? 'text-green-500' : signal.confidence >= 50 ? 'text-yellow-500' : 'text-red-500'}>
                          {signal.confidence}%
                        </span>
                      </div>
                      <Progress
                        value={signal.confidence}
                        className="h-1.5"
                        indicatorClassName={signal.confidence >= 70 ? 'bg-green-500' : signal.confidence >= 50 ? 'bg-yellow-500' : 'bg-red-500'}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-border">
                      <div className="flex gap-2 text-muted-foreground">
                        <span>{signal.timeframe}</span>
                        <span>•</span>
                        <span>{signal.strategy}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {signal.telegramSent && <Send className="h-3 w-3 text-blue-400" />}
                        {signal.outcome && (
                          <Badge variant="outline" className={signal.outcome === 'WIN' ? 'text-green-500 border-green-500/30' : 'text-red-500 border-red-500/30'}>
                            {signal.outcome}
                          </Badge>
                        )}
                        {!signal.outcome && (
                          <Badge variant="outline" className="text-yellow-500 border-yellow-500/30">PENDING</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
