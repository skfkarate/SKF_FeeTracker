"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Loader2,
  Search,
  SlidersHorizontal,
  UserPlus,
  Users,
  X,
} from "lucide-react";

import GlobalSearch from "@/components/common/GlobalSearch";
import AccountMenu from "@/components/common/AccountMenu";
import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import StatusPill, { type LedgerStatus } from "@/components/ui/StatusPill";
import StudentAvatar from "@/components/ui/StudentAvatar";
import { cx } from "@/lib/cx";
import { useFeeTrackAuth } from "@/lib/client-auth";
import {
  listStudentBranches,
  searchStudents,
  type StudentDirectoryBranch,
  type StudentDirectoryItem,
} from "@/lib/api";
import { beltLabel } from "@/lib/belt-registry";

const PAGE_SIZE = 25;

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "break", label: "On break" },
  { value: "discontinued", label: "Discontinued" },
];

function statusTone(status: string): LedgerStatus {
  const value = status.toLowerCase();
  if (value === "active") return "paid";
  if (value === "break") return "break";
  if (value === "discontinued") return "discontinued";
  return "neutral";
}

function statusLabel(status: string) {
  const value = status.toLowerCase();
  if (value === "active") return "Active";
  if (value === "break") return "On break";
  if (value === "discontinued") return "Discontinued";
  return status || "Unknown";
}

export default function StudentsPage() {
  const { user, checking } = useFeeTrackAuth();
  const [query, setQuery] = useState("");
  const [branch, setBranch] = useState("");
  const [belt, setBelt] = useState("");
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<StudentDirectoryItem[]>([]);
  const [branches, setBranches] = useState<StudentDirectoryBranch[]>([]);
  const [beltOptions, setBeltOptions] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    listStudentBranches()
      .then((result) => setBranches(result))
      .catch(() => setBranches([]));
  }, []);

  useEffect(() => {
    if (checking || !user) return;
    const id = ++requestId.current;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    const timer = window.setTimeout(() => {
      searchStudents({
        query: query.trim(),
        branch,
        belt,
        status,
        page: 1,
        pageSize: PAGE_SIZE,
      })
        .then((result) => {
          if (id !== requestId.current) return;
          setItems(result.items);
          setTotal(result.total);
          setPage(1);
          setHasMore(result.hasMore);
          setBeltOptions((current) => {
            const next = new Set(current);
            result.items.forEach((item) => {
              if (item.belt) next.add(item.belt);
            });
            return [...next].sort((a, b) => beltLabel(a).localeCompare(beltLabel(b)));
          });
        })
        .catch((err) => {
          if (id !== requestId.current) return;
          setItems([]);
          setTotal(0);
          setHasMore(false);
          setError(err instanceof Error ? err.message : "Student directory is unavailable.");
        })
        .finally(() => {
          if (id === requestId.current) setLoading(false);
        });
    }, query ? 220 : 0);

    return () => window.clearTimeout(timer);
  }, [checking, user, query, branch, belt, status]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const result = await searchStudents({
        query: query.trim(),
        branch,
        belt,
        status,
        page: nextPage,
        pageSize: PAGE_SIZE,
      });
      setItems((current) => [...current, ...result.items]);
      setPage(nextPage);
      setHasMore(result.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load more students.");
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, query, branch, belt, status]);

  const filtersActive = Boolean(query || branch || belt || status);
  const branchCards = useMemo(() => {
    if (branches.length) return branches;
    return [
      { value: "MPSC", label: "MPSC" },
      { value: "Herohalli", label: "Herohalli" },
    ];
  }, [branches]);

  function clearFilters() {
    setQuery("");
    setBranch("");
    setBelt("");
    setStatus("");
  }

  return (
    <PageShell
      hud={{
        title: "Students",
        actions: <GlobalSearch />,
        bell: <NotificationBell />,
        account: <AccountMenu />,
      }}
    >
      <div className="workspace-head">
        <div>
          <p className="ws-eyebrow">Student directory</p>
          <h2 className="ws-title">Every athlete, one searchable record</h2>
          <p className="ws-sub">
            Find a student by name or SKF ID, filter by branch, belt or status, then open their
            full workspace.
          </p>
        </div>
        <div className="flex flex-wrap gap-[8px]">
          <Link href="/admissions" className="btn-primary tap-target inline-flex items-center gap-[7px]">
            <UserPlus className="h-[15px] w-[15px]" aria-hidden="true" />
            Add student
          </Link>
        </div>
      </div>

      <section aria-label="Branch directories" className="mb-[18px] grid gap-[10px] sm:grid-cols-2">
        {branchCards.map((item) => (
          <Link
            key={item.value}
            href={`/students/${encodeURIComponent(item.value)}`}
            className="surface-card group flex items-center gap-[12px] p-[14px] transition-colors hover:border-[color:var(--color-accent-border)]"
          >
            <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[10px] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] text-[color:var(--color-text-secondary)]">
              <Building2 className="h-[17px] w-[17px]" aria-hidden="true" />
            </span>
            <span className="min-w-[0px] flex-1">
              <span className="block text-[13.5px] font-semibold text-[color:var(--color-text)]">
                {item.label || item.value}
              </span>
              <span className="mt-[1px] block text-[11.5px] text-[color:var(--color-text-muted)]">
                Monthly fee ledger &amp; branch roster
              </span>
            </span>
            <ArrowRight
              className="h-[15px] w-[15px] shrink-0 text-[color:var(--color-text-faint)] transition-transform group-hover:translate-x-[2px]"
              aria-hidden="true"
            />
          </Link>
        ))}
      </section>

      <div className="toolbar-shell mb-[12px]">
        <div className="relative min-w-[180px] flex-1">
          <Search
            className="pointer-events-none absolute left-[11px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[color:var(--color-text-faint)]"
            aria-hidden="true"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or SKF ID…"
            aria-label="Search students by name or SKF ID"
            className="input-minimal !pl-[34px]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-[8px] top-1/2 grid h-[24px] w-[24px] -translate-y-1/2 place-items-center rounded-full text-[color:var(--color-text-faint)] hover:text-[color:var(--color-text)]"
            >
              <X className="h-[13px] w-[13px]" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <label className="sr-only" htmlFor="student-branch-filter">
          Branch
        </label>
        <select
          id="student-branch-filter"
          value={branch}
          onChange={(event) => setBranch(event.target.value)}
          className="input-minimal !w-auto min-w-[128px]"
        >
          <option value="">All branches</option>
          {branchCards.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label || item.value}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="student-belt-filter">
          Belt
        </label>
        <select
          id="student-belt-filter"
          value={belt}
          onChange={(event) => setBelt(event.target.value)}
          className="input-minimal !w-auto min-w-[118px]"
        >
          <option value="">All belts</option>
          {beltOptions.map((value) => (
            <option key={value} value={value}>
              {beltLabel(value)}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="student-status-filter">
          Status
        </label>
        <select
          id="student-status-filter"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="input-minimal !w-auto min-w-[128px]"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {filtersActive ? (
          <button type="button" onClick={clearFilters} className="btn-ghost tap-target inline-flex items-center gap-[5px]">
            <X className="h-[13px] w-[13px]" aria-hidden="true" />
            Clear
          </button>
        ) : null}
      </div>

      <div className="mb-[8px] flex items-center justify-between gap-[8px] px-[2px]">
        <p className="flex items-center gap-[6px] text-[11.5px] text-[color:var(--color-text-muted)]">
          <SlidersHorizontal className="h-[13px] w-[13px]" aria-hidden="true" />
          {loading ? "Searching…" : `${total.toLocaleString("en-IN")} student${total === 1 ? "" : "s"}`}
        </p>
        {filtersActive ? <span className="chip">Filtered</span> : null}
      </div>

      {error ? (
        <div className="inline-notice inline-notice--warning mb-[12px]" role="alert">
          {error}
        </div>
      ) : null}

      <section className="surface-card overflow-hidden" aria-label="Student results">
        {loading ? (
          <div className="space-y-[1px]">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-[12px] px-[16px] py-[13px]">
                <div className="skeleton-line h-[38px] w-[38px] rounded-full" />
                <div className="flex-1 space-y-[6px]">
                  <div className="skeleton-line h-[11px] w-[42%]" />
                  <div className="skeleton-line h-[9px] w-[28%]" />
                </div>
                <div className="skeleton-line h-[20px] w-[60px]" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-icon">
              <Users className="h-[20px] w-[20px]" aria-hidden="true" />
            </span>
            <p className="empty-title">No students match these filters</p>
            <p className="empty-copy">
              Try a different name or SKF ID, or clear the branch, belt and status filters.
            </p>
            {filtersActive ? (
              <button type="button" onClick={clearFilters} className="btn-ghost tap-target mt-[8px]">
                Clear filters
              </button>
            ) : null}
          </div>
        ) : (
          <ul>
            {items.map((student) => (
              <li key={student.skfId} className="border-b border-[color:var(--color-hairline)] last:border-0">
                <Link
                  href={`/student-workspace/${encodeURIComponent(student.skfId)}`}
                  className="list-row"
                >
                  <StudentAvatar
                    name={student.name}
                    photoUrl={
                      student.hasPhoto
                        ? `/api/feetrack/profile-photos/${encodeURIComponent(student.skfId)}`
                        : null
                    }
                    className="h-[38px] w-[38px]"
                    initialClassName="text-[12px]"
                  />
                  <div className="min-w-[0px] flex-1">
                    <p className="list-row-title truncate">{student.name || "Unnamed student"}</p>
                    <p className="list-row-sub flex flex-wrap items-center gap-x-[7px] gap-y-[2px]">
                      <span className="font-mono text-[10.5px] text-[color:var(--color-text-faint)]">
                        {student.skfId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{student.branch}</span>
                      {student.belt ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{beltLabel(student.belt)}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <StatusPill
                    status={statusTone(student.status)}
                    label={statusLabel(student.status)}
                  />
                  <ArrowRight className="h-[15px] w-[15px] shrink-0 text-[color:var(--color-text-faint)]" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {hasMore ? (
        <div className="mt-[12px] flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className={cx("btn-ghost tap-target inline-flex items-center gap-[7px]", loadingMore && "opacity-70")}
          >
            {loadingMore ? <Loader2 className="h-[14px] w-[14px] animate-spin" aria-hidden="true" /> : null}
            {loadingMore ? "Loading…" : "Load more students"}
          </button>
        </div>
      ) : null}
    </PageShell>
  );
}
