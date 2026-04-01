import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useGetSettings, useUpdateSettings, useTriggerEngine, getGetSettingsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Play, Settings2, Save } from "lucide-react";

const settingsSchema = z.object({
  engineEnabled: z.boolean(),
  telegramEnabled: z.boolean(),
  scanIntervalSeconds: z.coerce.number().min(1).max(3600),
  minConfidence: z.coerce.number().min(0).max(100),
  rsiOversold: z.coerce.number().min(0).max(100),
  rsiOverbought: z.coerce.number().min(0).max(100),
  emaFastPeriod: z.coerce.number().min(1).max(200),
  emaSlowPeriod: z.coerce.number().min(1).max(200),
});

export default function Settings() {
  const { data: settings, isLoading } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const triggerEngine = useTriggerEngine();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof settingsSchema>>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      engineEnabled: false,
      telegramEnabled: false,
      scanIntervalSeconds: 60,
      minConfidence: 70,
      rsiOversold: 30,
      rsiOverbought: 70,
      emaFastPeriod: 9,
      emaSlowPeriod: 21,
    }
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        engineEnabled: settings.engineEnabled,
        telegramEnabled: settings.telegramEnabled,
        scanIntervalSeconds: settings.scanIntervalSeconds,
        minConfidence: settings.minConfidence,
        rsiOversold: settings.rsiOversold,
        rsiOverbought: settings.rsiOverbought,
        emaFastPeriod: settings.emaFastPeriod,
        emaSlowPeriod: settings.emaSlowPeriod,
      });
    }
  }, [settings, form]);

  const onSubmit = (values: z.infer<typeof settingsSchema>) => {
    updateSettings.mutate({ data: values }, {
      onSuccess: () => {
        toast({ title: "Settings saved", description: "Engine configuration updated successfully." });
        queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      }
    });
  };

  const handleTrigger = () => {
    triggerEngine.mutate(undefined, {
      onSuccess: (res) => {
        toast({ 
          title: "Scan Complete", 
          description: `Triggered manual scan. Found ${res.newSignals} new signals.`,
          variant: res.newSignals > 0 ? "default" : "default" 
        });
      },
      onError: () => {
        toast({ title: "Scan Failed", description: "Could not complete manual scan.", variant: "destructive" });
      }
    });
  };

  if (isLoading) return <div className="p-6 text-muted-foreground">Loading settings...</div>;

  return (
    <div className="flex-1 overflow-auto bg-background p-6">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Engine Configuration</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage scanning parameters and integrations</p>
        </div>
        <Button 
          onClick={handleTrigger} 
          disabled={triggerEngine.isPending}
          className="gap-2"
          data-testid="btn-trigger-scan"
        >
          <Play className="h-4 w-4" />
          {triggerEngine.isPending ? "Scanning..." : "Trigger Scan Now"}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings2 className="h-5 w-5 text-primary" />
                  Core Settings
                </CardTitle>
                <CardDescription>Main engine switches and timings</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <FormField
                  control={form.control}
                  name="engineEnabled"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border border-border p-4 bg-muted/20">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base">Enable Scanning Engine</FormLabel>
                        <FormDescription>Automatically scan markets for signals</FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-engine" />
                      </FormControl>
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="telegramEnabled"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border border-border p-4 bg-muted/20">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base">Telegram Notifications</FormLabel>
                        <FormDescription>Send alerts to configured Telegram chat</FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-telegram" />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="scanIntervalSeconds"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Scan Interval (s)</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="font-mono bg-muted/20" data-testid="input-interval" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="minConfidence"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Min Confidence (%)</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="font-mono bg-muted/20" data-testid="input-confidence" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle>Technical Indicators</CardTitle>
                <CardDescription>Adjust indicator thresholds and periods</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="rsiOversold"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>RSI Oversold</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="font-mono bg-muted/20" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="rsiOverbought"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>RSI Overbought</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="font-mono bg-muted/20" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="emaFastPeriod"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>EMA Fast Period</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="font-mono bg-muted/20" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="emaSlowPeriod"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>EMA Slow Period</FormLabel>
                        <FormControl>
                          <Input type="number" {...field} className="font-mono bg-muted/20" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>
            
            <div className="flex justify-end">
              <Button type="submit" disabled={updateSettings.isPending || !form.formState.isDirty} className="gap-2" data-testid="btn-save-settings">
                <Save className="h-4 w-4" />
                {updateSettings.isPending ? "Saving..." : "Save Configuration"}
              </Button>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
}
