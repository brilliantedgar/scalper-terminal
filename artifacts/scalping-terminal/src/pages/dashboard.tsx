import { useGetSignals, useGetStats, useGetLatestSignals } from "@workspace/api-client-react";
import { formatPrice, formatPriceCompact, formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Send, Target, TrendingDown, TrendingUp, Activity } from "lucide-react";

export default function Dashboard() {
  const { data: stats } = useGetStats({ query: { refetchInterval: 10000 } });
  const { data: signals } = useGetSignals({ limit: 20 }, { query: { refetchInterval: 10000 } });
  const { data: latestSignals } = useGetLatestSignals({ query: { refetchInterval: 10000 } });

  return (
    <div className="flex-1 overflow-auto bg-background p-6">
      <div className="mb-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Real-Time Dashboard</h1>
          {/* Ticker tape for latest signals */}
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
