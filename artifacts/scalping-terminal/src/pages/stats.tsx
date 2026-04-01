import { useState } from "react";
import { useGetStats, useGetSymbolStats } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Cell } from "recharts";

export default function Stats() {
  const [selectedSymbol, setSelectedSymbol] = useState<string>("XAUUSD");
  const { data: stats, isLoading } = useGetStats({ query: { refetchInterval: 30000 } });
  const { data: symbolStats } = useGetSymbolStats(selectedSymbol, { query: { enabled: !!selectedSymbol, refetchInterval: 30000 } });

  if (isLoading) {
    return <div className="p-6 text-muted-foreground">Loading analytics...</div>;
  }

  if (!stats) return null;

  // Prepare chart data
  const chartData = stats.bySymbol.map(s => ({
    name: s.symbol,
    winRate: s.winRate,
    wins: s.wins,
    losses: s.losses,
    fill: s.symbol === 'XAUUSD' ? '#f59e0b' : '#3b82f6' // Amber for Gold, Blue for crypto
  }));

  return (
    <div className="flex-1 overflow-auto bg-background p-6">
      <div className="mb-6 flex flex-col gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Performance Analytics</h1>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="bg-card border-border lg:col-span-2">
            <CardHeader>
              <CardTitle>Win Rate by Symbol</CardTitle>
              <CardDescription>Overall performance across different pairs</CardDescription>
            </CardHeader>
            <CardContent className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#333" vertical={false} />
                  <XAxis dataKey="name" stroke="#888" tick={{fill: '#888'}} />
                  <YAxis stroke="#888" tick={{fill: '#888'}} domain={[0, 100]} tickFormatter={(val) => `${val}%`} />
                  <RechartsTooltip 
                    cursor={{fill: '#222'}} 
                    contentStyle={{backgroundColor: '#111', borderColor: '#333', color: '#fff'}}
                    itemStyle={{color: '#fff'}}
                    formatter={(value: number) => [`${value.toFixed(1)}%`, 'Win Rate']}
                  />
                  <Bar dataKey="winRate" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="bg-card border-border flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="space-y-1">
                <CardTitle>Symbol Focus</CardTitle>
                <CardDescription>Deep dive</CardDescription>
              </div>
              <Select value={selectedSymbol} onValueChange={setSelectedSymbol}>
                <SelectTrigger className="w-[110px] h-8 text-xs font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="XAUUSD">XAUUSD</SelectItem>
                  <SelectItem value="BTCUSDT">BTCUSDT</SelectItem>
                  <SelectItem value="ETHUSDT">ETHUSDT</SelectItem>
                  <SelectItem value="BNBUSDT">BNBUSDT</SelectItem>
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-center gap-6 pb-6">
              {symbolStats ? (
                <>
                  <div className="text-center space-y-2">
                    <p className="text-sm text-muted-foreground">Win Rate</p>
                    <p className="text-5xl font-bold text-primary">{symbolStats.winRate.toFixed(1)}%</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-center">
                    <div className="bg-muted/30 rounded-md p-3 border border-border">
                      <p className="text-xs text-muted-foreground mb-1">Wins</p>
                      <p className="text-xl font-bold text-green-500">{symbolStats.wins}</p>
                    </div>
                    <div className="bg-muted/30 rounded-md p-3 border border-border">
                      <p className="text-xs text-muted-foreground mb-1">Losses</p>
                      <p className="text-xl font-bold text-red-500">{symbolStats.losses}</p>
                    </div>
                    <div className="bg-muted/30 rounded-md p-3 border border-border">
                      <p className="text-xs text-muted-foreground mb-1">Total Signals</p>
                      <p className="text-xl font-bold">{symbolStats.totalSignals}</p>
                    </div>
                    <div className="bg-muted/30 rounded-md p-3 border border-border">
                      <p className="text-xs text-muted-foreground mb-1">Avg Conf</p>
                      <p className="text-xl font-bold">{symbolStats.avgConfidence.toFixed(1)}%</p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center text-muted-foreground">Select a symbol...</div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-card border-border flex flex-col lg:col-span-3">
            <CardHeader>
              <CardTitle>Symbol Breakdown</CardTitle>
            </CardHeader>
            <CardContent className="flex-1">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Symbol</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">W/L</TableHead>
                    <TableHead className="text-right">Win Rate</TableHead>
                    <TableHead className="text-right">Avg Conf</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.bySymbol.map((s) => (
                    <TableRow key={s.symbol}>
                      <TableCell>
                        <Badge variant="outline" className={`font-mono ${s.symbol === 'XAUUSD' ? 'text-amber-500 border-amber-500/20' : 'text-blue-400 border-blue-400/20'}`}>
                          {s.symbol}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono">{s.totalSignals}</TableCell>
                      <TableCell className="text-right font-mono">
                        <span className="text-green-500">{s.wins}</span> / <span className="text-red-500">{s.losses}</span>
                      </TableCell>
                      <TableCell className="text-right font-bold text-primary">
                        {s.winRate.toFixed(1)}%
                      </TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">
                        {s.avgConfidence.toFixed(1)}%
                      </TableCell>
                    </TableRow>
                  ))}
                  {/* Total Row */}
                  <TableRow className="bg-muted/30 font-bold">
                    <TableCell>TOTAL</TableCell>
                    <TableCell className="text-right font-mono">{stats.totalSignals}</TableCell>
                    <TableCell className="text-right font-mono">
                      <span className="text-green-500">{stats.wins}</span> / <span className="text-red-500">{stats.losses}</span>
                    </TableCell>
                    <TableCell className="text-right text-primary">{stats.winRate.toFixed(1)}%</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{stats.avgConfidence.toFixed(1)}%</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
