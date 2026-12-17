"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calculator,
  Gift,
  Package,
  PiggyBank,
  RefreshCw,
  Wallet,
  Plus,
  Search,
  HandCoins,
} from "lucide-react";

import {
  FinanceCommandCenterData,
  FinanceLedgerRow,
  getFinanceCommandCenter,
  getEventCollections,
  type EventCollectionItem,
} from "@/lib/api";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { isPendingMonthStatus, normalizeFeeStatus } from "@/lib/fee-status";
import { normalizeFeeMonth, normalizeFeeYear } from "@/lib/fee-year";
import { feeWorkspaceHref } from "@/lib/fee-workspace-link";
import { feeRosterBranch, feeRosterHref, isGlobalBranchScope } from "@/lib/fee-roster-link";
import { canWriteFinance } from "@/lib/navigation";

import FeeYearSelector from "@/components/common/FeeYearSelector";
import MonthSelector from "@/components/common/MonthSelector";
import NotificationBell from "@/components/common/NotificationBell";
import LedgerRow from "@/components/ui/LedgerRow";
import PageShell from "@/components/ui/PageShell";
import SegmentedTabs, { type SegmentOption } from "@/components/ui/SegmentedTabs";
import StatusPill, { type LedgerStatus } from "@/components/ui/StatusPill";
import { formatINR } from "@/lib/money";
import { AddExtraIncomeModal } from "./AddExtraIncomeModal";

type MoneySection = "overview" | "ledger" | "events" | "fund";

const BRANCHES = [
  { value: "Overall", label: "Overall" },
  { value: "Herohalli", label: "Herohalli" },
  { value: "MPSC", label: "MP Sports" },
];

const BRANCH_TABS: SegmentOption<string>[] = BRANCHES.map((branch) => ({
  value: branch.value,
  label: branch.label,
}));

const MONEY_SECTIONS: SegmentOption<MoneySection>[] = [
  { value: "overview", label: "Overview" },
  { value: "ledger", label: "Monthly ledger" },
  { value: "events", label: "Event fees" },
  { value: "fund", label: "Accounts & fund" },
];

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const currency = formatINR;

function ledgerStatus(status: FinanceLedgerRow["status"]): LedgerStatus {
  const value = normalizeFeeStatus(status);
  if (value === "paid" || value === "settled") return "paid";
  if (value === "credit") return "credit";
  if (value === "pending_verification" || value === "pending verification") return "verifying";
  if (value === "rejected" || value === "break" || value === "discontinued") return value;
  if (value === "due" || isPendingMonthStatus(value)) return "due";
  if (value === "partial") return "partial";
  if (value === "overdue") return "overdue";
  return "neutral";
}

function toneClass(tone: "green" | "amber" | "blue" | "red" | "purple" | "white") {
  // Keep the semantic colour so Paid/Pending/Expense/Income are visually
  // distinguishable instead of collapsing to one dim tone.
  const map = {
    green: "text-[color:var(--status-paid-text)]",
    amber: "text-[color:var(--status-pending-text)]",
    blue: "text-[color:var(--status-partial-text)]",
    red: "text-[color:var(--status-overdue-text)]",
    purple: "text-[color:var(--accent-text)]",
    white: "text-[color:var(--color-text)]",
  };
  return map[tone];
}

function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Wallet;
  tone: "green" | "amber" | "blue" | "red" | "purple" | "white";
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={Boolean(active)}
      className={`tap-target min-h-[44px] glass-card p-[16px] text-left relative overflow-hidden transition-all ${
        active
          ? "border-[color:var(--color-accent-border)] bg-[color:var(--color-accent-dim)]"
          : "hover:border-[color:var(--color-hairline)]"
      }`}
    >
      <Icon className={`absolute right-[12px] top-[12px] w-[40px] h-[40px] opacity-10 ${toneClass(tone)}`} />
      <p className="text-xs uppercase tracking-wider text-[color:var(--color-text-dim)] mb-[4px]">
        {label}
      </p>
      <p className={`numeric text-xl ${toneClass(tone)}`}>
        {value}
      </p>
      <p className="text-[10px] text-[color:var(--color-text-dim)] mt-[4px]">{note}</p>
    </button>
  );
}

function rowMatchesFormula(row: FinanceLedgerRow, formulaKey: string) {
  if (formulaKey === "all") return true;
  if (formulaKey === "expected") return true;
  if (formulaKey === "monthlyFeeCash") {
    return row.formulaKey === "monthlyFeeCash" || row.formulaKey === "creditsApplied";
  }
  if (formulaKey === "grossIncome") {
    return [
      "monthlyFeeCash",
      "creditsApplied",
      "admissionCollected",
      "dressProfit",
      "extraIncome",
      "eventIncome",
    ].includes(row.formulaKey);
  }
  if (formulaKey === "eventSurplus") {
    return row.formulaKey === "eventIncome" || row.formulaKey === "eventExpenses";
  }
  return row.formulaKey === formulaKey;
}

export default function FinancesPage() {
  return (
    <Suspense fallback={<PageShell hud={{ title: "Finance" }}><p role="status">Loading finance…</p></PageShell>}>
      <FinanceWorkspace />
    </Suspense>
  );
}

function FinanceWorkspace() {
  const params = useSearchParams();
  const { user, role, branchScope, checking } = useFeeTrackAuth();
  const canRecord = canWriteFinance(role);
  const [feeYear, setFeeYear] = useState(() => normalizeFeeYear(params.get("year")));
  const [branchFilter, setBranch] = useState<string>(() => feeRosterBranch(params.get("branch") ?? "") ?? "Overall");
  const scoped = !isGlobalBranchScope(branchScope);
  const branch = scoped ? feeRosterBranch(branchScope) || branchScope : branchFilter;
  const [month, setMonth] = useState(() => normalizeFeeMonth(params.get("month")));
  const [data, setData] = useState<FinanceCommandCenterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeFormula, setActiveFormula] = useState("all");
  const [showAddIncome, setShowAddIncome] = useState(false);
  const [section, setSection] = useState<MoneySection>(() => ["ledger", "payments"].includes(params.get("section") || "") ? "ledger" : params.get("section") === "events" ? "events" : "overview");
  const [ledgerQuery, setLedgerQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState(() => params.get("section") === "payments" ? "due" : "");
  const [ledgerLimit, setLedgerLimit] = useState(30);
  const requestRef = useRef({ key: "", token: 0 });

  const loadData = useCallback(
    async (forceRefresh = false) => {
      if (!user || checking) return;
      const key = `${branch}-${feeYear}-${month}`;
      const token = requestRef.current.token + 1;
      requestRef.current = { key, token };
      const isCurrentRequest = () =>
        requestRef.current.key === key && requestRef.current.token === token;

      setLoading(true);
      setError("");
      try {
        const result = await getFinanceCommandCenter(
          branch,
          month,
          forceRefresh,
          feeYear,
        );
        if (!isCurrentRequest()) return;
        setData(result);
      } catch (err) {
        if (!isCurrentRequest()) return;
        setError(err instanceof Error ? err.message : "Failed to load finance data");
      } finally {
        if (isCurrentRequest()) setLoading(false);
      }
    },
    [branch, checking, feeYear, month, user],
  );

  useEffect(() => {
    if (!checking && user) {
      let cancelled = false;
      const id = window.setTimeout(() => {
        if (cancelled) return;
        void loadData();
      }, 0);
      return () => {
        cancelled = true;
        window.clearTimeout(id);
      };
    }
  }, [branch, checking, loadData, month, user]);

  const filteredLedger = useMemo(() => {
    if (!data) return [];
    const term = ledgerQuery.trim().toLowerCase();
    return data.ledgerRows.filter((row) =>
      rowMatchesFormula(row, activeFormula) &&
      (!statusFilter || ledgerStatus(row.status) === statusFilter) &&
      (!term || [row.label, row.studentId, row.studentName, row.receiptId].some((value) => value?.toLowerCase().includes(term))),
    );
  }, [activeFormula, data, ledgerQuery, statusFilter]);

  const maxFlow = useMemo(() => {
    if (!data) return 1;
    return Math.max(
      1,
      ...data.cashFlowByMonth.map((row) => Math.max(Math.abs(row.income), row.expenses)),
    );
  }, [data]);

  if (checking || !user) return null;

  return (
    <>
      <PageShell hud={{ title: "Finance", bell: <NotificationBell /> }}>
        <header className="workspace-head">
          <div>
            <h1 className="ws-title">Finance</h1>
            <p className="ws-sub">{MONTHS[month]} {feeYear} · {branch === "Overall" ? "All branches" : branch === "MPSC" ? "MP Sports" : branch}</p>
          </div>
          {canRecord && (
            <button type="button" className="btn-primary inline-flex items-center gap-[8px]" onClick={() => {
              setActiveFormula("all"); setLedgerQuery(""); setStatusFilter("due"); setLedgerLimit(30); setSection("ledger");
            }}>
              <HandCoins size={16} aria-hidden="true" /> Record payment
            </button>
          )}
        </header>
        <div className="mb-[16px] flex flex-wrap items-center gap-[8px]">
          <FeeYearSelector year={feeYear} onChange={setFeeYear} compact className="w-[128px]" />
          <MonthSelector compact selectedMonth={month} year={feeYear} showYear={false}
            onPeriodChange={(nextMonth, nextYear) => { setMonth(nextMonth); setFeeYear(nextYear); }}
            className="min-w-[144px] max-w-[240px] flex-1"
          />
          {!scoped && (
            <select aria-label="Finance branch" className="input-minimal !w-auto min-h-[44px]" value={branch} onChange={(event) => {
              setActiveFormula("all"); setLedgerLimit(30); setBranch(event.target.value);
            }}>
              {BRANCH_TABS.map(({value, label}) => <option key={value} value={value}>{value === "Overall" ? "All branches" : label}</option>)}
            </select>
          )}
          <button type="button" onClick={() => void loadData(true)} disabled={loading} className="shell-icon-button" aria-label="Refresh finance data">
            <RefreshCw size={16} className={loading ? "animate-spin" : undefined} aria-hidden="true" />
          </button>
        </div>
        <SegmentedTabs options={MONEY_SECTIONS} value={section} onChange={(view) => {
          setSection(view); setActiveFormula("all"); setStatusFilter(""); setLedgerQuery(""); setLedgerLimit(30);
        }} ariaLabel="Finance section" className="finance-tabs mb-[16px]" />

        {section === "events" && <EventFees key={`${branch}-${feeYear}`} branch={branch} year={feeYear} />}

        {section !== "events" && loading && (
          <div className="text-center py-[64px]">
            <div className="spinner mx-auto mb-[16px]" />
            <p className="text-[var(--text-muted)] text-sm">Loading finance command center...</p>
          </div>
        )}

        {section !== "events" && error && (
          <div className="text-center py-[64px]">
            <p className="text-[color:var(--color-text-dim)] mb-[16px] text-sm">{error}</p>
            <button onClick={() => loadData(true)} className="btn-primary text-sm">
              Retry
            </button>
          </div>
        )}

        {section !== "events" && !loading && !error && data && (
          <div className="space-y-[24px]">
            {section === "overview" && (
              <>
                <section className="ledger-hero">
                  <h2>Monthly collections</h2>
                  <p className="today-collection-value">{currency(data.summary.collected)}</p>
                  <dl><div><dt>Outstanding</dt><dd>{currency(data.summary.pending)}</dd></div>
                  <div><dt>Students paid</dt><dd>{data.summary.paidStudents} of {data.summary.activeStudents}</dd></div></dl>
                  <button className="text-link mt-[16px] text-current" onClick={() => setSection("ledger")}>View monthly ledger →</button>
                </section>
                {data.warnings.map((warning) => (
                  <p key={warning.message} className={`inline-notice ${warning.level === "danger" ? "inline-notice--error" : "inline-notice--warning"}`}>
                    <AlertTriangle size={16} className="shrink-0" aria-hidden="true" /> {warning.message}
                  </p>
                ))}
                <section className="surface-card" aria-labelledby="finance-summary">
                  <div className="surface-head">
                    <div><h2 id="finance-summary" className="surface-title">Ledger position</h2><p className="surface-meta">{data.formulas.availableBalance}</p></div>
                    <span className="numeric shrink-0 text-[clamp(1rem,3.2vw,1.5rem)]">{currency(data.summary.availableBalance)}</span>
                  </div>
                  {[...data.incomeBreakdown, ...data.expenseBreakdown].map((item) => (
                    <button key={item.key} type="button" className="list-row w-full text-left" onClick={() => {
                      setActiveFormula(item.key); setStatusFilter(""); setLedgerQuery(""); setSection("ledger");
                    }}>
                      <span className="list-row-title flex-1">{item.label}</span>
                      <span className="numeric text-right">{currency(item.amount)}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  ))}
                </section>
                <div className="flex flex-wrap gap-[8px]">
                  <Link href={`/pending-fees?branch=${encodeURIComponent(branch)}&month=${month}&year=${feeYear}`} className="btn-ghost">Fee reminders</Link>
                  <Link className="btn-ghost" href={feeWorkspaceHref({branch,month,year:feeYear,action:"review"})}>Payment proofs</Link>
                </div>
              </>
            )}

            {section === "fund" ? (
            <section className="hud-panel p-[24px]">
              <div className="flex items-center justify-between mb-[24px]">
                <div className="flex items-center gap-[8px]">
                  <Calculator className="w-[20px] h-[20px] text-[color:var(--color-text-dim)]" />
                  <h2 className="text-[15px] font-semibold text-[color:var(--color-text)]">Account breakdown</h2>
                </div>
                <button
                  type="button"
                  onClick={() => { setActiveFormula("all"); setStatusFilter(""); setLedgerQuery(""); setSection("ledger"); }}
                  className="btn-ghost"
                >
                  Open ledger
                </button>
              </div>

              <div className="divide-y divide-[color:var(--color-hairline)]">
                {[...data.incomeBreakdown, ...data.expenseBreakdown].map((item, index) => {
                  const signedAmount = item.key === "developmentExpenses" || item.key === "eventExpenses" || item.key === "customRemovals" ? -Math.abs(item.amount) : item.amount;
                  return (
                    <LedgerRow
                      key={item.key}
                      index={index}
                      status={signedAmount < 0 ? "neutral" : "credit"}
                      title={item.label}
                      idLabel={item.formula}
                      amount={formatINR(signedAmount)}
                      trailing={<StatusPill status={signedAmount < 0 ? "overdue" : "credit"} label={signedAmount < 0 ? "Out" : "In"} />}
                      className={activeFormula === item.key ? "bg-[color:var(--color-well)]" : undefined}
                      onClick={() => { setActiveFormula(item.key); setStatusFilter(""); setLedgerQuery(""); setSection("ledger"); }}
                    />
                  );
                })}
                <LedgerRow
                  status="credit"
                  title="Development fund contribution"
                  idLabel={data.formulas.developmentFundContribution}
                  amount={formatINR(data.summary.developmentFundContribution)}
                  trailing={<StatusPill status="credit" label="Fund" />}
                />
              </div>
            </section>
            ) : null}

            {section === "fund" ? (
            <section className="hud-panel p-[24px]">
              <div className="flex items-center justify-between mb-[24px]">
                <div className="flex items-center gap-[8px]">
                  <Wallet className="w-[20px] h-[20px] text-[color:var(--color-text-dim)]" />
                  <h2 className="text-[15px] font-semibold text-[color:var(--color-text)]">Funds & reporting</h2>
                </div>
                <Link
                  href="/development"
                  className="text-xs text-[color:var(--color-text-dim)] hover:text-[color:var(--color-text)] transition-colors flex items-center gap-[4px] border border-[color:var(--color-hairline-strong)] px-[12px] py-[6px] rounded-md bg-[color:var(--color-well)]"
                >
                  Expense report <ArrowRight className="w-[12px] h-[12px]" />
                </Link>
              </div>
              <div className="mb-[16px] flex flex-wrap gap-[8px]">
                {canRecord && <button type="button" className="btn-ghost inline-flex gap-[8px]" onClick={() => setShowAddIncome(true)}><Plus size={15} aria-hidden="true" /> Add income</button>}
                <Link href={feeWorkspaceHref({branch,month,year:feeYear})} className="btn-ghost">Manage fees &amp; payments</Link>
                <Link href="/custom" className="btn-ghost">Treasury</Link>
                <Link href="/pending-fees" className="btn-ghost">Outstanding dues &amp; reminders</Link>
                <Link href="/referrals" className="btn-ghost">Referral credits</Link>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-[12px]">
                <MetricCard
                  label="Gross Income"
                  value={currency(data.summary.grossIncome)}
                  note="Core income + event income"
                  icon={Wallet}
                  tone={data.summary.grossIncome < 0 ? "red" : "green"}
                  active={activeFormula === "grossIncome"}
                  onClick={() => { setActiveFormula("grossIncome"); setStatusFilter(""); setLedgerQuery(""); setSection("ledger"); }}
                />
                <MetricCard
                  label="Credits"
                  value={`-${currency(data.summary.creditsApplied)}`}
                  note="Reduces cash received"
                  icon={Gift}
                  tone="purple"
                  active={activeFormula === "creditsApplied"}
                  onClick={() => { setActiveFormula("creditsApplied"); setStatusFilter(""); setLedgerQuery(""); setSection("ledger"); }}
                />
                <MetricCard
                  label="Expenses"
                  value={`-${currency(data.summary.developmentExpenses)}`}
                  note="Development spending"
                  icon={Package}
                  tone="red"
                  active={activeFormula === "developmentExpenses"}
                  onClick={() => { setActiveFormula("developmentExpenses"); setStatusFilter(""); setLedgerQuery(""); setSection("ledger"); }}
                />
                <MetricCard
                  label="Event Spend"
                  value={`-${currency(data.summary.eventExpenses)}`}
                  note="Belt exam/tournament costs"
                  icon={Package}
                  tone="red"
                  active={activeFormula === "eventExpenses"}
                  onClick={() => { setActiveFormula("eventExpenses"); setStatusFilter(""); setLedgerQuery(""); setSection("ledger"); }}
                />
                {(data.summary.customRemovals || 0) > 0 && (
                  <MetricCard
                    label="Removals"
                    value={`-${currency(data.summary.customRemovals || 0)}`}
                    note="Withdrawals from ledger"
                    icon={Package}
                    tone="red"
                    active={activeFormula === "customRemovals"}
                    onClick={() => { setActiveFormula("customRemovals"); setStatusFilter(""); setLedgerQuery(""); setSection("ledger"); }}
                  />
                )}
                <MetricCard
                  label="Fund Balance"
                  value={currency(data.summary.developmentFundBalance)}
                  note="30% monthly fee cash less expenses"
                  icon={PiggyBank}
                  tone="blue"
                  onClick={() => { setActiveFormula("all"); setStatusFilter(""); setLedgerQuery(""); setSection("ledger"); }}
                />
              </div>
            </section>
            ) : null}

            {section === "fund" ? (
            <section className="hud-panel p-[24px]">
              <div className="flex items-center gap-[8px] mb-[24px]">
                <BarChart3 className="w-[20px] h-[20px] text-[color:var(--color-text-dim)]" />
                <h2 className="text-[15px] font-semibold text-[color:var(--color-text)]">Year Cash Flow</h2>
              </div>
              <div className="space-y-[16px]">
                {data.cashFlowByMonth
                  .filter((row) => row.income !== 0 || row.expenses > 0)
                  .map((row) => {
                    const incomeMagnitude = Math.abs(row.income);
                    const incomeTone = row.income < 0 ? "red" : "green";
                    return (
                      <div key={`${row.year}-${row.month}`} className="grid grid-cols-[44px_1fr_92px] gap-[12px] items-center">
                        <p className="text-xs text-[color:var(--color-text-dim)] font-sans">
                          {MONTHS[row.month]}
                        </p>
                        <div className="space-y-[6px]">
                          <div className="h-[8px] rounded-full bg-[color:var(--color-well)] overflow-hidden">
                            <div
                              className={`h-full ${incomeTone === "red" ? "bg-[color:var(--color-text-faint)]" : "bg-[color:var(--color-accent)]"}`}
                              style={{ width: incomeMagnitude > 0 ? `${Math.max(4, (incomeMagnitude / maxFlow) * 100)}%` : 0 }}
                            />
                          </div>
                          <div className="h-[8px] rounded-full bg-[color:var(--color-well)] overflow-hidden">
                            <div
                              className="h-full bg-[color:var(--color-text-faint)]"
                              style={{ width: row.expenses > 0 ? `${Math.max(4, (row.expenses / maxFlow) * 100)}%` : 0 }}
                            />
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`text-xs font-medium ${incomeTone === "red" ? "text-[color:var(--color-text-dim)]" : "text-[color:var(--color-text-dim)]"}`}>
                            {currency(row.income)}
                          </p>
                          <p className="text-xs text-[color:var(--color-text-dim)] font-medium">-{currency(row.expenses)}</p>
                        </div>
                      </div>
                    );
                  })}
                {data.cashFlowByMonth.every((row) => row.income === 0 && row.expenses === 0) && (
                  <p className="text-sm text-[color:var(--color-text-dim)] text-center py-[24px]">
                    No finance activity recorded for this year.
                  </p>
                )}
              </div>
            </section>
            ) : null}

            {section === "ledger" && (
              <section className="surface-card" aria-labelledby="finance-ledger">
                <div className="surface-head flex-wrap">
                  <div>
                    <h2 id="finance-ledger" className="surface-title">Monthly ledger</h2>
                    <p className="surface-meta" aria-live="polite">{filteredLedger.length.toLocaleString("en-IN")} records</p>
                  </div>
                  {activeFormula !== "all" && <button type="button" className="btn-ghost" onClick={() => { setActiveFormula("all"); setStatusFilter(""); setLedgerQuery(""); setSection("ledger"); }}>Show all entries</button>}
                </div>
                <div className="flex flex-wrap gap-[8px] border-b border-[color:var(--border)] p-[16px]">
                  <div className="relative min-w-[160px] flex-1">
                    <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-[12px] top-[14px] text-[color:var(--text-secondary)]" />
                    <input type="search" aria-label="Search ledger" placeholder="Student, SKF ID or receipt" className="input-minimal min-h-[44px] !pl-[36px]"
                      value={ledgerQuery} onChange={(event) => { setLedgerQuery(event.target.value); setLedgerLimit(30); }} />
                  </div>
                  <select aria-label="Payment status" className="input-minimal !w-auto min-h-[44px]" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setLedgerLimit(30); }}>
                    <option value="">All statuses</option><option value="paid">Paid</option><option value="due">Pending</option>
                    <option value="verifying">Verifying</option><option value="rejected">Rejected</option><option value="partial">Partial</option><option value="overdue">Overdue</option><option value="credit">Credit</option>
                  </select>
                </div>
                {filteredLedger.length === 0 ? (
                  <p className="p-[24px] text-sm text-[color:var(--text-secondary)]">No entries match these filters.</p>
                ) : (
                  <ul className="divide-y divide-[color:var(--border)]">
                    {filteredLedger.slice(0, ledgerLimit).map((row) => {
                      const status = ledgerStatus(row.status);
                      const href = row.studentId && feeRosterBranch(row.branch) ? feeWorkspaceHref({
                        branch: row.branch, month: row.month, year: row.year, studentId: row.studentId,
                        feeRecordId: row.id, action: status === "verifying" ? "review" : "collect",
                        returnTo: `/finances?section=ledger&branch=${encodeURIComponent(branch)}&month=${month}&year=${feeYear}`,
                      }) : null;
                      const monthly = ["monthly", "monthly_fee"].includes(row.category.toLowerCase());
                      const recordable = canRecord && href && monthly && (status === "due" || status === "overdue" || status === "rejected" || status === "partial");
                      return (
                        <li key={`${row.type}-${row.id}-${row.label}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-[12px] gap-y-[8px] px-[16px] py-[12px] sm:grid-cols-[minmax(0,1fr)_minmax(90px,0.4fr)_minmax(100px,0.4fr)_minmax(85px,0.3fr)]">
                          <div className="min-w-0">
                            {row.studentId ? (
                              <Link className="break-words text-sm font-semibold hover:underline" href={`/student-workspace/${encodeURIComponent(row.studentId)}?section=finance`}>
                                {row.studentName || row.label}
                              </Link>
                            ) : <p className="break-words text-sm font-semibold">{row.label}</p>}
                            <p className="surface-meta break-words">{[row.studentId, row.branch, row.category].filter(Boolean).join(" · ")}</p>
                          </div>
                          <div className="row-start-2 sm:row-auto"><StatusPill status={status} label={status === "neutral" ? row.status || "Unknown" : undefined} /></div>
                          <p className="numeric col-start-2 row-start-1 text-right text-sm sm:col-start-3">{currency(row.amount)}</p>
                          <div className="justify-self-end">
                            {row.receiptId && <Link className="text-link min-h-[32px] underline" href={`/api/feetrack/receipts/${encodeURIComponent(row.receiptId)}`}>Receipt</Link>}
                            {canRecord && href && status === "verifying" && <Link className="text-link underline" href={href}>Review proof</Link>}
                            {recordable && <Link className="text-link min-h-[32px] underline" href={href}>Record</Link>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {filteredLedger.length > ledgerLimit && <button type="button" className="btn-ghost m-[16px]" onClick={() => setLedgerLimit((limit) => limit + 30)}>Show more entries</button>}
                {canRecord && (
                  <details className="border-t border-[color:var(--border)] p-[16px]">
                    <summary className="cursor-pointer font-semibold">Record from a branch fee roster</summary>
                    <div className="mt-[8px] flex flex-wrap gap-[8px]">
                      {BRANCH_TABS.filter((item) => item.value !== "Overall" && (!scoped || item.value === branch)).map((item) => {
                        const href = feeRosterHref(item.value, month, feeYear);
                        return href ? <Link key={item.value} className="btn-ghost" href={href}>{item.label}</Link> : null;
                      })}
                    </div>
                  </details>
                )}
              </section>
            )}
          </div>
        )}
      </PageShell>

      {month !== null && data && (
        <AddExtraIncomeModal
          isOpen={showAddIncome}
          onClose={() => setShowAddIncome(false)}
          branch={data.branch === "Overall" ? "bangalore" : data.branch}
          month={month}
          year={feeYear}
          onSuccess={() => loadData(true)}
        />
      )}
    </>
  );
}


function EventFees({ branch, year }: { branch: string; year: number }) {
  const [state, setState] = useState<{ items: EventCollectionItem[]; error: string } | null>(null);
  useEffect(() => {
    let active = true;
    void getEventCollections(branch, year).then((data) => {
      if (active) setState({
        items: data.events.filter((item) => item.collection.pending > 0)
          .sort((a, b) => b.collection.pending - a.collection.pending),
        error: "",
      });
    }).catch(() => {
      if (active) setState({ items: [], error: "Event fees could not be loaded. Return to Overview and try again." });
    });
    return () => { active = false; };
  }, [branch, year]);

  return (
    <section className="surface-card" aria-labelledby="finance-event-fees">
      <div className="surface-head">
        <div><h2 id="finance-event-fees" className="surface-title">Outstanding event fees</h2><p className="surface-meta">{year}</p></div>
        {state && !state.error && <span className="numeric">{currency(state.items.reduce((sum, item) => sum + item.collection.pending, 0))}</span>}
      </div>
      {state ? state.error ? <p className="p-[16px]" role="alert">{state.error}</p>
        : state.items.length ? state.items.map(({ event, collection }) => (
          <Link className="list-row" key={event.id} href={`/events?event=${encodeURIComponent(event.id)}&view=fees&year=${year}`}>
            <span className="min-w-0 flex-1"><span className="list-row-title block">{event.name}</span><span className="list-row-sub block">{collection.pendingCount} pending</span></span>
            <span className="numeric text-right">{currency(collection.pending)}</span><ArrowRight size={16} aria-hidden="true" />
          </Link>
        )) : <p className="p-[16px] text-sm">No outstanding event fees.</p>
        : <p className="p-[16px] text-sm" role="status">Loading event fees…</p>}
    </section>
  );
}
