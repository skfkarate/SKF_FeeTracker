"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Search, SlidersHorizontal, UserPlus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import PageShell from "@/components/ui/PageShell";
import StatusPill from "@/components/ui/StatusPill";
import StudentAvatar from "@/components/ui/StudentAvatar";
import { useFeeTrackAuth } from "@/lib/client-auth";
import {
  listStudentBranches,
  searchStudents,
  type StudentDirectoryBranch,
  type StudentDirectoryPage,
} from "@/lib/api";
import { BELT_REGISTRY, beltLabel, beltColorKey } from "@/lib/belt-registry";
import { canAccess } from "@/lib/navigation";
import Sheet from "@/components/ui/Sheet";
import NotificationBell from "@/components/common/NotificationBell";

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "break", label: "On break" },
  { value: "inactive", label: "Inactive" },
  { value: "discontinued", label: "Discontinued" },
];

function statusPill(status: string) {
  const key = status.trim().toLowerCase();
  if (key === "active") return <StatusPill status="paid" label="Active" />;
  if (key === "inactive") return <StatusPill status="neutral" label="Inactive" />;
  if (key === "break") return <StatusPill status="break" label="Break" />;
  if (key === "discontinued") return <StatusPill status="discontinued" label="Stopped" />;
  return <StatusPill status="neutral" label={status || "Status"} />;
}

export default function StudentWorkspaceIndexPage() {
  return (
    <Suspense
      fallback={(
        <PageShell hud={{ title: "Students", monthLabel: "Student directory" }}>
          <p className="text-sm text-[color:var(--color-text-dim)]">Loading the student directory…</p>
        </PageShell>
      )}
    >
      <StudentDirectoryContent />
    </Suspense>
  );
}

function StudentDirectoryContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const { user, role, checking } = useFeeTrackAuth();
  const [filtersOpen,setFiltersOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [branch, setBranch] = useState(searchParams.get("branch") || "");
  const [belt, setBelt] = useState(searchParams.get("belt") || "");
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [page, setPage] = useState(() => {
    const parsed = Number(searchParams.get("page") || 1);
    return Number.isFinite(parsed) && parsed >= 1 ? Math.trunc(parsed) : 1;
  });
  const [branches, setBranches] = useState<StudentDirectoryBranch[]>([]);
  const [directory, setDirectory] = useState<StudentDirectoryPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === debouncedQuery) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, debouncedQuery]);

  // Keep the URL equal to the visible search state so returning from a student
  // record (or reloading) restores the same query, filters and page.
  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (branch) params.set("branch", branch);
    if (belt) params.set("belt", belt);
    if (status) params.set("status", status);
    if (page > 1) params.set("page", String(page));
    const next = params.toString();
    const current = window.location.search.replace(/^\?/, "");
    if (next !== current) {
      router.replace(next ? `?${next}` : "?", { scroll: false });
    }
  }, [debouncedQuery, branch, belt, status, page, router]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void listStudentBranches()
      .then((rows) => {
        if (active) setBranches(rows);
      })
      .catch(() => {
        // The directory still works without the optional filter list.
        if (active) setBranches([]);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const load = useCallback(async () => {
    if (!user) return;
    // Yield before the first state update so the effect never performs a
    // synchronous cascading render.
    await Promise.resolve();
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const result = await searchStudents({
        query: debouncedQuery,
        branch,
        belt,
        status,
        page,
        pageSize: PAGE_SIZE,
      });
      if (id !== requestId.current) return;
      setDirectory(result);
      setBranches((current) => (current.length > 0 ? current : result.branches));
    } catch (cause) {
      if (id !== requestId.current) return;
      // A failed read is shown as a failure, never as an empty student list.
      setDirectory(null);
      setError(cause instanceof Error ? cause.message : "Student records are unavailable right now.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [user, debouncedQuery, branch, belt, status, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const items = directory?.items ?? [];
  const total = directory?.total ?? 0;
  const hasFilters = Boolean(debouncedQuery || branch || belt || status);
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, total);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const beltOptions = useMemo(
    () => BELT_REGISTRY.map((entry) => ({ value: entry.key, label: entry.label })),
    [],
  );

  // The exact directory state is passed to the detail page so its Back control
  // returns to the same query, filters and page rather than a reset list.
  const returnTo = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (branch) params.set("branch", branch);
    if (belt) params.set("belt", belt);
    if (status) params.set("status", status);
    if (page > 1) params.set("page", String(page));
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, debouncedQuery, branch, belt, status, page]);

  if (checking) {
    return (
      <PageShell hud={{ title: "Students" }}>
        <p className="text-sm text-[color:var(--color-text-dim)]">Checking your session…</p>
      </PageShell>
    );
  }

  if (!user) return null;

  return (
    <PageShell hud={{ title: "Students", bell: <NotificationBell /> }}>
      <div className="space-y-[16px]">
        <header className="workspace-head !mb-[24px]">
          <div>
            <h1 className="ws-title">Students</h1>
            <p className="ws-sub">{loading || error ? "Student directory" : `${total.toLocaleString("en-IN")} ${total === 1 ? "student" : "students"}${hasFilters ? " matching filters" : " in your directory"}`}</p>
          </div>
          {canAccess("operator", role) && (
            <Link href="/admissions" className="btn-primary inline-flex items-center gap-[8px]">
              <UserPlus size={16} aria-hidden="true" /> Admissions
            </Link>
          )}
        </header>

        <section
          aria-label="Student search and filters"
          className="space-y-[12px]"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-[14px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[color:var(--color-text-dim)]"
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="SKF ID, first name or surname"
              aria-label="Search students by SKF ID or name"
              autoComplete="off"
              className="input-minimal min-h-[44px] !pl-[40px]"
            />
          </div>

          <button className="btn-ghost inline-flex items-center gap-[8px]" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal size={18} aria-hidden="true" /> Filters{hasFilters ? " applied" : ""}
          </button>
          <Sheet open={filtersOpen} title="Student filters" onClose={() => setFiltersOpen(false)}
            footer={<button className="btn-primary w-full" onClick={() => setFiltersOpen(false)}>Show students</button>}>
          <div className="grid grid-cols-2 gap-[8px] sm:grid-cols-3">
            <label className="block min-w-0">
              <span className="sr-only">Branch</span>
              <select
                aria-label="Branch"
                value={branch}
                onChange={(event) => {
                  setBranch(event.target.value);
                  setPage(1);
                }}
                className="input-minimal min-h-[44px]"
              >
                <option value="">All branches</option>
                {branches.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block min-w-0">
              <span className="sr-only">
                Verified belt
              </span>
              <select
                aria-label="Verified belt"
                value={belt}
                onChange={(event) => {
                  setBelt(event.target.value);
                  setPage(1);
                }}
                className="input-minimal min-h-[44px]"
              >
                <option value="">All belts</option>
                {beltOptions.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block min-w-0">
              <span className="sr-only">
                Enrollment status
              </span>
              <select
                aria-label="Enrollment status"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
                className="input-minimal min-h-[44px]"
              >
                {STATUS_OPTIONS.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          </Sheet>
          <div className="flex flex-wrap items-center justify-between gap-[8px] text-xs text-[color:var(--color-text-dim)]">
            <span aria-live="polite">
              {loading
                ? "Searching…"
                : total === 0
                  ? hasFilters
                    ? "No students match these filters."
                    : "No students are recorded yet."
                  : `Showing ${rangeStart}–${rangeEnd} of ${total}`}
            </span>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setBranch("");
                  setBelt("");
                  setStatus("");
                  setPage(1);
                }}
                className="tap-target inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[12px] text-xs font-semibold text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] hover:text-[color:var(--color-text)]"
              >
                Clear filters
              </button>
            ) : null}
          </div>
        </section>

        {error ? (
          <div
            role="alert"
            className="hud-panel flex flex-col items-start gap-[10px] p-[16px] sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm text-[color:var(--color-text)]">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="tap-target inline-flex items-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--color-glass-strong)] px-[16px] text-sm font-semibold text-[color:var(--accent-text)]"
            >
              <RefreshCw className="h-[14px] w-[14px]" aria-hidden="true" /> Retry
            </button>
          </div>
        ) : loading ? (
          <div className="flex items-center gap-[10px] text-sm text-[color:var(--color-text-dim)]">
            <Loader2 className="h-[16px] w-[16px] animate-spin" aria-hidden="true" /> Loading students…
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-[color:var(--color-text-dim)]">
            {hasFilters
              ? "No student matches these filters. Try a shorter name or clear a filter."
              : "No students are recorded yet. Add a student through admissions."}
          </p>
        ) : (
          <section className="surface-card" aria-label="Student results">
            <div className="directory-columns directory-labels" aria-hidden="true">
              <span>Student</span><span>SKF ID</span><span>Branch</span><span>Belt</span><span>Status</span><span />
            </div>
            <ul className="divide-y divide-[color:var(--border)]">
              {items.map((student) => (
                <li key={student.skfId}>
                  <Link
                    href={`/student-workspace/${encodeURIComponent(student.skfId)}?from=${encodeURIComponent(returnTo)}`}
                    className="directory-columns directory-row"
                  >
                    <span className="flex min-w-0 items-center gap-[12px]">
                      <StudentAvatar
                        name={student.name}
                        photoUrl={student.hasPhoto ? `/api/feetrack/profile-photos/${encodeURIComponent(student.skfId)}` : null}
                        className="h-[36px] w-[36px] shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block break-words text-sm font-semibold">{student.name || student.skfId}</span>
                        <span className="directory-sub">{student.skfId}{student.branch ? ` · ${student.branch}` : ""}</span>
                      </span>
                    </span>
                    <span className="directory-id">{student.skfId}</span>
                    <span className="directory-branch">{student.branch || "—"}</span>
                    <span className="directory-belt">
                      {student.belt && <span className="belt-marker" data-belt={beltColorKey(student.belt)} aria-hidden="true" />}
                      {beltLabel(student.belt) || "—"}
                    </span>
                    <span className="directory-status">{statusPill(student.status)}</span>
                    <ChevronRight size={16} className="directory-arrow" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!loading && branches.length > 0 && (
          <details className="surface-card px-[16px] py-[8px]">
            <summary className="cursor-pointer py-[8px] text-sm font-semibold">Branch fee rosters</summary>
            <div className="flex flex-wrap gap-[8px] py-[8px]">
              {branches.map((entry) => <Link key={entry.value} href={`/students/${encodeURIComponent(entry.value)}`} className="btn-ghost">{entry.label}</Link>)}
            </div>
          </details>
        )}

        {!error && total > PAGE_SIZE ? (
          <nav className="flex items-center justify-between gap-[10px]" aria-label="Student directory pages">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loading}
              className="tap-target inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[14px] text-sm font-semibold text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-[14px] w-[14px]" aria-hidden="true" /> Previous
            </button>
            <span className="text-xs text-[color:var(--color-text-dim)]">
              Page {page} of {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={page >= pageCount || loading}
              className="tap-target inline-flex items-center gap-[6px] rounded-[var(--radius-pill)] border border-[color:var(--color-hairline)] px-[14px] text-sm font-semibold text-[color:var(--color-text-dim)] transition-colors hover:border-[color:var(--color-accent-border)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next <ChevronRight className="h-[14px] w-[14px]" aria-hidden="true" />
            </button>
          </nav>
        ) : null}
      </div>
    </PageShell>
  );
}
