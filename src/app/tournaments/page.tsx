"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CalendarDays, Loader2, Plus, Trophy } from "lucide-react";
import { useRouter } from "next/navigation";

import SegmentedTabs from "@/components/ui/SegmentedTabs";
import Sheet from "@/components/ui/Sheet";
import PageShell from "@/components/ui/PageShell";
import StatTile from "@/components/ui/StatTile";
import StatusPill, { type LedgerStatus } from "@/components/ui/StatusPill";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { formatINR } from "@/lib/money";
const IN_RUPEES = { format: formatINR };
import { useToast } from "@/lib/use-toast";
import {
  createTournament,
  DIFFICULTY_BANDS,
  feeAdjustment,
  listTournamentWorkspace,
  TOURNAMENT_LEVELS,
  totalFee,
  tournamentFeeLines,
  type TournamentWorkspaceItem,
} from "@/lib/tournament-workspace-api";
import { summariseTournament, workspaceHealth, type TournamentSummary } from "@/components/tournament/workspace-model";

type View = "list" | "create";

/**
 * Derive a single, honest workflow phase for the list row so staff can tell a
 * draft from a live registration drive, a results-ready event and a published
 * one without opening each workspace.
 */
function tournamentPhase(item: TournamentWorkspaceItem): {
  status: LedgerStatus;
  label: string;
} {
  if (item.isResultsPublished || item.isPublished) {
    return { status: "paid", label: "Published" };
  }
  if (item.resultsRecorded > 0) {
    return { status: "verifying", label: "Results ready" };
  }
  if (item.participants > 0) {
    return { status: "partial", label: "Registrations" };
  }
  if (item.status === "draft") {
    return { status: "neutral", label: "Draft" };
  }
  return { status: "due", label: "Open" };
}

const EMPTY_DRAFT = {
  name: "",
  level: "district",
  date: "",
  endDate: "",
  venue: "",
  city: "",
  hostingBranch: "",
  description: "",
  feeMode: "fixed" as "fixed" | "kata" | "kumite" | "combined",
  feeAmount: 500,
  kataFee: 300,
  kumiteFee: 300,
  combinedDiscount: 50,
  difficulty: 3,
};

/**
 * Tournament workspace.
 *
 * A dedicated creation and listing experience for tournaments, separate from the
 * generic events page: the same authoritative event records are used, so nothing
 * is duplicated or migrated.
 */
export default function TournamentsPage() {
  const { user, checking } = useFeeTrackAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [view, setView] = useState<View>("list");
  const [items, setItems] = useState<TournamentWorkspaceItem[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<TournamentWorkspaceItem | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const loadInitial = async () => {
      try {
        const items = await listTournamentWorkspace();
        if (!active) return;
        setItems(items);
        setLoadError("");
      } catch {
        if (!active) return;
        setItems([]);
        setLoadError("Could not load tournaments. The event service is unavailable right now.");
      }
    };

    void loadInitial();
    return () => {
      active = false;
    };
  }, [user, reloadKey]);

  if (checking) {
    return (
      <PageShell hud={{ title: "Tournaments" }}>
        <p className="text-xs text-[color:var(--color-text-faint)]">Checking your session…</p>
      </PageShell>
    );
  }
  if (!user) return null;

  const rows = items ?? [];
  const summaryFor = (item: TournamentWorkspaceItem): TournamentSummary => summariseTournament(item);
  const feeLines = tournamentFeeLines({
    mode: draft.feeMode,
    fixed: draft.feeAmount,
    kata: draft.kataFee,
    kumite: draft.kumiteFee,
    combinedDiscount: draft.combinedDiscount,
  });

  async function submit() {
    if (!draft.name.trim() || !draft.date) {
      toast("A tournament name and date are required.", "error");
      return;
    }
    setSaving(true);
    try {
      await createTournament({
        name: draft.name,
        level: draft.level,
        date: draft.date,
        endDate: draft.endDate,
        venue: draft.venue,
        city: draft.city,
        hostingBranch: draft.hostingBranch,
        description: draft.description,
        feeMode: draft.feeMode,
        feeAmount: draft.feeAmount,
      });
      toast("Tournament created as a draft.");
      setDraft(EMPTY_DRAFT);
      setView("list");
      setReloadKey((key) => key + 1);
    } catch {
      toast("The tournament could not be created.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageShell hud={{ title: "Tournaments" }}>
      <div className="space-y-[16px]">
        <header className="space-y-[4px]">
          <h1 className="flex items-center gap-[10px] text-lg font-semibold text-[color:var(--color-text)]">
            <Trophy className="h-[18px] w-[18px] text-[color:var(--accent-text)]" /> Tournament workspace
          </h1>
          <p className="text-xs text-[color:var(--color-text-faint)]">
            Create tournaments, lock difficulty before results are known, and track registrations, fees,
            results and publication.
          </p>
        </header>

        <SegmentedTabs
          ariaLabel="Tournament workspace view"
          value={view}
          onChange={setView}
          options={[
            { value: "list", label: `All tournaments (${rows.length})` },
            { value: "create", label: "New tournament" },
          ]}
        />

        {loadError ? (
          <div className="rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[10px] text-xs text-[color:var(--color-text)]">
            <AlertTriangle className="mr-[6px] inline h-[14px] w-[14px]" /> {loadError}
          </div>
        ) : null}

        {items === null && !loadError ? (
          <div className="flex items-center gap-[8px] text-xs text-[color:var(--color-text-faint)]">
            <Loader2 className="h-[14px] w-[14px] animate-spin" /> Loading tournaments…
          </div>
        ) : null}

        {view === "list" && items !== null && rows.length === 0 && !loadError ? (
          <div className="rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[14px] py-[14px] text-xs text-[color:var(--color-text-faint)]">
            No tournaments yet. Use “New tournament” to create the first one.
          </div>
        ) : null}

        {view === "list"
          ? rows.map((item) => {
              const summary = summaryFor(item);
              const phase = tournamentPhase(item);
              return (
                <article
                  key={item.eventId}
                  className="space-y-[10px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]"
                >
                  <div className="flex flex-wrap items-baseline gap-[8px]">
                    <h3 className="text-sm font-semibold text-[color:var(--color-text)]">{item.name}</h3>
                    <StatusPill status={phase.status} label={phase.label} />
                    <span className="text-[11px] text-[color:var(--color-text-faint)]">
                      {TOURNAMENT_LEVELS.find((level) => level.value === item.level)?.label ?? item.level}
                      {" · "}
                      <CalendarDays className="mr-[4px] inline h-[12px] w-[12px]" />
                      {item.date}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetail(item)}
                      className="tap-target ml-auto rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[12px] py-[6px] text-xs font-semibold text-[color:var(--accent-text)]"
                    >
                      Open workspace
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-[8px] sm:grid-cols-4">
                    <StatTile label="Participants" value={String(item.participants)} />
                    <StatTile label="Results" value={String(item.resultsRecorded)} />
                    <StatTile label="Recognitions" value={String(item.recognitions)} />
                    <StatTile label="Fee pending" value={IN_RUPEES.format(item.pending)} />
                  </div>
                  <ul className="space-y-[4px] text-[11px]">
                    {workspaceHealth(summary).map((check) => (
                      <li
                        key={check.label}
                        className={check.ok ? "text-[color:var(--color-text)]" : "text-[color:var(--color-text-faint)]"}
                      >
                        {check.ok ? "✓" : "•"} {check.label}
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })
          : null}

        {view === "create" ? (
          <section className="space-y-[12px] rounded-[var(--radius-card)] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)] p-[14px]">
            <Field label="Tournament name">
              <input
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="SKF State Championship 2026"
                className={inputClass}
              />
            </Field>

            <div className="grid gap-[12px] sm:grid-cols-2">
              <Field label="Official level">
                <select
                  value={draft.level}
                  onChange={(event) => setDraft({ ...draft, level: event.target.value })}
                  className={inputClass}
                >
                  {TOURNAMENT_LEVELS.map((level) => (
                    <option key={level.value} value={level.value}>{level.label}</option>
                  ))}
                </select>
              </Field>

              <Field label="Difficulty band (locked at creation)">
                <select
                  value={draft.difficulty}
                  onChange={(event) => setDraft({ ...draft, difficulty: Number(event.target.value) })}
                  className={inputClass}
                >
                  {DIFFICULTY_BANDS.map((band) => (
                    <option key={band.value} value={band.value}>{band.label}</option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="grid gap-[12px] sm:grid-cols-2">
              <Field label="Start date">
                <input
                  type="date"
                  value={draft.date}
                  onChange={(event) => setDraft({ ...draft, date: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="End date (optional)">
                <input
                  type="date"
                  value={draft.endDate}
                  onChange={(event) => setDraft({ ...draft, endDate: event.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="grid gap-[12px] sm:grid-cols-2">
              <Field label="Venue">
                <input
                  value={draft.venue}
                  onChange={(event) => setDraft({ ...draft, venue: event.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label="City">
                <input
                  value={draft.city}
                  onChange={(event) => setDraft({ ...draft, city: event.target.value })}
                  className={inputClass}
                />
              </Field>
            </div>

            <Field label="Description">
              <textarea
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                rows={3}
                className={inputClass}
              />
            </Field>

            <Field label="Entry fee configuration">
              <select
                value={draft.feeMode}
                onChange={(event) => setDraft({ ...draft, feeMode: event.target.value as typeof draft.feeMode })}
                className={inputClass}
              >
                <option value="fixed">Fixed event fee</option>
                <option value="kata">Kata only</option>
                <option value="kumite">Kumite only</option>
                <option value="combined">Kata and Kumite (combined)</option>
              </select>
            </Field>

            {draft.feeMode !== "fixed" ? (
              <div className="grid gap-[12px] sm:grid-cols-3">
                <Field label="Kata">
                  <input
                    type="number"
                    value={draft.kataFee}
                    onChange={(event) => setDraft({ ...draft, kataFee: Number(event.target.value) })}
                    className={inputClass}
                  />
                </Field>
                <Field label="Kumite">
                  <input
                    type="number"
                    value={draft.kumiteFee}
                    onChange={(event) => setDraft({ ...draft, kumiteFee: Number(event.target.value) })}
                    className={inputClass}
                  />
                </Field>
                <Field label="Combined discount">
                  <input
                    type="number"
                    value={draft.combinedDiscount}
                    onChange={(event) => setDraft({ ...draft, combinedDiscount: Number(event.target.value) })}
                    className={inputClass}
                  />
                </Field>
              </div>
            ) : (
              <Field label="Fixed fee">
                <input
                  type="number"
                  value={draft.feeAmount}
                  onChange={(event) => setDraft({ ...draft, feeAmount: Number(event.target.value) })}
                  className={inputClass}
                />
              </Field>
            )}

            <div className="space-y-[4px] rounded-[var(--radius-input)] border border-[color:var(--color-hairline)] px-[12px] py-[10px]">
              {feeLines.map((line) => (
                <div key={line.label} className="flex justify-between text-xs text-[color:var(--color-text)]">
                  <span>{line.label}</span>
                  <span>{IN_RUPEES.format(line.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-[color:var(--color-hairline)] pt-[6px] text-xs font-semibold text-[color:var(--color-text)]">
                <span>Total obligation</span>
                <span>{IN_RUPEES.format(totalFee(feeLines))}</span>
              </div>
              <p className="pt-[4px] text-[11px] text-[color:var(--color-text-faint)]">
                {feeAdjustment({ lines: feeLines, previouslyPaid: false }).message} Payment status is never
                stored on the registration.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void submit()}
              disabled={saving}
              className="tap-target inline-flex w-full items-center justify-center gap-[8px] rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[16px] py-[12px] text-sm font-semibold text-[color:var(--accent-text)]"
            >
              {saving ? <Loader2 className="h-[16px] w-[16px] animate-spin" /> : <Plus className="h-[16px] w-[16px]" />}
              {saving ? "Creating…" : "Create tournament"}
            </button>
          </section>
        ) : null}

        <Sheet
          open={detail !== null}
          title={detail?.name ?? ""}
          onClose={() => setDetail(null)}
          footer={
            <button
              type="button"
              onClick={() => {
                if (!detail) return;
                router.push(`/events?eventId=${encodeURIComponent(detail.eventId)}`);
              }}
              className="tap-target w-full rounded-[var(--radius-pill)] border border-[color:var(--color-accent-border)] bg-[color:var(--glass-strong)] px-[16px] py-[10px] text-xs font-semibold text-[color:var(--accent-text)]"
            >
              Continue in the event workspace (registrations, results and publication)
            </button>
          }
        >
          {detail ? (
            <div className="space-y-[8px] text-xs text-[color:var(--color-text)]">
              <Row label="Level" value={TOURNAMENT_LEVELS.find((l) => l.value === detail.level)?.label ?? detail.level} />
              <Row label="Date" value={detail.date} />
              <Row label="Venue" value={detail.venue || "—"} />
              <Row label="Participants" value={String(detail.participants)} />
              <Row label="Difficulty" value={detail.difficulty === null ? "Not locked" : String(detail.difficulty)} />
              <Row label="Fee expected" value={IN_RUPEES.format(detail.expected)} />
              <Row label="Fee collected" value={IN_RUPEES.format(detail.collected)} />
              <Row label="Fee pending" value={IN_RUPEES.format(detail.pending)} />
              <Row label="Results published" value={detail.isResultsPublished ? "Yes" : "No"} />
              {detail.difficulty === null ? (
                <p className="text-[11px] text-[color:var(--color-text-faint)]">
                  Difficulty was not locked before results were recorded. Retrospective classification needs
                  authorization and justification.
                </p>
              ) : null}
            </div>
          ) : null}
        </Sheet>
      </div>
    </PageShell>
  );
}

const inputClass =
  "w-full rounded-[var(--radius-input)] border border-[color:var(--color-hairline)] bg-[color:var(--glass)] px-[12px] py-[8px] text-xs text-[color:var(--color-text)]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-[6px]">
      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-faint)]">
        {label}
      </span>
      {children}
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-[12px]">
      <span className="text-[color:var(--color-text-faint)]">{label}</span>
      <span className="text-right font-semibold">{value}</span>
    </div>
  );
}