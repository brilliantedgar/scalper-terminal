import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { useHealthCheck } from "@workspace/api-client-react";

function LiveClock() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="font-mono text-[11px] text-[#858585]">
      {time.toUTCString().slice(17, 25)} UTC
    </span>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: health } = useHealthCheck({ query: { refetchInterval: 30000 } });

  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  const navItems = [
    { href: "/",         label: "DASHBOARD",  key: "dashboard" },
    { href: "/signals",  label: "SIGNALS",    key: "signals"   },
    { href: "/stats",    label: "ANALYTICS",  key: "stats"     },
    { href: "/settings", label: "SETTINGS",   key: "settings"  },
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-[#0A0A0A] text-[#E6E6E6] font-mono">
      {/* ── Sidebar ──────────────────────────────────────────────────────── */}
      <aside className="w-48 border-r border-[#1E1E1E] bg-[#0D0D0D] flex flex-col flex-shrink-0">

        {/* Logo / Branding */}
        <div className="h-12 flex items-center px-4 border-b border-[#1E1E1E]">
          <span className="text-[#F37021] font-bold text-base tracking-widest">XSCALP</span>
          <span className="ml-1 text-[#333] text-base">▌</span>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-3 flex flex-col">
          {navItems.map((item) => {
            const isActive = location === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`
                  flex items-center gap-0 px-0 py-2 text-[11px] font-bold tracking-widest
                  transition-colors relative
                  ${isActive
                    ? "text-[#F37021] bg-[#1A0E00]"
                    : "text-[#606060] hover:text-[#B0B0B0] hover:bg-[#131313]"
                  }
                `}
                data-testid={`nav-link-${item.key}`}
              >
                {/* Active indicator bar */}
                <span className={`absolute left-0 top-0 bottom-0 w-[3px] ${isActive ? 'bg-[#F37021]' : 'bg-transparent'}`} />
                <span className="pl-5">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* System Status */}
        <div className="border-t border-[#1E1E1E]">
          <div className="px-4 py-2 flex items-center justify-between">
            <span className="text-[10px] text-[#505050] tracking-widest">ENGINE</span>
            <div className="flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 ${health ? "bg-[#00C073]" : "bg-[#FF3133]"}`} style={{display:'inline-block'}} />
              <span className={`text-[10px] font-bold tracking-wider ${health ? "text-[#00C073]" : "text-[#FF3133]"}`}>
                {health ? "ONLINE" : "OFFLINE"}
              </span>
            </div>
          </div>
          <div className="px-4 pb-3 flex items-center justify-between">
            <span className="text-[10px] text-[#505050] tracking-widest">TIME</span>
            <LiveClock />
          </div>
        </div>
      </aside>

      {/* ── Main Content ─────────────────────────────────────────────────── */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {children}
      </main>
    </div>
  );
}
