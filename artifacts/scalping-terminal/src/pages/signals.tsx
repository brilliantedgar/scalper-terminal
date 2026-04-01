import { useState } from "react";
import { useGetSignals, useGetSignal, useUpdateSignalOutcome, getGetSignalsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { formatPrice, formatDate } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Send, Check, X, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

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
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleUpdateOutcome = (id: number, outcome: 'WIN' | 'LOSS', e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    updateOutcome.mutate({ id, data: { outcome } }, {
      onSuccess: () => {
        toast({ title: "Outcome updated", description: `Signal marked as ${outcome}` });
        queryClient.invalidateQueries({ queryKey: getGetSignalsQueryKey() });
        if (selectedSignalId === id) {
          queryClient.invalidateQueries({ queryKey: ['/api/signals', id] });
        }
      }
    });
  };

  return (
    <div className="flex-1 overflow-auto bg-background p-6 flex flex-col h-full">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Signal History</h1>
        
        <div className="flex items-center gap-2">
          <Select value={symbolFilter} onValueChange={setSymbolFilter}>
            <SelectTrigger className="w-[120px]" data-testid="filter-symbol">
              <SelectValue placeholder="Symbol" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Symbols</SelectItem>
              <SelectItem value="XAUUSD">XAUUSD</SelectItem>
              <SelectItem value="BTCUSDT">BTCUSDT</SelectItem>
              <SelectItem value="ETHUSDT">ETHUSDT</SelectItem>
              <SelectItem value="BNBUSDT">BNBUSDT</SelectItem>
            </SelectContent>
          </Select>
          
          <Select value={directionFilter} onValueChange={setDirectionFilter}>
            <SelectTrigger className="w-[120px]" data-testid="filter-direction">
              <SelectValue placeholder="Direction" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Directions</SelectItem>
              <SelectItem value="BUY">BUY</SelectItem>
              <SelectItem value="SELL">SELL</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card className="flex-1 overflow-hidden flex flex-col bg-card border-border">
        <div className="overflow-auto flex-1">
          <Table>
            <TableHeader className="bg-muted/50 sticky top-0 z-10 backdrop-blur-sm">
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Symbol</TableHead>
                <TableHead>Dir</TableHead>
                <TableHead className="text-right">Entry</TableHead>
                <TableHead className="text-right">SL</TableHead>
                <TableHead className="text-right">Take Profits</TableHead>
                <TableHead className="text-right">Conf</TableHead>
                <TableHead>Indicators</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-10 text-muted-foreground">Loading signals...</TableCell>
                </TableRow>
              ) : signals?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-10 text-muted-foreground">No signals found matching criteria.</TableCell>
                </TableRow>
              ) : (
                signals?.map((signal) => {
                  const isBuy = signal.direction === 'BUY';
                  const isGold = signal.symbol === 'XAUUSD';
                  
                  return (
                    <TableRow 
                      key={signal.id} 
                      className="group hover:bg-muted/50 cursor-pointer" 
                      onClick={() => setSelectedSignalId(signal.id)}
                      data-testid={`row-signal-${signal.id}`}
                    >
                      <TableCell className="font-mono text-xs whitespace-nowrap">{formatDate(signal.createdAt)}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`font-mono ${isGold ? 'text-amber-500 border-amber-500/20' : 'text-blue-400 border-blue-400/20'}`}>
                          {signal.symbol}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className={`font-bold text-xs ${isBuy ? 'text-green-500' : 'text-red-500'}`}>
                          {signal.direction}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono">{formatPrice(signal.entryPrice, signal.symbol)}</TableCell>
                      <TableCell className="text-right font-mono text-red-400">{formatPrice(signal.stopLoss, signal.symbol)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-col gap-0.5 items-end font-mono text-[10px]">
                          <span className="text-green-400"><span className="text-muted-foreground mr-1">TP1</span>{formatPrice(signal.takeProfit1, signal.symbol)}</span>
                          <span className="text-green-500"><span className="text-muted-foreground mr-1">TP2</span>{formatPrice(signal.takeProfit2, signal.symbol)}</span>
                          <span className="text-green-600"><span className="text-muted-foreground mr-1">TP3</span>{formatPrice(signal.takeProfit3, signal.symbol)}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className={`font-mono ${signal.confidence >= 70 ? 'text-green-500' : signal.confidence >= 50 ? 'text-yellow-500' : 'text-red-500'}`}>
                          {signal.confidence}%
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1 text-[10px] font-mono text-muted-foreground">
                          <div className="flex gap-2">
                            <span title="RSI">RSI:{signal.rsi.toFixed(1)}</span>
                            <span title="MACD">MACD:{signal.macd.toFixed(2)}</span>
                          </div>
                          <div className="flex gap-2">
                            <span title="EMA Fast">E:{formatPrice(signal.emaFast, signal.symbol)}</span>
                            {signal.telegramSent && <Send className="h-3 w-3 text-blue-400 ml-auto" />}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {signal.outcome ? (
                          <Badge variant="outline" className={signal.outcome === 'WIN' ? 'text-green-500 border-green-500/30' : 'text-red-500 border-red-500/30'}>
                            {signal.outcome}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-yellow-500 border-yellow-500/30">PENDING</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {!signal.outcome && (
                            <>
                              <Button 
                                size="icon" 
                                variant="outline" 
                                className="h-6 w-6 text-green-500 border-green-500/30 hover:bg-green-500/10"
                                onClick={(e) => handleUpdateOutcome(signal.id, 'WIN', e)}
                                disabled={updateOutcome.isPending}
                                data-testid={`btn-win-${signal.id}`}
                                title="Mark as WIN"
                              >
                                <Check className="h-3 w-3" />
                              </Button>
                              <Button 
                                size="icon" 
                                variant="outline" 
                                className="h-6 w-6 text-red-500 border-red-500/30 hover:bg-red-500/10"
                                onClick={(e) => handleUpdateOutcome(signal.id, 'LOSS', e)}
                                disabled={updateOutcome.isPending}
                                data-testid={`btn-loss-${signal.id}`}
                                title="Mark as LOSS"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Dialog open={!!selectedSignalId} onOpenChange={(open) => !open && setSelectedSignalId(null)}>
        <DialogContent className="sm:max-w-[500px] border-border bg-card">
          {signalDetails ? (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3 mb-2">
                  <Badge variant="outline" className={`font-mono text-lg ${signalDetails.symbol === 'XAUUSD' ? 'text-amber-500 border-amber-500/30 bg-amber-500/10' : 'text-blue-400 border-blue-400/30 bg-blue-400/10'}`}>
                    {signalDetails.symbol}
                  </Badge>
                  <Badge variant={signalDetails.direction === 'BUY' ? "default" : "destructive"} className={`font-bold text-lg px-3 ${signalDetails.direction === 'BUY' ? 'bg-green-500/20 text-green-500' : 'bg-red-500/20 text-red-500'}`}>
                    {signalDetails.direction}
                  </Badge>
                  {signalDetails.outcome && (
                    <Badge variant="outline" className={`ml-auto ${signalDetails.outcome === 'WIN' ? 'text-green-500 border-green-500/30' : 'text-red-500 border-red-500/30'}`}>
                      {signalDetails.outcome}
                    </Badge>
                  )}
                </div>
                <DialogTitle className="sr-only">Signal Details</DialogTitle>
                <DialogDescription>
                  Generated on {new Date(signalDetails.createdAt).toLocaleString()}
                </DialogDescription>
              </DialogHeader>
              
              <div className="grid grid-cols-2 gap-y-4 gap-x-6 py-4">
                <div className="bg-muted/20 p-3 rounded-md border border-border">
                  <p className="text-xs text-muted-foreground mb-1">ENTRY PRICE</p>
                  <p className="font-mono text-xl font-bold">{formatPrice(signalDetails.entryPrice, signalDetails.symbol)}</p>
                </div>
                <div className="bg-muted/20 p-3 rounded-md border border-red-900/30">
                  <p className="text-xs text-red-400/70 mb-1">STOP LOSS</p>
                  <p className="font-mono text-xl text-red-400 font-bold">{formatPrice(signalDetails.stopLoss, signalDetails.symbol)}</p>
                </div>
                <div className="col-span-2 bg-muted/20 p-3 rounded-md border border-green-900/30">
                  <p className="text-xs text-green-400/70 mb-2">TAKE PROFITS</p>
                  <div className="flex justify-between font-mono">
                    <div className="text-center">
                      <span className="text-[10px] text-muted-foreground block mb-1">TP1</span>
                      <span className="text-green-400 font-bold">{formatPrice(signalDetails.takeProfit1, signalDetails.symbol)}</span>
                    </div>
                    <div className="text-center border-l border-border pl-4">
                      <span className="text-[10px] text-muted-foreground block mb-1">TP2</span>
                      <span className="text-green-500 font-bold">{formatPrice(signalDetails.takeProfit2, signalDetails.symbol)}</span>
                    </div>
                    <div className="text-center border-l border-border pl-4">
                      <span className="text-[10px] text-muted-foreground block mb-1">TP3</span>
                      <span className="text-green-600 font-bold">{formatPrice(signalDetails.takeProfit3, signalDetails.symbol)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-2 border-t border-border">
                <h4 className="text-sm font-semibold text-muted-foreground">Technical Indicators</h4>
                <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                  <div className="bg-muted/20 p-2 rounded border border-border">
                    <span className="block text-muted-foreground mb-1">RSI</span>
                    <span className={signalDetails.rsi < 30 ? 'text-green-400' : signalDetails.rsi > 70 ? 'text-red-400' : ''}>{signalDetails.rsi.toFixed(2)}</span>
                  </div>
                  <div className="bg-muted/20 p-2 rounded border border-border">
                    <span className="block text-muted-foreground mb-1">MACD</span>
                    <span>{signalDetails.macd.toFixed(4)}</span>
                  </div>
                  <div className="bg-muted/20 p-2 rounded border border-border">
                    <span className="block text-muted-foreground mb-1">Conf</span>
                    <span className={signalDetails.confidence >= 70 ? 'text-green-500' : 'text-yellow-500'}>{signalDetails.confidence}%</span>
                  </div>
                  <div className="bg-muted/20 p-2 rounded border border-border col-span-3 flex justify-between">
                    <div>
                      <span className="block text-muted-foreground mb-1">EMA Fast / Slow</span>
                      <span>{formatPrice(signalDetails.emaFast, signalDetails.symbol)} / {formatPrice(signalDetails.emaSlow, signalDetails.symbol)}</span>
                    </div>
                    <div className="text-right">
                      <span className="block text-muted-foreground mb-1">Volume</span>
                      <span>{signalDetails.volume.toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              </div>

              {!signalDetails.outcome && (
                <div className="flex gap-2 pt-4 justify-end border-t border-border mt-4">
                  <Button 
                    variant="outline" 
                    className="border-green-500/30 text-green-500 hover:bg-green-500/10 hover:text-green-400 gap-2"
                    onClick={() => handleUpdateOutcome(signalDetails.id, 'WIN')}
                    disabled={updateOutcome.isPending}
                  >
                    <Check className="h-4 w-4" /> Mark WIN
                  </Button>
                  <Button 
                    variant="outline" 
                    className="border-red-500/30 text-red-500 hover:bg-red-500/10 hover:text-red-400 gap-2"
                    onClick={() => handleUpdateOutcome(signalDetails.id, 'LOSS')}
                    disabled={updateOutcome.isPending}
                  >
                    <X className="h-4 w-4" /> Mark LOSS
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div className="py-10 text-center text-muted-foreground">Loading details...</div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
