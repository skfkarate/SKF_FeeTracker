"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageShell from "@/components/ui/PageShell";
import { useFeeTrackAuth } from "@/lib/client-auth";
import TemplateEditor from "./TemplateEditor";

type RegisterRow = {
  enrollmentId: string;
  skfId: string;
  certificateNumber: string;
  certificateType: string;
  status: string;
  issuedAt: string | null;
  programName: string | null;
  qualification: string | null;
  studentName: string | null;
  hasApprovedDigital: boolean;
};
type Program = { id: string; name: string; branch?: string | null; type?: string | null };
type Family = { id: string; program_id: string; name: string };
type TemplateVersion = { id: string; family_id: string; version: number; state: string; created_at?: string; approved_at?: string | null; config: Record<string, unknown> };
type Assignment = { id: string; program_id: string; belt_level: string; template_id: string; template_version_id: string | null };
type ExamCandidate = { skfId: string; athleteName: string; branchName: string };
type Exam = { registrationCategory?: 'C' | 'D'; id: string; name: string; type: string; date: string | null; hostingBranch: string | null; participants: ExamCandidate[] };
type QueueRow = { enrollmentId: string; skfId: string; certificateNumber: string; certificateType: string; programName: string | null; eventId: string | null; preparedAt: string | null };
type IssuanceContext = {
  certificate: { enrollmentId: string; skfId: string; certificateNumber: string; certificateType: string; programId: string; programName: string | null; eventId: string | null };
  attempts: Array<{ attempt_key: string; awarded_belt: string; exam_date: string; result_status: string }>;
  assignments: Array<{ belt_level: string; template_id: string; template_version_id: string }>;
};
type HistoricalRow = { enrollmentId: string; skfId: string; certificateNumber: string; status: string; issuedAt: string | null; qualification: string | null; studentName: string | null; programName: string | null; missingSnapshot: boolean; missingTemplate: boolean; missingRender: boolean; reconstructed: boolean };
type AuditRow = { id: string; enrollment_id: string; action: string; actor: string; reason: string | null; evidence: Record<string, unknown>; created_at: string };

async function post<T = Record<string, unknown>>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch("/api/feetrack/certificates/manage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = (json as { error?: { message?: string } | string }).error;
    throw new Error(typeof error === "string" ? error : error?.message || "Request failed");
  }
  return json as T;
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function dateOnly(value: string | null | undefined) {
  return value ? value.slice(0, 10) : "—";
}

const TABS = [
  ["register", "Register"],
  ["examinations", "Examinations"],
  ["issuance", "Issuance queue"],
  ["templates", "Template editor"],
  ["historical", "Historical recovery"],
  ["audit", "Audit history"],
  ["lifecycle", "Correction / revocation"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function CertificatesPage() {
  const { user, checking } = useFeeTrackAuth();
  const [tab, setTab] = useState<Tab>("register");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const [rows, setRows] = useState<RegisterRow[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");

  const [programs, setPrograms] = useState<Program[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  const [versions, setVersions] = useState<TemplateVersion[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);

  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [selectedCandidates, setSelectedCandidates] = useState<Set<string>>(new Set());
  const [allocationApproved, setAllocationApproved] = useState(false);

  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [context, setContext] = useState<IssuanceContext | null>(null);
  const [issuance, setIssuance] = useState({ attemptKey: "", templateVersionId: "", issueDate: new Date().toISOString().slice(0, 10) });
  const [reviewedHash, setReviewedHash] = useState("");
  const [reviewPreview, setReviewPreview] = useState("");

  const [historical, setHistorical] = useState<HistoricalRow[]>([]);
  const [recovery, setRecovery] = useState({ enrollmentId: "", templateVersionId: "", reason: "" });

  const [auditEnrollment, setAuditEnrollment] = useState("");
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);

  const [lifecycle, setLifecycle] = useState({ enrollmentId: "", status: "revoked", reason: "", replacementEnrollmentId: "" });
  const [selectedRegisterRow, setSelectedRegisterRow] = useState<RegisterRow | null>(null);

  function flash(message: string) {
    setNotice(message);
    setError("");
  }

  function fail(caught: unknown) {
    setError(errorText(caught));
    setNotice("");
  }

  async function loadRegister(nextQuery = query, nextStatus = status) {
    const result = await post<{ data: { items: RegisterRow[] } }>("list_register", {
      query: nextQuery || undefined,
      status: nextStatus || undefined,
      limit: 150,
    });
    setRows(result.data?.items || []);
  }

  async function loadTemplates() {
    const result = await post<{ data: { families: Family[]; versions: TemplateVersion[]; assignments: Assignment[] } }>("list_templates");
    setFamilies(result.data?.families || []);
    setVersions(result.data?.versions || []);
    setAssignments(result.data?.assignments || []);
  }

  async function loadPrograms() {
    const result = await post<{ data: { programs: Program[] } }>("list_programs");
    setPrograms(result.data?.programs || []);
  }

  async function loadQueue() {
    const result = await post<{ data: { items: QueueRow[] } }>("list_issuance_queue", { limit: 100 });
    setQueue(result.data?.items || []);
  }

  async function loadExams() {
    setBusy("exams");
    try {
      const result = await post<{ data: { exams: Exam[] } }>("list_exams");
      setExams(result.data?.exams || []);
    } finally {
      setBusy("");
    }
  }

  async function refreshWorkspace() {
    const results = await Promise.allSettled([loadRegister(), loadTemplates(), loadPrograms(), loadQueue()]);
    const rejected = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (rejected) fail(rejected.reason);
  }

  useEffect(() => {
    if (checking || !user) return;
    void (async () => {
      try {
        await refreshWorkspace();
      } catch (caught) {
        fail(caught);
      }
    })();
    // Initial workspace load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checking, user]);

  async function reserveExam() {
    if (!selectedExamId) return setError("Choose an examination first.");
    if (!selectedCandidates.size) return setError("Select at least one authorized roster candidate.");
    if (!allocationApproved) return setError("Confirm registration-number allocation for the selected candidates.");
    setBusy("reserve");
    try {
      const result = await post<{ data: { certificates?: Array<{ certificateNumber: string }> } }>("reserve_event", {
        eventId: selectedExamId,
        selectedSkfIds: Array.from(selectedCandidates),
        allocationApproved: true,
      });
      flash(`Prepared ${result.data?.certificates?.length || 0} draft registration identities. No grades, results or qualifications were awarded.`);
      setSelectedCandidates(new Set());
      setAllocationApproved(false);
      await Promise.all([loadRegister(), loadQueue()]);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy("");
    }
  }

  async function prepareIssuance(row: QueueRow) {
    setBusy(`context-${row.enrollmentId}`);
    setContext(null);
    setReviewedHash("");
    setReviewPreview("");
    try {
      const result = await post<{ data: IssuanceContext }>("issuance_context", { enrollmentId: row.enrollmentId });
      setContext(result.data);
      const attempt = result.data.attempts?.[0];
      const assignment = result.data.assignments?.[0];
      setIssuance({
        attemptKey: attempt?.attempt_key || "",
        templateVersionId: assignment?.template_version_id || "",
        issueDate: new Date().toISOString().slice(0, 10),
      });
      flash(`Loaded ${row.certificateNumber} for review.`);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy("");
    }
  }

  async function reviewIssuance() {
    if (!context) return setError("Prepare a draft reservation first.");
    if (!issuance.attemptKey || !issuance.templateVersionId || !issuance.issueDate) return setError("Select the approved qualification attempt, template and issue date.");
    setBusy("review");
    setReviewedHash("");
    setReviewPreview("");
    try {
      const result = await post<{ reviewedHash: string; previewPng: string }>("review_issuance", {
        input: { enrollmentId: context.certificate.enrollmentId, templateVersionId: issuance.templateVersionId, attemptKey: issuance.attemptKey, issueDate: issuance.issueDate },
      });
      setReviewedHash(result.reviewedHash);
      setReviewPreview(result.previewPng);
      flash("Composition reviewed. Confirm the preview before finalizing issuance.");
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy("");
    }
  }

  async function finalizeIssuance() {
    if (!context || !reviewedHash) return setError("Review the exact composition before finalizing.");
    setBusy("finalize");
    try {
      const result = await post<{ certificateNumber?: string; status?: string }>("finalize_issuance", {
        input: { enrollmentId: context.certificate.enrollmentId, templateVersionId: issuance.templateVersionId, attemptKey: issuance.attemptKey, issueDate: issuance.issueDate },
        reviewedHash,
      });
      flash(`Issued ${result.certificateNumber || context.certificate.certificateNumber} (${result.status || "issued"}).`);
      setContext(null);
      setReviewedHash("");
      setReviewPreview("");
      await Promise.all([loadRegister(), loadQueue()]);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy("");
    }
  }

  async function exportQrs() {
    const numbers = rows.filter((row) => !["revoked", "void", "superseded"].includes(row.status)).slice(0, 200).map((row) => row.certificateNumber);
    if (!numbers.length) return setError("No printable certificate registrations in the current view.");
    setBusy("qr");
    try {
      const response = await fetch("/api/feetrack/certificates/qr-package", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ certificateNumbers: numbers }),
      });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error((json as { error?: string }).error || "QR export failed");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "SKF-internal-certificate-qrs.zip";
      anchor.click();
      URL.revokeObjectURL(url);
      flash(`Exported ${numbers.length} internal QR assets. Physical print acceptance is still required.`);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy("");
    }
  }

  async function loadHistorical() {
    setBusy("historical");
    try {
      const result = await post<{ data: { items: HistoricalRow[] } }>("list_historical", { limit: 150 });
      setHistorical(result.data?.items || []);
      const first = result.data?.items?.[0];
      if (first) setRecovery((current) => ({ ...current, enrollmentId: first.enrollmentId }));
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy("");
    }
  }

  async function reconstructHistorical() {
    if (!recovery.enrollmentId || !recovery.templateVersionId) return setError("Choose a historical certificate and an approved official template version.");
    if (recovery.reason.trim().length < 10) return setError("Enter a specific audited reconstruction reason (at least 10 characters).");
    setBusy("reconstruct");
    try {
      const result = await post<{ data: { certificateNumber: string; status: string; issueDate: string } }>("reconstruct_historical", {
        enrollmentId: recovery.enrollmentId,
        templateVersionId: recovery.templateVersionId,
        reason: recovery.reason.trim(),
      });
      flash(`Recovered digital evidence for ${result.data.certificateNumber}. Original number, grade and issue date preserved.`);
      setRecovery((current) => ({ ...current, reason: "" }));
      await Promise.all([loadHistorical(), loadRegister()]);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy("");
    }
  }

  async function loadAudit() {
    setBusy("audit");
    try {
      const result = await post<{ data: { items: AuditRow[] } }>("list_audit", {
        enrollmentId: auditEnrollment || undefined,
        limit: 100,
      });
      setAuditRows(result.data?.items || []);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy("");
    }
  }

  async function changeStatus() {
    if (!lifecycle.enrollmentId || !lifecycle.reason.trim()) return setError("Enter the certificate enrollment ID and an audited reason.");
    setBusy("lifecycle");
    try {
      await post("change_status", {
        enrollmentId: lifecycle.enrollmentId,
        status: lifecycle.status,
        reason: lifecycle.reason.trim(),
        replacementEnrollmentId: lifecycle.status === "superseded" ? lifecycle.replacementEnrollmentId || undefined : undefined,
      });
      flash(`Certificate marked ${lifecycle.status}. The public verification record will reflect the new status.`);
      setLifecycle((current) => ({ ...current, reason: "", replacementEnrollmentId: "" }));
      await Promise.all([loadRegister(), loadAudit()]);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy("");
    }
  }

  function chooseRegisterRow(row: RegisterRow) {
    setSelectedRegisterRow(row);
    setLifecycle((current) => ({ ...current, enrollmentId: row.enrollmentId }));
    setAuditEnrollment(row.enrollmentId);
    setRecovery((current) => ({ ...current, enrollmentId: row.enrollmentId }));
  }

  function toggleCandidate(skfId: string) {
    setSelectedCandidates((current) => {
      const next = new Set(current);
      if (next.has(skfId)) next.delete(skfId);
      else next.add(skfId);
      return next;
    });
  }

  if (checking || !user) return null;

  const selectedExam = exams.find((exam) => exam.id === selectedExamId) || null;
  const officialVersions = versions.filter((version) => version.state === "approved" && version.config?.purpose === "official");

  return (
    <PageShell hud={{ title: "Certificates" }}>
      <header className="workspace-head">
        <h1 className="ws-title">Certificates</h1>
        <p className="ws-sub">SKF Certificate Registry. Reservation never awards a qualification. Issuance requires an approved/applied grading record, an approved official template assignment and an explicit review.</p>
      </header>

      {notice && <div className="surface-card" role="status" style={{ padding: 12, marginBottom: 12 }}>{notice}</div>}
      {error && <div className="surface-card" role="alert" style={{ padding: 12, marginBottom: 12, borderColor: "#a33" }}>{error}<button className="btn-secondary" style={{ marginLeft: 10 }} onClick={() => setError("")}>Dismiss</button></div>}

      <nav aria-label="Certificate workspace sections" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {TABS.map(([id, label]) => (
          <button key={id} type="button" className={tab === id ? "btn-primary" : "btn-secondary"} aria-current={tab === id ? "page" : undefined} onClick={() => {
            setTab(id);
            if (id === "examinations" && !exams.length) void loadExams().catch(fail);
            if (id === "historical" && !historical.length) void loadHistorical();
            if (id === "issuance" && !queue.length) void loadQueue().catch(fail);
          }}>{label}</button>
        ))}
      </nav>

      {tab === "register" && (
        <section className="surface-card" style={{ padding: 16, marginBottom: 16 }}>
          <h2 className="surface-title">Certificate register</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
            <input className="field-input" placeholder="Search name / SKF ID / certificate no." value={query} onChange={(event) => setQuery(event.target.value)} />
            <select className="field-input" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {["draft", "issued", "reissued", "revoked", "void", "superseded"].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            <button className="btn-secondary" disabled={busy !== ""} onClick={() => void loadRegister().catch(fail)}>Refresh</button>
            <button className="btn-secondary" disabled={busy !== ""} onClick={() => void exportQrs()}>Export QR ZIP (current view)</button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead><tr>{["Certificate", "Student", "SKF ID", "Qualification", "Status", "Issued", "Digital", ""].map((heading) => <th key={heading} style={{ textAlign: "left", padding: 8, borderBottom: "1px solid rgba(255,255,255,.1)" }}>{heading}</th>)}</tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.enrollmentId}>
                    <td style={{ padding: 8 }}>{row.certificateNumber}</td>
                    <td style={{ padding: 8 }}>{row.studentName || "—"}</td>
                    <td style={{ padding: 8 }}>{row.skfId}</td>
                    <td style={{ padding: 8 }}>{row.qualification || row.programName || "—"}</td>
                    <td style={{ padding: 8 }}>{row.status}</td>
                    <td style={{ padding: 8 }}>{dateOnly(row.issuedAt)}</td>
                    <td style={{ padding: 8 }}>{row.hasApprovedDigital ? "Approved record" : "Not available"}</td>
                    <td style={{ padding: 8 }}><button className="btn-secondary" type="button" onClick={() => chooseRegisterRow(row)}>Select</button></td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={8} style={{ padding: 12, opacity: 0.7 }}>No certificates found for this scope/filter.</td></tr>}
              </tbody>
            </table>
          </div>
          {selectedRegisterRow && (
            <p className="surface-meta" style={{ marginTop: 10 }}>
              Selected {selectedRegisterRow.certificateNumber} ({selectedRegisterRow.studentName || selectedRegisterRow.skfId}). The enrollment ID is loaded into audit, historical recovery and lifecycle forms.
            </p>
          )}
        </section>
      )}

      {tab === "examinations" && (
        <section className="surface-card" style={{ padding: 16, marginBottom: 16 }}>
          <h2 className="surface-title">Examination roster and registration reservation</h2>
          <p className="surface-meta">Candidates come from the authorized examination roster. Reservation creates draft registration identities only; it never creates grades, results, completion dates or qualification unlocks.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            <select className="field-input" style={{ width: "100%", minWidth: 0 }} value={selectedExamId} onChange={(event) => { setSelectedExamId(event.target.value); setSelectedCandidates(new Set()); setAllocationApproved(false); }}>
              <option value="">Choose examination…</option>
              {exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.name} — {dateOnly(exam.date)} — {exam.hostingBranch || "unscoped"}</option>)}
            </select>
            <button className="btn-secondary" disabled={busy !== ""} onClick={() => void loadExams().catch(fail)}>{busy === "exams" ? "Loading…" : "Refresh examinations"}</button>
          </div>
          {!exams.length && <p className="surface-meta" style={{ marginTop: 10 }}>No examinations visible for your branch scope. Create/publish the examination in Events first.</p>}
          {selectedExam && (
            <>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                <button className="btn-secondary" type="button" onClick={() => setSelectedCandidates(new Set(selectedExam.participants.map((candidate) => candidate.skfId)))}>Select all roster candidates</button>
                <button className="btn-secondary" type="button" onClick={() => setSelectedCandidates(new Set())}>Clear selection</button>
                <span className="surface-meta">{selectedCandidates.size} selected of {selectedExam.participants.length}</span>
              </div>
              <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
                {selectedExam.participants.map((candidate) => (
                  <label key={candidate.skfId} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", border: "1px solid rgba(255,255,255,.08)", borderRadius: 8, padding: 8 }}>
                    <input type="checkbox" style={{ width: 24, height: 24 }} checked={selectedCandidates.has(candidate.skfId)} onChange={() => toggleCandidate(candidate.skfId)} />
                    <strong>{candidate.athleteName || candidate.skfId}</strong>
                    <span>{candidate.skfId}</span>
                    <span style={{ opacity: 0.7 }}>{candidate.branchName}</span>
                  </label>
                ))}
                {!selectedExam.participants.length && <p className="surface-meta">This examination has no roster participants with SKF IDs. Add candidates to the examination roster before allocating certificate identities.</p>}
              </div>
              <p className="surface-meta" style={{ marginTop: 12 }}>Registration category: {selectedExam.registrationCategory === "D" ? "Dan / Black Belt (SKF-D)" : selectedExam.registrationCategory === "C" ? "Colour Belt / Kyu (SKF-C)" : "Reload examinations to confirm category"}. Reservation does not award a grade.</p>
              <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
                <input type="checkbox" style={{ width: 24, height: 24 }} checked={allocationApproved} onChange={(event) => setAllocationApproved(event.target.checked)} />
                I confirm permanent registration-number allocation for these selected roster candidates.
              </label>
              <button className="btn-primary" style={{ marginTop: 10 }} disabled={busy !== "" || !selectedCandidates.size || !allocationApproved} onClick={() => void reserveExam()}>
                {busy === "reserve" ? "Reserving…" : "Reserve selected identities"}
              </button>
            </>
          )}
        </section>
      )}

      {tab === "issuance" && (
        <>
          <section className="surface-card" style={{ padding: 16, marginBottom: 16 }}>
            <h2 className="surface-title">Batch review and issuance queue</h2>
            <p className="surface-meta">Draft reservations awaiting evidence. Select one, choose the approved applied grading attempt and assigned official template, then review the exact composition before finalizing.</p>
            <button className="btn-secondary" style={{ marginTop: 10 }} disabled={busy !== ""} onClick={() => void loadQueue().catch(fail)}>Refresh queue</button>
            <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
              {queue.map((row) => (
                <div key={row.enrollmentId} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", border: "1px solid rgba(255,255,255,.1)", borderRadius: 8, padding: 10, fontSize: 13 }}>
                  <strong>{row.certificateNumber}</strong>
                  <span>{row.skfId}</span>
                  <span>{row.programName || row.certificateType}</span>
                  <span style={{ opacity: 0.7 }}>prepared {dateOnly(row.preparedAt)}</span>
                  <button className="btn-secondary" type="button" disabled={busy !== ""} onClick={() => void prepareIssuance(row)}>{busy === `context-${row.enrollmentId}` ? "Loading…" : "Prepare"}</button>
                </div>
              ))}
              {!queue.length && <p className="surface-meta">No draft reservations in your scope. Reserve selected examination candidates first.</p>}
            </div>
          </section>

          {context && (
            <section className="surface-card" style={{ padding: 16, marginBottom: 16 }}>
              <h2 className="surface-title">Review {context.certificate.certificateNumber}</h2>
              <p className="surface-meta">{context.certificate.programName || context.certificate.certificateType} · {context.certificate.skfId}</p>
              <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", marginTop: 12 }}>
                <label style={{ minWidth: 0 }}>Approved/applied attempt
                  <select className="field-input" style={{ width: "100%", minWidth: 0 }} value={issuance.attemptKey} onChange={(event) => setIssuance({ ...issuance, attemptKey: event.target.value })}>
                    <option value="">Choose attempt…</option>
                    {context.attempts.map((attempt) => <option key={attempt.attempt_key} value={attempt.attempt_key}>{attempt.awarded_belt} — {attempt.exam_date} — {attempt.attempt_key}</option>)}
                  </select>
                </label>
                <label style={{ minWidth: 0 }}>Official template version
                  <select className="field-input" style={{ width: "100%", minWidth: 0 }} value={issuance.templateVersionId} onChange={(event) => setIssuance({ ...issuance, templateVersionId: event.target.value })}>
                    <option value="">Choose template…</option>
                    {context.assignments.map((assignment) => {
                      const version = officialVersions.find((entry) => entry.id === assignment.template_version_id);
                      return <option key={`${assignment.belt_level}-${assignment.template_version_id}`} value={assignment.template_version_id || ""}>{assignment.belt_level} — {version ? `v${version.version}` : assignment.template_version_id}</option>;
                    })}
                  </select>
                </label>
                <label style={{ minWidth: 0 }}>Issue date
                  <input className="field-input" type="date" value={issuance.issueDate} onChange={(event) => setIssuance({ ...issuance, issueDate: event.target.value })} />
                </label>
              </div>
              {!context.attempts.length && <p className="surface-meta" style={{ marginTop: 10 }}>No approved/applied grading attempt exists for this examination. Complete grading approval in Events before issuing.</p>}
              {!context.assignments.length && <p className="surface-meta" style={{ marginTop: 10 }}>No approved official template is assigned to this programme and qualification. Assign one in the template editor.</p>}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                <button className="btn-secondary" disabled={busy !== "" || !issuance.attemptKey || !issuance.templateVersionId} onClick={() => void reviewIssuance()}>{busy === "review" ? "Rendering…" : "Review composition"}</button>
                <button className="btn-primary" disabled={busy !== "" || !reviewedHash} onClick={() => void finalizeIssuance()}>{busy === "finalize" ? "Issuing…" : "Finalize issuance"}</button>
              </div>
              {reviewedHash && <p className="surface-meta" style={{ marginTop: 8, wordBreak: "break-all" }}>Reviewed composition hash: {reviewedHash}</p>}
              {reviewPreview && (
                <div style={{ marginTop: 12 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={reviewPreview} alt="Certificate issuance review preview" style={{ maxWidth: "100%", border: "1px solid rgba(255,255,255,.12)", borderRadius: 8 }} />
                </div>
              )}
            </section>
          )}
        </>
      )}

      {tab === "templates" && (
        <section className="surface-card" style={{ padding: 16, marginBottom: 16 }}>
          <h2 className="surface-title">Template library and visual editor</h2>
          <p className="surface-meta">Upload private master artwork and fonts, place measured fields, preview the real composition, approve an immutable version and assign it to a qualification. Synthetic artwork can never be issued as official.</p>
          <TemplateEditor
            programs={programs}
            families={families}
            versions={versions}
            onChanged={async () => { await Promise.all([loadTemplates(), loadPrograms()]); }}
            notify={flash}
            reportError={fail}
          />
          <div style={{ marginTop: 18 }}>
            <h3 className="surface-title">Families and assignments</h3>
            <div style={{ display: "grid", gap: 10 }}>
              {families.map((family) => {
                const familyVersions = versions.filter((version) => version.family_id === family.id);
                const familyAssignments = assignments.filter((assignment) => assignment.template_id === family.id);
                return (
                  <div key={family.id} style={{ border: "1px solid rgba(255,255,255,.08)", borderRadius: 10, padding: 12 }}>
                    <div style={{ fontWeight: 600, wordBreak: "break-all" }}>{family.name} <span style={{ opacity: 0.6, fontSize: 12 }}>{family.id}</span></div>
                    <div style={{ fontSize: 12, opacity: 0.7, wordBreak: "break-all" }}>Programme: {family.program_id}</div>
                    {familyVersions.map((version) => (
                      <div key={version.id} style={{ marginTop: 8, padding: 8, background: "rgba(255,255,255,.03)", borderRadius: 8, fontSize: 13 }}>
                        <strong>v{version.version}</strong> — {version.state} — {String(version.config?.purpose || "")} — {String(version.config?.widthMm || "?")}×{String(version.config?.heightMm || "?")} mm
                        <div style={{ opacity: 0.7, fontSize: 12, wordBreak: "break-all" }}>{version.id} {version.approved_at ? `• approved ${version.approved_at.slice(0, 10)}` : ""}</div>
                      </div>
                    ))}
                    {familyAssignments.length > 0 && <div style={{ marginTop: 8, fontSize: 12, wordBreak: "break-all" }}>Assignments: {familyAssignments.map((assignment) => `${assignment.belt_level} → ${assignment.template_version_id || "unassigned"}`).join(" · ")}</div>}
                    {!familyVersions.length && <div className="surface-meta">No versions yet.</div>}
                  </div>
                );
              })}
              {!families.length && <p className="surface-meta">No template families visible for this scope. Create one in the editor above.</p>}
            </div>
          </div>
        </section>
      )}

      {tab === "historical" && (
        <section className="surface-card" style={{ padding: 16, marginBottom: 16 }}>
          <h2 className="surface-title">Historical digital reconstruction</h2>
          <p className="surface-meta">Attaches a reviewed composition to an already-issued certificate whose digital evidence is missing. It never changes the registration number, awarded grade, issued date, status or recipient.</p>
          <button className="btn-secondary" style={{ marginTop: 10 }} disabled={busy !== ""} onClick={() => void loadHistorical()}>Refresh historical records</button>
          <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
            {historical.map((row) => (
              <label key={row.enrollmentId} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", border: "1px solid rgba(255,255,255,.1)", borderRadius: 8, padding: 10, fontSize: 13 }}>
                <input type="radio" name="historical" checked={recovery.enrollmentId === row.enrollmentId} onChange={() => setRecovery({ ...recovery, enrollmentId: row.enrollmentId })} />
                <strong>{row.certificateNumber}</strong>
                <span>{row.studentName || row.skfId}</span>
                <span>{row.qualification || "grade unavailable"}</span>
                <span>issued {dateOnly(row.issuedAt)}</span>
                <span style={{ color: "#e0b36a" }}>{[row.missingSnapshot && "snapshot missing", row.missingTemplate && "template missing", row.missingRender && "render missing", row.reconstructed && "reconstruction attached"].filter(Boolean).join(", ")}</span>
              </label>
            ))}
            {!historical.length && <p className="surface-meta">No historical records with missing digital evidence were returned for your scope.</p>}
          </div>
          {recovery.enrollmentId && (
            <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
              <label style={{ minWidth: 0 }}>Approved official template version
                <select className="field-input" style={{ width: "100%", minWidth: 0 }} value={recovery.templateVersionId} onChange={(event) => setRecovery({ ...recovery, templateVersionId: event.target.value })}>
                  <option value="">Choose template…</option>
                  {officialVersions.map((version) => <option key={version.id} value={version.id}>v{version.version} — {version.id}</option>)}
                </select>
              </label>
              <label style={{ minWidth: 0 }}>Audited reconstruction reason
                <textarea className="field-input" style={{ width: "100%", minWidth: 0 }} rows={3} value={recovery.reason} onChange={(event) => setRecovery({ ...recovery, reason: event.target.value })} placeholder="Evidence reviewed, original record verified, digital render missing from archive." />
              </label>
              <div><button className="btn-primary" disabled={busy !== ""} onClick={() => void reconstructHistorical()}>{busy === "reconstruct" ? "Reconstructing…" : "Reconstruct missing digital evidence"}</button></div>
            </div>
          )}
        </section>
      )}

      {tab === "audit" && (
        <section className="surface-card" style={{ padding: 16, marginBottom: 16 }}>
          <h2 className="surface-title">Certificate audit history</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            <input className="field-input" placeholder="Enrollment ID (blank = scoped recent feed)" value={auditEnrollment} onChange={(event) => setAuditEnrollment(event.target.value)} />
            <button className="btn-secondary" disabled={busy !== ""} onClick={() => void loadAudit()}>Load audit history</button>
          </div>
          <div style={{ overflowX: "auto", marginTop: 12 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead><tr>{["When", "Action", "Actor", "Reason", "Evidence"].map((heading) => <th key={heading} style={{ textAlign: "left", padding: 8, borderBottom: "1px solid rgba(255,255,255,.1)" }}>{heading}</th>)}</tr></thead>
              <tbody>
                {auditRows.map((row) => (
                  <tr key={row.id}>
                    <td style={{ padding: 8, whiteSpace: "nowrap" }}>{row.created_at?.slice(0, 19).replace("T", " ")}</td>
                    <td style={{ padding: 8 }}>{row.action}</td>
                    <td style={{ padding: 8 }}>{row.actor}</td>
                    <td style={{ padding: 8 }}>{row.reason || "—"}</td>
                    <td style={{ padding: 8, maxWidth: 420, overflow: "hidden", textOverflow: "ellipsis" }}><code style={{ fontSize: 11 }}>{JSON.stringify(row.evidence)}</code></td>
                  </tr>
                ))}
                {!auditRows.length && <tr><td colSpan={5} style={{ padding: 12, opacity: 0.7 }}>Load the audit history to see reservation, issuance, reconstruction and lifecycle events.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "lifecycle" && (
        <section className="surface-card" style={{ padding: 16, marginBottom: 16 }}>
          <h2 className="surface-title">Authorized correction and revocation</h2>
          <p className="surface-meta">Revocation, voiding and supersession are audited and immediately change public verification. Issued evidence is never overwritten.</p>
          <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
            <input className="field-input" placeholder="Enrollment ID" value={lifecycle.enrollmentId} onChange={(event) => setLifecycle({ ...lifecycle, enrollmentId: event.target.value })} />
            <select className="field-input" value={lifecycle.status} onChange={(event) => setLifecycle({ ...lifecycle, status: event.target.value })}>
              <option value="revoked">Revoked (issued certificate)</option>
              <option value="void">Void (draft reservation)</option>
              <option value="superseded">Superseded (same recipient, issued replacement)</option>
            </select>
            <input className="field-input" placeholder="Audited reason (required)" value={lifecycle.reason} onChange={(event) => setLifecycle({ ...lifecycle, reason: event.target.value })} />
            {lifecycle.status === "superseded" && <input className="field-input" placeholder="Replacement enrollment ID (issued, same recipient)" value={lifecycle.replacementEnrollmentId} onChange={(event) => setLifecycle({ ...lifecycle, replacementEnrollmentId: event.target.value })} />}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="btn-primary" disabled={busy !== ""} onClick={() => void changeStatus()}>{busy === "lifecycle" ? "Applying…" : "Apply audited status change"}</button>
              <button className="btn-secondary" disabled={busy !== "" || !lifecycle.enrollmentId} onClick={() => { setAuditEnrollment(lifecycle.enrollmentId); setTab("audit"); void loadAudit(); }}>View audit for this certificate</button>
            </div>
          </div>
        </section>
      )}

      <div style={{ marginTop: 12, fontSize: 12, opacity: 0.7 }}>
        Contextual exam operations remain in <Link href="/events">Events / Examinations</Link>. This Academy workspace is the canonical certificate registry.
      </div>
    </PageShell>
  );
}
