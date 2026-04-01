import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useGetSettings, useUpdateSettings, useTriggerEngine, getGetSettingsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Play, Save } from "lucide-react";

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

type FormValues = z.infer<typeof settingsSchema>;

function BBInput({ label, description, ...props }: React.ComponentPropsWithoutRef<typeof Input> & { label: string; description?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-[10px] font-bold tracking-widest text-[#858585] uppercase">{label}</p>
      <Input
        type="number"
        {...props}
        className="h-8 bg-[#111] border-[#252525] text-[#E0E0E0] font-mono text-[12px] focus:border-[#F37021] focus:ring-0 rounded-none"
      />
      {description && <p className="text-[10px] text-[#404040]">{description}</p>}
    </div>
  );
}

function BBToggle({ label, description, checked, onChange, testId }: { label: string; description?: string; checked: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-[#1A1A1A] last:border-b-0">
      <div>
        <p className="text-[11px] font-bold tracking-wider text-[#D0D0D0]">{label}</p>
        {description && <p className="text-[10px] text-[#505050] mt-0.5">{description}</p>}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-bold" style={{ color: checked ? "#00C073" : "#505050" }}>
          {checked ? "ON" : "OFF"}
        </span>
        <Switch
          checked={checked}
          onCheckedChange={onChange}
          data-testid={testId}
          className="data-[state=checked]:bg-[#00C073]"
        />
      </div>
    </div>
  );
}

function PanelSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-[#0D0D0D] border border-[#1E1E1E]">
      <div className="bb-panel-header border-b border-[#1E1E1E]">
        <span className="bb-label">{title}</span>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

export default function Settings() {
  const { data: settings, isLoading } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const triggerEngine  = useTriggerEngine();
  const queryClient    = useQueryClient();
  const { toast }      = useToast();

  const form = useForm<FormValues>({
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
    },
  });

  useEffect(() => {
    if (settings) form.reset(settings as FormValues);
  }, [settings, form]);

  const onSubmit = (values: FormValues) => {
    updateSettings.mutate({ data: values }, {
      onSuccess: () => {
        toast({ title: "Configuration saved" });
        queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      },
    });
  };

  const handleTrigger = () => {
    triggerEngine.mutate(undefined, {
      onSuccess: (res) => {
        toast({ title: `Scan complete — ${res.newSignals} new signals` });
      },
      onError: () => {
        toast({ title: "Scan failed", variant: "destructive" });
      },
    });
  };

  if (isLoading) return (
    <div className="flex-1 flex items-center justify-center text-[#505050] tracking-widest text-[11px] bg-[#0A0A0A]">
      LOADING CONFIGURATION...
    </div>
  );

  return (
    <div className="flex-1 overflow-auto bg-[#0A0A0A]">

      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 h-10 bg-[#0D0D0D] border-b border-[#1E1E1E] flex items-center justify-between px-4">
        <span className="text-[11px] font-bold text-[#F37021] tracking-widest">ENGINE CONFIGURATION</span>
        <Button
          onClick={handleTrigger}
          disabled={triggerEngine.isPending}
          className="h-7 px-3 gap-1.5 text-[10px] font-bold tracking-wider bg-[#1A0E00] border border-[#F37021] text-[#F37021] hover:bg-[#F37021] hover:text-black rounded-none"
          data-testid="btn-trigger-scan"
        >
          <Play className="h-3 w-3" />
          {triggerEngine.isPending ? "SCANNING..." : "TRIGGER SCAN NOW"}
        </Button>
      </div>

      <div className="p-4">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

              {/* Left Column */}
              <div className="flex flex-col gap-4">

                {/* Engine Toggles */}
                <PanelSection title="CORE SWITCHES">
                  <FormField control={form.control} name="engineEnabled" render={({ field }) => (
                    <FormItem>
                      <BBToggle
                        label="SCANNING ENGINE"
                        description="Automatically scan markets for signals"
                        checked={field.value}
                        onChange={field.onChange}
                        testId="switch-engine"
                      />
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="telegramEnabled" render={({ field }) => (
                    <FormItem>
                      <BBToggle
                        label="TELEGRAM ALERTS"
                        description="Send signal alerts to configured Telegram chat"
                        checked={field.value}
                        onChange={field.onChange}
                        testId="switch-telegram"
                      />
                      <FormMessage />
                    </FormItem>
                  )} />
                </PanelSection>

                {/* Timing & Confidence */}
                <PanelSection title="SCAN PARAMETERS">
                  <div className="grid grid-cols-2 gap-3">
                    <FormField control={form.control} name="scanIntervalSeconds" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">Scan Interval</FormLabel>
                        <FormControl>
                          <BBInput label="SCAN INTERVAL (s)" description="Seconds between scans" {...field} data-testid="input-interval" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="minConfidence" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">Min Confidence</FormLabel>
                        <FormControl>
                          <BBInput label="MIN CONFIDENCE (%)" description="Signals below threshold are dropped" {...field} data-testid="input-confidence" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>
                </PanelSection>
              </div>

              {/* Right Column */}
              <div className="flex flex-col gap-4">

                {/* Indicator Tuning */}
                <PanelSection title="TECHNICAL INDICATORS">
                  <div className="grid grid-cols-2 gap-3">
                    <FormField control={form.control} name="rsiOversold" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">RSI Oversold</FormLabel>
                        <FormControl>
                          <BBInput label="RSI OVERSOLD" description="BUY zone threshold" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="rsiOverbought" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">RSI Overbought</FormLabel>
                        <FormControl>
                          <BBInput label="RSI OVERBOUGHT" description="SELL zone threshold" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="emaFastPeriod" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">EMA Fast</FormLabel>
                        <FormControl>
                          <BBInput label="EMA FAST PERIOD" description="Short-term trend period" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="emaSlowPeriod" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="sr-only">EMA Slow</FormLabel>
                        <FormControl>
                          <BBInput label="EMA SLOW PERIOD" description="Long-term trend period" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>
                </PanelSection>

                {/* Gold strategy info */}
                <div className="bg-[#0D0D0D] border border-[#1E1E1E] p-4">
                  <p className="bb-label mb-3">XAU/USD GOLD STRATEGY (AUTO)</p>
                  <div className="space-y-1.5 text-[11px] text-[#505050]">
                    {[
                      "ADX(14) trend strength filter — ADX > 18 required",
                      "EMA20/EMA50 alignment + EMA slope confirmation",
                      "Dual RSI — RSI(6) momentum + RSI(14) zone",
                      "Pin bar & engulfing candlestick patterns",
                      "MACD cross + divergence detection",
                      "Bollinger Bands bounce / rejection zones",
                      "Stochastic RSI overbought/oversold",
                      "ATR volatility gate — skips quiet markets",
                      "Min 3-factor confluence required",
                    ].map((rule) => (
                      <div key={rule} className="flex gap-2">
                        <span className="text-[#F37021] shrink-0">▸</span>
                        <span>{rule}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Save Button */}
            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={updateSettings.isPending || !form.formState.isDirty}
                className="h-8 px-4 gap-2 text-[10px] font-bold tracking-wider bg-[#F37021] hover:bg-[#E06010] text-black rounded-none"
                data-testid="btn-save-settings"
              >
                <Save className="h-3.5 w-3.5" />
                {updateSettings.isPending ? "SAVING..." : "SAVE CONFIGURATION"}
              </Button>
            </div>

          </form>
        </Form>
      </div>
    </div>
  );
}
