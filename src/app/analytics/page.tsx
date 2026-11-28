"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, AlertCircle, BarChart3, Calendar, IndianRupee, RefreshCw, TrendingUp } from "lucide-react";
import GlobalSearch from "@/components/common/GlobalSearch";
import FeeYearSelector from "@/components/common/FeeYearSelector";
import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import AccountMenu from "@/components/common/AccountMenu";
import { getDevelopmentFundData, MonthlyDevFund } from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { getCurrentFeeYear } from "@/lib/fee-year";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function readMonthlyAmount(row: MonthlyDevFund | undefined, keys: string[]) {
  if (!row) return 0;
  const raw = row as unknown as Record<string, unknown>;
  for (const key of keys) {
    const value = Number(raw[key] || 0);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return 0;
}

export default function AnalyticsPage() {
  const { user, checking } = useFeeTrackAuth();
  const [year, setYear] = useState(getCurrentFeeYear());
  const [data, setData] = useState<MonthlyDevFund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestRef = useRef({ year: 0, token: 0 });

  const loadAnalytics = useCallback(async () => {
    if (checking || !user) return;
    const token = requestRef.current.token + 1;
    requestRef.current = { year, token };
    const isCurrentRequest = () =>
      requestRef.current.year === year && requestRef.current.token === token;

    setLoading(true);
    setError("");
    try {
      const res = await getDevelopmentFundData(year, true);
      if (!isCurrentRequest()) return;
      setData(res.monthlyBreakdown || []);
    } catch (err) {
      if (!isCurrentRequest()) return;
      setError(err instanceof Error ? err.message : "Unable to load analytics.");
    } finally {
      if (isCurrentRequest()) setLoading(false);
    }
  }, [checking, user, year]);

  useEffect(() => {
    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      if (cancelled) return;
      void loadAnalytics();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [loadAnalytics]);

  const monthlyData = useMemo(() => {
    const byMonth = new Map<number, MonthlyDevFund>();
    for (const row of data) {
      const monthIndex = Number(row.month);
      if (Number.isInteger(monthIndex) && monthIndex >= 0 && monthIndex < 12) {
        byMonth.set(monthIndex, row);
      }
    }

    return Array.from({ length: 12 }, (_, month) => {
      const row = byMonth.get(month);
      return {
        month,
        year: String(row?.year || year),
        collected: readMonthlyAmount(row, [
          "collected",
          "grossIncome",
          "monthlyCollected",
          "monthlyCash",
          "totalCollected",
        ]),
        devFund: readMonthlyAmount(row, [
          "devFund",
          "developmentAllocation",
          "developmentFund",
          "devFundAllocation",
        ]),
        spent: readMonthlyAmount(row, ["spent", "developmentExpenses", "expenses"]),
        carryForward: Number(row?.carryForward || 0),
      };
    });
  }, [data, year]);

  const stats = useMemo(() => {
    const totalCollected = monthlyData.reduce((sum, m) => sum + m.collected, 0);
    const totalDevFund = monthlyData.reduce((sum, m) => sum + m.devFund, 0);
    const totalSpent = monthlyData.reduce((sum, m) => sum + m.spent, 0);
    const monthsWithData = monthlyData.filter((m) => m.collected > 0).length || 1;
    const avgMonthly = Math.round(totalCollected / monthsWithData);
    const maxCollected = Math.max(...monthlyData.map(m => m.collected), 1);
    
    return { totalCollected, totalDevFund, totalSpent, avgMonthly, maxCollected };
  }, [monthlyData]);

  const isFutureYear = year > getCurrentFeeYear();

  if (checking || !user) return null;

  return (
    <PageShell
      hud={{
        title: "Analytics",
        monthLabel: `Season ${year}`,
        backHref: "/dashboard",
        actions: <GlobalSearch />,
        bell: <NotificationBell />,
        account: <AccountMenu />,
      }}
    >
        
        <header className="mb-[48px] animate-fade-in">
          <div className="flex items-center gap-[12px] mb-[8px]">
            <Activity className="w-[20px] h-[20px] text-[color:var(--color-text-dim)]" />
            <p className="text-[color:var(--color-text-dim)] text-xs font-mono uppercase tracking-widest">Financial Intelligence</p>
          </div>
          <h1 className="font-sans text-4xl font-semibold tracking-tight text-[color:var(--color-text)] mt-[8px]">
            Revenue Analytics
          </h1>
          <p className="text-[color:var(--color-text-dim)] text-sm mt-[12px] max-w-xl leading-relaxed">
            Macro-level view of your treasury&apos;s performance over the {year} fiscal year.
          </p>
          <FeeYearSelector
            year={year}
            onChange={setYear}
            className="mt-[16px] w-[140px]"
          />
        </header>

        {error ? (
          <div className="card-panel flex flex-col items-center justify-center gap-[16px] p-[32px] text-center">
            <AlertCircle className="h-[32px] w-[32px] text-[color:var(--color-text-dim)]" />
            <p className="max-w-xl text-sm text-[color:var(--color-text)]">{error}</p>
            <button
              type="button"
              onClick={loadAnalytics}
              className="btn-primary inline-flex items-center justify-center gap-[8px]"
            >
              <RefreshCw className="h-[16px] w-[16px]" />
              Retry
            </button>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center h-[256px]">
            <div className="w-[32px] h-[32px] border-2 border-[color:var(--color-hairline)] border-t-zinc-400 rounded-full animate-spin" />
          </div>
        ) : (
          <div className="space-y-[32px] animate-slide-up">
            
            {/* Top KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-[16px]">
              <div className="card-panel p-[24px] flex flex-col justify-between h-[128px] relative overflow-hidden group">
                <div className="absolute top-[0px] right-[0px] p-[16px] opacity-5 group-hover:opacity-10 transition-opacity">
                  <IndianRupee className="w-[64px] h-[64px] text-[color:var(--color-text-dim)]" />
                </div>
                <p className="text-[color:var(--color-text-dim)] text-[10px] uppercase tracking-widest font-semibold flex items-center gap-[6px]">
                  <TrendingUp className="w-[14px] h-[14px]" /> Total YTD Revenue
                </p>
                <p className="font-sans text-3xl font-medium text-[color:var(--color-text)]">
                  ₹{stats.totalCollected.toLocaleString()}
                </p>
              </div>

              <div className="card-panel p-[24px] flex flex-col justify-between h-[128px] relative overflow-hidden group">
                <div className="absolute top-[0px] right-[0px] p-[16px] opacity-5 group-hover:opacity-10 transition-opacity">
                  <Calendar className="w-[64px] h-[64px] text-[color:var(--color-text-dim)]" />
                </div>
                <p className="text-[color:var(--color-text-dim)] text-[10px] uppercase tracking-widest font-semibold flex items-center gap-[6px]">
                  <BarChart3 className="w-[14px] h-[14px]" /> Avg Monthly Run Rate
                </p>
                <p className="font-sans text-3xl font-medium text-[color:var(--color-text)]">
                  ₹{stats.avgMonthly.toLocaleString()}
                </p>
              </div>

              <div className="card-panel p-[24px] flex flex-col justify-between h-[128px] relative overflow-hidden group">
                <div className="absolute top-[0px] right-[0px] p-[16px] opacity-5 group-hover:opacity-10 transition-opacity">
                  <Activity className="w-[64px] h-[64px] text-[color:var(--color-text-dim)]" />
                </div>
                <p className="text-[color:var(--color-text-dim)] text-[10px] uppercase tracking-widest font-semibold flex items-center gap-[6px]">
                  <Activity className="w-[14px] h-[14px]" /> Development Fund
                </p>
                <p className="font-sans text-3xl font-medium text-[color:var(--color-text)]">
                  ₹{stats.totalDevFund.toLocaleString()}
                </p>
              </div>
            </div>

            {/* Main Bar Chart */}
            <div className="card-panel p-[32px]">
              <h3 className="text-sm font-semibold text-[color:var(--color-text)] mb-[32px] flex items-center gap-[8px]">
                Monthly Gross Collection <span className="text-[color:var(--color-text-faint)] font-normal text-xs">({year})</span>
              </h3>
              
              <div className="overflow-x-auto pb-[24px] mx-[-16px] px-[16px] sm:mx-[0px] sm:px-[0px] scrollbar-hide">
                <div className="h-[288px] min-w-[560px] border-t border-[color:var(--color-hairline)] pt-[16px]">
                  {stats.totalCollected <= 0 ? (
                    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-center">
                      <p className="px-[16px] text-sm text-[color:var(--color-text-dim)]">
                        {isFutureYear
                          ? `Season ${year} is still upcoming — monthly collection will appear here once income is recorded.`
                          : `No monthly gross collection has been recorded for ${year} yet.`}
                      </p>
                    </div>
                  ) : (
                    <div className="flex h-full items-stretch gap-[8px] sm:gap-[16px]">
                      {monthlyData.map((monthData, i) => {
                        const height = monthData.collected > 0 ? (monthData.collected / stats.maxCollected) * 100 : 0;
                        const isCurrent =
                          year === new Date().getFullYear() &&
                          i === new Date().getMonth();
                        
                        return (
                          <div key={i} className="group relative flex h-full min-w-[0px] flex-1 flex-col items-center gap-[8px]">
                            {/* Tooltip */}
                            <div className="absolute top-[-40px] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity bg-[color:var(--color-well)] text-[color:var(--color-text)] text-[10px] py-[4px] px-[8px] rounded pointer-events-none whitespace-nowrap z-10">
                              ₹{monthData.collected.toLocaleString()}
                            </div>

                            <span className="h-[20px] text-[10px] font-semibold tabular-nums text-[color:var(--color-text-dim)]">
                              {monthData.collected > 0 ? `₹${monthData.collected.toLocaleString()}` : ""}
                            </span>

                            {/* Bar */}
                            <div className="relative flex min-h-[0px] w-full flex-1 items-end justify-center rounded-t bg-[color:var(--color-well)]">
                              <div
                                data-analytics-bar="collection"
                                role="img"
                                tabIndex={0}
                                aria-label={`${MONTHS[i]} ${year} collection ₹${monthData.collected.toLocaleString()}`}
                                className={`w-full max-w-[40px] rounded-t-sm transition-all duration-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--color-accent)] ${
                                  isCurrent ? "bg-[color:var(--color-well)]" : "bg-[color:var(--color-well)] group-hover:bg-[color:var(--color-panel-strong)] group-focus-within:bg-[color:var(--color-panel-strong)]"
                                }`}
                                style={{ height: height > 0 ? `${Math.max(height, 4)}%` : "0%" }}
                              />
                            </div>

                            {/* Label */}
                            <span className={`text-[10px] uppercase tracking-wider ${isCurrent ? "text-[color:var(--color-text-dim)] font-bold" : "text-[color:var(--color-text-dim)]"}`}>
                              {MONTHS[i]}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

          </div>
        )}
    </PageShell>
  );
}
