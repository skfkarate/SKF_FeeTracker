"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarRange,
  CornerDownLeft,
  Loader2,
  Search,
  Users,
  X,
} from "lucide-react";

import { getEventCollections, searchStudents, type StudentDirectoryItem } from "@/lib/api";
import { getCurrentFeeYear } from "@/lib/fee-year";
import { useModalFocus } from "@/lib/use-modal-focus";
import { cx } from "@/lib/cx";
import { canAccess, DESTINATION_TILES } from "@/lib/navigation";

type Destination = {
  id: string;
  kind: "destination";
  label: string;
  description: string;
  href: string;
  icon: typeof Users;
};

type StudentResult = {
  id: string;
  kind: "student";
  label: string;
  description: string;
  href: string;
  student: StudentDirectoryItem;
};

type EventResult = {
  id: string;
  kind: "event";
  label: string;
  description: string;
  href: string;
  type: string;
};

type Result = Destination | StudentResult | EventResult;

export default function CommandPalette({
  open,
  onClose,
  role,
  branchScope,
}: {
  open: boolean;
  onClose: () => void;
  role?: string | null;
  branchScope: string;
}) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [studentSearch, setStudentSearch] = useState<{ term: string; scope: string; items: StudentDirectoryItem[]; error?: string } | null>(null);
  const [eventSearch, setEventSearch] = useState<{ scope: string; items: Array<{ id: string; name: string; date: string; type: string }>; failed?: boolean } | null>(null);
  const term = query.trim().toLowerCase();
  const searchEnabled = open && Boolean(role) && term.length >= 2;
  const students = studentSearch?.term === term && studentSearch.scope === branchScope ? studentSearch : null;
  const events = eventSearch?.scope === branchScope ? eventSearch : null;
  const loading = searchEnabled && (!students || !events);

  useModalFocus({
    open,
    containerRef: panelRef,
    initialFocusRef: inputRef,
    onEscape: onClose,
    lockScroll: true,
  });

  useEffect(() => {
    if (!open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuery("");
      setSelected(0);
    }
  }, [open]);

  useEffect(() => {
    if (!searchEnabled) return;
    let active = true;
    const timer = window.setTimeout(() => {
      // The backend applies the authenticated staff scope to both queries.
      void searchStudents({ query: term, pageSize: 6 })
        .then(({ items }) => {
          if (active) setStudentSearch({ term, scope: branchScope, items });
        })
        .catch(() => {
          if (active) setStudentSearch({ term, scope: branchScope, items: [], error: "Student search is unavailable. Try searching again." });
        });
    }, 220);
    return () => { active = false; window.clearTimeout(timer); };
  }, [branchScope, searchEnabled, term]);

  useEffect(() => {
    if (!searchEnabled || events) return;
    let active = true;
    void getEventCollections("Overall", getCurrentFeeYear())
      .then(({ events }) => {
        if (active) setEventSearch({ scope: branchScope, items: events.map(({ event }) => event) });
      })
      .catch(() => {
        if (active) setEventSearch({ scope: branchScope, items: [], failed: true });
      });
    return () => { active = false; };
  }, [branchScope, events, searchEnabled]);

  const destinations = useMemo<Destination[]>(
    () =>
      DESTINATION_TILES.filter((tile) => !tile.hidden && canAccess(tile.access, role)).map((tile) => ({
        id: `dest-${tile.key}`,
        kind: "destination",
        label: tile.label,
        description: tile.description,
        href: tile.href,
        icon: tile.icon,
      })),
    [role],
  );

  const results = useMemo<Result[]>(() => {
    const destinationMatches = destinations
      .filter(
        (item) =>
          !term ||
          `${item.label} ${item.description}`.toLowerCase().includes(term),
      )
      .slice(0, term ? 5 : 8);

    const studentMatches: StudentResult[] = term.length >= 2
      ? (students?.items ?? [])
          .map((student) => ({
            id: `student-${student.skfId}`,
            kind: "student",
            label: student.name || student.skfId,
            description: `${student.skfId} · ${student.branch}${student.belt ? ` · ${student.belt}` : ""}`,
            href: `/student-workspace/${encodeURIComponent(student.skfId)}`,
            student,
          }))
      : [];

    const eventMatches: EventResult[] = term
      ? (events?.items ?? [])
          .filter((event) => `${event.name} ${event.type} ${event.date}`.toLowerCase().includes(term))
          .slice(0, 4)
          .map((event) => {
            const isExam = /grading|belt|exam/i.test(event.type);
            const isTournament = event.type.toLowerCase() === "tournament";
            const id = encodeURIComponent(event.id);
            return {
              id: `event-${event.id}`,
              kind: "event",
              label: event.name,
              description: `${isExam ? "Examination" : isTournament ? "Tournament" : "Event"} · ${event.date}`,
              href: isExam ? `/examinations/${id}` : isTournament ? `/tournaments/${id}` : `/events?event=${id}`,
              type: event.type,
            };
          })
      : [];

    return [...destinationMatches, ...studentMatches, ...eventMatches];
  }, [destinations, events, term, students]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelected((current) => (current >= results.length ? 0 : current));
  }, [results.length]);

  useEffect(() => {
    if (open && results[selected]) {
      document.getElementById(`command-${results[selected].id}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [open, results, selected]);

  function go(result: Result | undefined) {
    if (!result) return;
    onClose();
    router.push(result.href);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelected((current) => (results.length ? (current + 1) % results.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelected((current) => (results.length ? (current - 1 + results.length) % results.length : 0));
    } else if (event.key === "Enter" && event.target === inputRef.current) {
      event.preventDefault();
      go(results[selected]);
    }
  }

  if (!open) return null;

  return (
    <div
      className="command-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Search FeeTrack"
      onKeyDown={handleKeyDown}
    >
      <button type="button" aria-hidden="true" tabIndex={-1} onClick={onClose} className="absolute inset-0 cursor-default" />
      <div ref={panelRef} tabIndex={-1} className="command-panel relative">
        <div className="flex min-h-[58px] items-center gap-3 border-b border-[color:var(--color-hairline)] px-4">
          <Search className="h-4 w-4 shrink-0 text-[color:var(--color-text-faint)]" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => { setQuery(event.target.value); setSelected(0); }}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={results.length > 0}
            aria-controls={results.length ? "command-results" : undefined}
            aria-activedescendant={results[selected] ? `command-${results[selected].id}` : undefined}
            placeholder="Search students, events or destinations…"
            aria-label="Search students, events or destinations"
            className="min-w-0 flex-1 bg-transparent py-4 text-sm text-[color:var(--color-text)] placeholder:text-[color:var(--color-text-faint)] focus:outline-none"
          />
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[color:var(--color-text-faint)]" aria-hidden="true" />
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="tap-target grid place-items-center rounded-full text-[color:var(--color-text-faint)] hover:text-[color:var(--color-text)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[min(62vh,520px)] overflow-y-auto p-2">
          {students?.error && <p role="status" className="px-4 py-2 text-sm text-[color:var(--text-secondary)]">{students.error}</p>}
          {events?.failed && <p role="status" className="px-4 py-2 text-sm text-[color:var(--text-secondary)]">Events could not be loaded.</p>}

          {results.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-semibold text-[color:var(--color-text)]">{loading ? "Searching…" : "No matches"}</p>
              <p className="mt-1 text-xs text-[color:var(--color-text-muted)]">
                Try a student name, SKF ID, event name or workspace.
              </p>
            </div>
          ) : (
            <div id="command-results" role="listbox" aria-label="Search results">
              {(["destination", "student", "event"] as const).map((kind) => {
                const group = results.filter((result) => result.kind === kind);
                if (!group.length) return null;
                return (
                  <div key={kind} role="group" aria-label={kind === "destination" ? "Destinations" : kind === "student" ? "Students" : "Events"}>
                    <p className="command-group-label" aria-hidden="true">
                      {kind === "destination" ? "Go to" : kind === "student" ? "Students" : "Events"}
                    </p>
                    {group.map((result) => {
                      const index = results.indexOf(result);
                      const Icon = result.kind === "destination" ? result.icon : result.kind === "student" ? Users : CalendarRange;
                      return (
                        <button
                          key={result.id}
                          id={`command-${result.id}`}
                          type="button"
                          tabIndex={-1}
                          role="option"
                          aria-selected={index === selected}
                          data-selected={index === selected}
                          onMouseEnter={() => setSelected(index)}
                          onClick={() => go(result)}
                          className="command-item"
                        >
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[color:var(--color-hairline)] bg-[color:var(--color-well)]">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-[color:var(--color-text)]">
                              {result.label}
                            </span>
                            <span className="block truncate text-[11px] text-[color:var(--color-text-muted)]">
                              {result.description}
                            </span>
                          </span>
                          <CornerDownLeft
                            className={cx(
                              "h-3.5 w-3.5 shrink-0",
                              index === selected ? "text-[color:var(--color-text-dim)]" : "text-transparent",
                            )}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[color:var(--color-hairline)] px-4 py-2.5">
          <span className="text-[10px] uppercase tracking-[0.12em] text-[color:var(--color-text-faint)]">
            Esc to close
          </span>
          <span className="flex items-center gap-3 text-[10px] text-[color:var(--color-text-faint)]">
            <span>↑↓ navigate</span>
            <span>↵ open</span>
          </span>
        </div>
      </div>
    </div>
  );
}
