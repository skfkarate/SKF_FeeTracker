"use client";

import { useMemo, useRef, useState } from "react";

type Program = { id: string; name: string; branch?: string | null };
type Family = { id: string; program_id: string; name: string };
type Version = {
  id: string;
  family_id: string;
  version: number;
  state: string;
  created_at?: string;
  approved_at?: string | null;
  config: Record<string, unknown>;
};
type Asset = { path: string; sha256: string };
type FontAsset = { id: string; version: string; postscriptName: string; licence: string; asset: Asset; familyName?: string };
type Field = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontId: string;
  fontSizePt: number;
  minFontSizePt: number;
  align: "left" | "center" | "right";
  color: string;
  required: boolean;
};

const FIELD_LABELS: Record<string, string> = {
  student_name: "Student name",
  belt_level: "Awarded grade / belt",
  certificate_number: "Certificate number",
  issue_date: "Issue date",
  examination_date: "Examination date",
  skf_id: "SKF ID",
  program_name: "Programme / examination",
  issuer_name: "Issuer",
};

const DEFAULT_SAMPLE: Record<string, string> = {
  student_name: "SYNTHETIC STUDENT NAME",
  belt_level: "Shodan",
  certificate_number: "SKF-C-999999",
  issue_date: "2026-01-01",
  examination_date: "2026-01-01",
  skf_id: "SKF00AA000",
  program_name: "SYNTHETIC EXAMINATION",
  issuer_name: "Sports Karate-Do Fitness & Self Defence Association",
};

function cloneFields(fields: Field[]): Field[] {
  return fields.map((field) => ({ ...field }));
}

function errorMessage(payload: unknown, fallback: string) {
  const value = payload as { error?: { message?: string } | string; message?: string };
  if (typeof value?.error === "string") return value.error;
  return value?.error?.message || value?.message || fallback;
}

async function manage<T = Record<string, unknown>>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch("/api/feetrack/certificates/manage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(errorMessage(json, "Request failed"));
  return json as T;
}

type SignedUpload = {
  ticket: string;
  signedUrl: string;
  maxBytes: number;
};

async function directUpload(file: File, familyId: string, kind: "artwork" | "font", postscriptName = "") {
  const signedResponse = await fetch("/api/feetrack/certificates/manage/assets/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      familyId,
      kind,
      bytes: file.size,
      contentType: file.type || "application/octet-stream",
      ...(postscriptName ? { postscriptName } : {}),
    }),
  });
  const signedJson = await signedResponse.json().catch(() => ({}));
  if (!signedResponse.ok) throw new Error(errorMessage(signedJson, "Upload authorization failed"));
  const signed = (signedJson as { data?: SignedUpload }).data;
  if (!signed?.signedUrl || !signed.ticket) throw new Error("Upload authorization was incomplete.");

  const upload = await fetch(signed.signedUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "x-upsert": "false",
    },
    body: file,
  });
  if (!upload.ok) throw new Error("Direct storage upload failed. Check the private bucket CORS policy and retry.");

  const finalResponse = await fetch("/api/feetrack/certificates/manage/assets/finalize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticket: signed.ticket }),
  });
  const finalJson = await finalResponse.json().catch(() => ({}));
  if (!finalResponse.ok) throw new Error(errorMessage(finalJson, "Upload validation failed"));
  return (finalJson as { data: Record<string, unknown> }).data;
}

async function legacyUpload(file: File, familyId: string, kind: "artwork" | "font", postscriptName = "") {
  const form = new FormData();
  form.set("familyId", familyId);
  form.set("kind", kind);
  form.set("file", file);
  if (postscriptName) form.set("postscriptName", postscriptName);
  const response = await fetch("/api/feetrack/certificates/manage/assets", { method: "POST", body: form });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(errorMessage(json, kind === "artwork" ? "Artwork upload failed" : "Font upload failed"));
  return (json as { data: Record<string, unknown> }).data;
}

async function uploadMaster(file: File, familyId: string, kind: "artwork" | "font", postscriptName = "") {
  try {
    return await directUpload(file, familyId, kind, postscriptName);
  } catch (error) {
    // The small fallback fits the hosting request limit. Large masters must
    // use the direct path; surface the original failure rather than buffering
    // an upload the server cannot receive.
    if (file.size > 4 * 1024 * 1024) throw error;
    return legacyUpload(file, familyId, kind, postscriptName);
  }
}

export default function TemplateEditor({
  programs,
  families,
  versions,
  onChanged,
  notify,
  reportError,
}: {
  programs: Program[];
  families: Family[];
  versions: Version[];
  onChanged: () => Promise<void> | void;
  notify: (message: string) => void;
  reportError: (message: string) => void;
}) {
  const [programId, setProgramId] = useState("");
  const [familyId, setFamilyId] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [purpose, setPurpose] = useState<"synthetic" | "official">("synthetic");
  const [widthMm, setWidthMm] = useState(297);
  const [heightMm, setHeightMm] = useState(210);
  const [pixelWidth, setPixelWidth] = useState(3508);
  const [pixelHeight, setPixelHeight] = useState(2480);
  const [artwork, setArtwork] = useState<Asset | null>(null);
  const [artworkUrl, setArtworkUrl] = useState("");
  const [fonts, setFonts] = useState<FontAsset[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [qr, setQr] = useState({ x: 240, y: 155, size: 30 });
  const [selected, setSelected] = useState<string>("qr");
  const [versionId, setVersionId] = useState("");
  const [sample, setSample] = useState(() => JSON.stringify(DEFAULT_SAMPLE, null, 2));
  const [preview, setPreview] = useState("");
  const [reviewNote, setReviewNote] = useState("Synthetic/local composition reviewed against approved master artwork.");
  const [qualificationKeys, setQualificationKeys] = useState("Shodan");
  const [assignmentGrade, setAssignmentGrade] = useState("");
  const [busy, setBusy] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: string; kind: "field" | "qr"; startX: number; startY: number; originX: number; originY: number } | null>(null);

  const visibleFamilies = families.filter((family) => !programId || family.program_id === programId);
  const familyVersions = versions.filter((version) => version.family_id === familyId);
  const nextVersion = Math.max(0, ...familyVersions.map((version) => Number(version.version) || 0)) + 1;
  const selectedField = fields.find((field) => field.id === selected) || null;
  const parsedSample = useMemo(() => {
    try {
      const parsed = JSON.parse(sample) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, String(value)])) as Record<string, string>;
    } catch {
      return null;
    }
  }, [sample]);

  const dpi = Math.min(pixelWidth / Math.max(widthMm, 1), pixelHeight / Math.max(heightMm, 1)) * 25.4;

  function validateLocal() {
    const next: string[] = [];
    if (!familyId) next.push("Choose or create a template family.");
    if (!artwork) next.push("Upload an approved master artwork image.");
    if (!fonts.length) next.push("Upload at least one approved font.");
    if (!fields.length) next.push("Place at least one dynamic field.");
    if (dpi < 150) next.push(`Artwork is ${dpi.toFixed(0)} DPI. At least 150 DPI is required; 300 DPI is recommended for print.`);
    for (const field of fields) {
      if (!fonts.some((font) => font.id === field.fontId)) next.push(`Field ${field.id} uses a missing font.`);
      if (field.minFontSizePt > field.fontSizePt) next.push(`Field ${field.id} has a minimum font size above its requested size.`);
      if (field.x < 0 || field.y < 0 || field.x + field.width > widthMm || field.y + field.height > heightMm) next.push(`Field ${field.id} is clipped outside the certificate.`);
    }
    if (qr.x < 0 || qr.y < 0 || qr.x + qr.size > widthMm || qr.y + qr.size > heightMm) next.push("The QR code is clipped outside the certificate.");
    const boxes: Array<{ id: string; x: number; y: number; width: number; height: number }> = [
      ...fields.map((field) => ({ id: field.id, x: field.x, y: field.y, width: field.width, height: field.height })),
      { id: "qr", x: qr.x, y: qr.y, width: qr.size, height: qr.size },
    ];
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        if (a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y) {
          next.push(`Overlapping fields: ${FIELD_LABELS[a.id] || a.id} and ${FIELD_LABELS[b.id] || b.id}.`);
        }
      }
    }
    setWarnings(Array.from(new Set(next)));
    return next.length === 0;
  }

  function updateField(id: string, patch: Partial<Field>) {
    setFields((current) => current.map((field) => (field.id === id ? { ...field, ...patch } : field)));
  }

  function addField(id: string) {
    if (!id || fields.some((field) => field.id === id)) return;
    const fontId = fonts[0]?.id || "";
    const index = fields.length;
    setFields((current) => [...current, {
      id,
      x: 12,
      y: Math.min(heightMm - 30, 28 + index * 22),
      width: Math.max(40, widthMm - (id === "certificate_number" ? 75 : 24)),
      height: id === "student_name" ? 18 : 10,
      fontId,
      fontSizePt: id === "student_name" ? 34 : 16,
      minFontSizePt: 9,
      align: id === "certificate_number" ? "left" : "center",
      color: "#111111",
      required: true,
    }]);
    setSelected(id);
  }

  async function uploadArtwork(file: File) {
    if (!familyId) return reportError("Create or select a template family before uploading artwork.");
    setBusy("artwork");
    setPreview("");
    try {
      const data = await uploadMaster(file, familyId, "artwork") as {
        asset: Asset;
        pixelWidth: number;
        pixelHeight: number;
        signedUrl?: string | null;
      };
      setArtwork(data.asset);
      setArtworkUrl(data.signedUrl || "");
      setPixelWidth(data.pixelWidth);
      setPixelHeight(data.pixelHeight);
      // Default to 300 DPI physical dimensions; the owner can adjust exact mm.
      setWidthMm(Math.round((data.pixelWidth / 300) * 25.4 * 10) / 10);
      setHeightMm(Math.round((data.pixelHeight / 300) * 25.4 * 10) / 10);
      notify(`Master artwork stored privately (${data.pixelWidth}×${data.pixelHeight}px, ${(file.size / 1024 / 1024).toFixed(1)} MB original preserved).`);
    } catch (error) {
      reportError(error instanceof Error ? error.message : "Artwork upload failed");
    } finally {
      setBusy("");
    }
  }

  async function uploadFont(file: File, postscriptName = "") {
    if (!familyId) return reportError("Create or select a template family before uploading a font.");
    setBusy("font");
    try {
      const data = await uploadMaster(file, familyId, "font", postscriptName) as {
        asset: Asset;
        postscriptName: string;
        version: string;
        familyName?: string;
      };
      const nextFont: FontAsset = {
        id: fonts.length ? `font${fonts.length + 1}` : "font1",
        asset: data.asset,
        postscriptName: data.postscriptName,
        version: data.version,
        licence: "Licensed for SKF certificate use",
        familyName: data.familyName,
      };
      setFonts((current) => [...current, nextFont]);
      notify(`Font ${nextFont.postscriptName} (${nextFont.version}) stored privately.`);
    } catch (error) {
      reportError(error instanceof Error ? error.message : "Font upload failed");
    } finally {
      setBusy("");
    }
  }

  async function createFamily() {
    if (!programId || familyName.trim().length < 2) return reportError("Choose a programme and enter a family name.");
    setBusy("family");
    try {
      const result = await manage<{ data: { family: Family } }>("create_template_family", { programId, name: familyName.trim() });
      setFamilyId(result.data.family.id);
      setFamilyName("");
      await onChanged();
      notify("Template family created.");
    } catch (error) {
      reportError(error instanceof Error ? error.message : "Template family could not be created");
    } finally {
      setBusy("");
    }
  }

  async function loadVersion(version: Version) {
    setVersionId(version.id);
    setPreview("");
    const config = version.config as {
      purpose?: "synthetic" | "official";
      widthMm?: number;
      heightMm?: number;
      pixelWidth?: number;
      pixelHeight?: number;
      artwork?: Asset;
      fonts?: Array<{ id: string; version: string; postscriptName: string; licence: string; asset: Asset }>;
      fields?: Field[];
      qr?: { x: number; y: number; size: number };
    };
    setPurpose(config.purpose === "official" ? "official" : "synthetic");
    setWidthMm(Number(config.widthMm || widthMm));
    setHeightMm(Number(config.heightMm || heightMm));
    setPixelWidth(Number(config.pixelWidth || pixelWidth));
    setPixelHeight(Number(config.pixelHeight || pixelHeight));
    setArtwork(config.artwork || null);
    setFonts((config.fonts || []).map((font) => ({ ...font })));
    setFields(cloneFields(config.fields || []));
    const keys = (version.config as { qualificationKeys?: string[] }).qualificationKeys;
    if (Array.isArray(keys) && keys.length) {
      setQualificationKeys(keys.join(", "));
      if (!assignmentGrade) setAssignmentGrade(keys[0]);
    }
    if (config.qr) setQr(config.qr);
    try {
      const result = await manage<{ data: { signedUrl: string } }>("template_asset", { versionId: version.id });
      setArtworkUrl(result.data.signedUrl);
    } catch {
      setArtworkUrl("");
    }
  }

  function buildConfig() {
    if (!parsedSample) throw new Error("Preview sample values must be valid JSON.");
    if (!artwork) throw new Error("Upload approved master artwork first.");
    if (!fields.length) throw new Error("Place at least one dynamic field.");
    return {
      familyId,
      version: nextVersion,
      purpose,
      rendererVersion: "skf-outline-1",
      widthMm,
      heightMm,
      pixelWidth,
      pixelHeight,
      artwork,
      fonts: fonts.map((font) => ({
        id: font.id,
        version: font.version,
        postscriptName: font.postscriptName,
        licence: font.licence,
        asset: font.asset,
      })),
      qualificationKeys: qualificationKeys.split(",").map((key) => key.trim()).filter(Boolean),
      fields,
      qr,
    };
  }

  async function createVersion() {
    setBusy("version");
    setPreview("");
    if (!validateLocal()) {
      setBusy("");
      return reportError("Resolve the layout warnings before creating a version.");
    }
    try {
      const config = buildConfig();
      const result = await manage<{ data: { id: string } }>("create_template_version", { config });
      setVersionId(result.data.id);
      await onChanged();
      notify(`Draft version v${nextVersion} created. Versions are immutable; create a new version to change the layout.`);
    } catch (error) {
      reportError(error instanceof Error ? error.message : "Template version could not be created");
    } finally {
      setBusy("");
    }
  }

  async function previewVersion() {
    if (!versionId) return reportError("Create or select a draft version before previewing.");
    if (!parsedSample) return reportError("Preview sample values must be valid JSON.");
    setBusy("preview");
    try {
      const response = await fetch("/api/feetrack/certificates/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview_template_version", versionId, sample: parsedSample }),
      });
      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new Error(errorMessage(json, "Preview failed"));
      }
      const blob = await response.blob();
      setPreview((current) => {
        if (current.startsWith("blob:")) URL.revokeObjectURL(current);
        return URL.createObjectURL(blob);
      });
      notify("Personalized preview rendered from the immutable version.");
    } catch (error) {
      reportError(error instanceof Error ? error.message : "Preview failed");
    } finally {
      setBusy("");
    }
  }

  async function approveVersion() {
    if (!versionId) return reportError("Create or select a draft version before approving.");
    if (!parsedSample) return reportError("Review sample values must be valid JSON.");
    if (reviewNote.trim().length < 10) return reportError("Enter a specific review note before approval.");
    setBusy("approve");
    try {
      await manage("approve_template_version", { versionId, sample: parsedSample, reviewNote: reviewNote.trim() });
      await onChanged();
      notify("Immutable template version approved. It can now be assigned to a qualification.");
    } catch (error) {
      reportError(error instanceof Error ? error.message : "Template approval failed");
    } finally {
      setBusy("");
    }
  }

  async function assignVersion() {
    if (!versionId || !programId || !assignmentGrade.trim()) return reportError("Choose a programme, approved version and qualification.");
    setBusy("assign");
    try {
      await manage("assign_template_version", { programId, beltLevel: assignmentGrade.trim(), templateVersionId: versionId });
      await onChanged();
      notify(`Approved version assigned to ${assignmentGrade.trim()}.`);
    } catch (error) {
      reportError(error instanceof Error ? error.message : "Template assignment failed");
    } finally {
      setBusy("");
    }
  }

  function beginDrag(event: React.PointerEvent, id: string, kind: "field" | "qr") {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const box = kind === "qr" ? qr : fields.find((field) => field.id === id);
    if (!box) return;
    dragRef.current = { id, kind, startX: event.clientX, startY: event.clientY, originX: box.x, originY: box.y };
  }

  function moveDrag(event: React.PointerEvent) {
    const drag = dragRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(widthMm - 2, drag.originX + ((event.clientX - drag.startX) / rect.width) * widthMm));
    const y = Math.max(0, Math.min(heightMm - 2, drag.originY + ((event.clientY - drag.startY) / rect.height) * heightMm));
    if (drag.kind === "qr") setQr((current) => ({ ...current, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }));
    else updateField(drag.id, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  }

  function endDrag() {
    dragRef.current = null;
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="surface-card" style={{ padding: 14 }}>
        <h3 className="surface-title">1. Programme, family and master artwork</h3>
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", marginTop: 10 }}>
          <label>Programme
            <select className="field-input" value={programId} onChange={(event) => { setProgramId(event.target.value); setFamilyId(""); setVersionId(""); }}>
              <option value="">Choose programme…</option>
              {programs.map((program) => <option key={program.id} value={program.id}>{program.name}{program.branch ? ` — ${program.branch}` : ""}</option>)}
            </select>
          </label>
          <label>Template family
            <select className="field-input" value={familyId} onChange={(event) => { setFamilyId(event.target.value); setVersionId(""); setPreview(""); }}>
              <option value="">Choose family…</option>
              {visibleFamilies.map((family) => <option key={family.id} value={family.id}>{family.name}</option>)}
            </select>
          </label>
          <label>New family name
            <div style={{ display: "flex", gap: 8 }}>
              <input className="field-input" value={familyName} onChange={(event) => setFamilyName(event.target.value)} placeholder="e.g. 2026 Belt Examination" />
              <button className="btn-secondary" type="button" disabled={busy !== "" || !programId} onClick={() => void createFamily()}>Create</button>
            </div>
          </label>
          <label>Purpose
            <select className="field-input" value={purpose} onChange={(event) => setPurpose(event.target.value as "synthetic" | "official")}>
              <option value="synthetic">Synthetic / local test only</option>
              <option value="official">Official (approved artwork required)</option>
            </select>
          </label>
        </div>
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", marginTop: 10 }}>
          <label>Qualification keys (comma separated)<input className="field-input" value={qualificationKeys} onChange={(event) => setQualificationKeys(event.target.value)} placeholder="Shodan, Nidan" /></label>
          <label>Physical width (mm)<input className="field-input" type="number" min={50} max={1000} step={0.1} value={widthMm} onChange={(event) => setWidthMm(Number(event.target.value))} /></label>
          <label>Physical height (mm)<input className="field-input" type="number" min={50} max={1000} step={0.1} value={heightMm} onChange={(event) => setHeightMm(Number(event.target.value))} /></label>
          <label>Artwork pixel width<input className="field-input" type="number" value={pixelWidth} onChange={(event) => setPixelWidth(Number(event.target.value))} /></label>
          <label>Artwork pixel height<input className="field-input" type="number" value={pixelHeight} onChange={(event) => setPixelHeight(Number(event.target.value))} /></label>
        </div>
        <p className="surface-meta" style={{ marginTop: 8 }}>
          Effective print density: <strong>{dpi.toFixed(0)} DPI</strong>. Upload preserves the original high-resolution bytes in private storage; no public template URL is created.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          <label className="btn-secondary" style={{ cursor: "pointer" }}>
            {busy === "artwork" ? "Uploading…" : "Upload master artwork"}
            <input hidden type="file" accept="image/png,image/jpeg,image/tiff" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadArtwork(file); event.target.value = ""; }} />
          </label>
          <label className="btn-secondary" style={{ cursor: "pointer" }}>
            {busy === "font" ? "Uploading…" : "Upload font"}
            <input hidden type="file" accept=".ttf,.otf,.ttc,font/ttf,font/otf,font/collection" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadFont(file); event.target.value = ""; }} />
          </label>
          <span className="surface-meta">{artwork ? `Artwork ${artwork.sha256.slice(0, 12)}…` : "No artwork uploaded"}</span>
        </div>
        {fonts.length > 0 && (
          <div style={{ marginTop: 10, fontSize: 12, opacity: 0.85 }}>
            {fonts.map((font) => <div key={font.id}>{font.id}: {font.familyName || font.postscriptName} — {font.version} — {font.postscriptName}</div>)}
          </div>
        )}
      </div>

      <div className="surface-card" style={{ padding: 14 }}>
        <h3 className="surface-title">2. Visual placement</h3>
        <p className="surface-meta">Drag fields or the QR code, then use the numeric controls for exact millimetre coordinates. Overlaps and clipping are checked before saving.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
          <select className="field-input" defaultValue="" onChange={(event) => { addField(event.target.value); event.target.value = ""; }}>
            <option value="">Add dynamic field…</option>
            {Object.entries(FIELD_LABELS).filter(([id]) => !fields.some((field) => field.id === id)).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          <input className="field-input" style={{ maxWidth: 260 }} placeholder="Font PostScript face for .ttc upload" id="ttc-face" />
          <label className="btn-secondary" style={{ cursor: "pointer" }}>
            Upload .ttc face
            <input hidden type="file" accept=".ttc,font/collection" onChange={(event) => {
              const file = event.target.files?.[0];
              const face = (document.getElementById("ttc-face") as HTMLInputElement | null)?.value || "";
              if (file) void uploadFont(file, face);
              event.target.value = "";
            }} />
          </label>
        </div>

        <div
          ref={canvasRef}
          data-touch-exempt="certificate-canvas"
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          style={{
            position: "relative",
            width: "100%",
            maxWidth: 980,
            aspectRatio: `${widthMm} / ${heightMm}`,
            background: artworkUrl ? `#fff url(${artworkUrl}) center / 100% 100% no-repeat` : "#f4f4f4",
            border: "1px solid rgba(120,120,120,.45)",
            borderRadius: 8,
            overflow: "hidden",
            touchAction: "none",
          }}
        >
          {!artworkUrl && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "#666", fontSize: 13 }}>Upload master artwork to place fields over the real design.</div>}
          {fields.map((field) => (
            <button
              type="button"
              key={field.id}
              onPointerDown={(event) => beginDrag(event, field.id, "field")}
              onClick={() => setSelected(field.id)}
              style={{
                position: "absolute",
                left: `${(field.x / widthMm) * 100}%`,
                top: `${(field.y / heightMm) * 100}%`,
                width: `${(field.width / widthMm) * 100}%`,
                height: `${(field.height / heightMm) * 100}%`,
                border: selected === field.id ? "2px solid #c58b2a" : "1px dashed rgba(60,60,60,.65)",
                background: selected === field.id ? "rgba(197,139,42,.14)" : "rgba(255,255,255,.16)",
                color: "#111",
                fontSize: 10,
                textAlign: field.align,
                overflow: "hidden",
                cursor: "move",
                padding: 2,
              }}
              title={`${FIELD_LABELS[field.id] || field.id} — ${field.x}, ${field.y} mm`}
            >
              {FIELD_LABELS[field.id] || field.id}
            </button>
          ))}
          <button
            type="button"
            onPointerDown={(event) => beginDrag(event, "qr", "qr")}
            onClick={() => setSelected("qr")}
            style={{
              position: "absolute",
              left: `${(qr.x / widthMm) * 100}%`,
              top: `${(qr.y / heightMm) * 100}%`,
              width: `${(qr.size / widthMm) * 100}%`,
              aspectRatio: "1 / 1",
              border: selected === "qr" ? "2px solid #1f6feb" : "1px dashed rgba(31,111,235,.75)",
              background: "rgba(31,111,235,.12)",
              color: "#1f6feb",
              fontSize: 10,
              cursor: "move",
              padding: 0,
            }}
            title={`QR — ${qr.x}, ${qr.y} mm`}
          >QR</button>
        </div>

        {selectedField && (
          <div style={{ marginTop: 12, padding: 12, border: "1px solid rgba(120,120,120,.25)", borderRadius: 8 }}>
            <strong>{FIELD_LABELS[selectedField.id] || selectedField.id}</strong>
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", marginTop: 8 }}>
              {(["x", "y", "width", "height"] as const).map((key) => (
                <label key={key}>{key.toUpperCase()} (mm)
                  <input className="field-input" type="number" step={0.1} value={selectedField[key]} onChange={(event) => updateField(selectedField.id, { [key]: Number(event.target.value) } as Partial<Field>)} />
                </label>
              ))}
              <label>Font
                <select className="field-input" value={selectedField.fontId} onChange={(event) => updateField(selectedField.id, { fontId: event.target.value })}>
                  <option value="">Choose…</option>
                  {fonts.map((font) => <option key={font.id} value={font.id}>{font.id} — {font.postscriptName}</option>)}
                </select>
              </label>
              <label>Size (pt)<input className="field-input" type="number" min={8} max={120} value={selectedField.fontSizePt} onChange={(event) => updateField(selectedField.id, { fontSizePt: Number(event.target.value) })} /></label>
              <label>Minimum size (pt)<input className="field-input" type="number" min={8} max={120} value={selectedField.minFontSizePt} onChange={(event) => updateField(selectedField.id, { minFontSizePt: Number(event.target.value) })} /></label>
              <label>Alignment
                <select className="field-input" value={selectedField.align} onChange={(event) => updateField(selectedField.id, { align: event.target.value as Field["align"] })}>
                  <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                </select>
              </label>
              <label>Colour<input className="field-input" type="color" value={selectedField.color} onChange={(event) => updateField(selectedField.id, { color: event.target.value })} /></label>
            </div>
            <button className="btn-secondary" style={{ marginTop: 8 }} onClick={() => { setFields((current) => current.filter((field) => field.id !== selectedField.id)); setSelected("qr"); }}>Remove field</button>
          </div>
        )}

        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", marginTop: 12 }}>
          <label>QR X (mm)<input className="field-input" type="number" step={0.1} value={qr.x} onChange={(event) => setQr({ ...qr, x: Number(event.target.value) })} /></label>
          <label>QR Y (mm)<input className="field-input" type="number" step={0.1} value={qr.y} onChange={(event) => setQr({ ...qr, y: Number(event.target.value) })} /></label>
          <label>QR size (mm)<input className="field-input" type="number" min={15} max={100} step={0.1} value={qr.size} onChange={(event) => setQr({ ...qr, size: Number(event.target.value) })} /></label>
        </div>

        {warnings.length > 0 && (
          <div style={{ marginTop: 12, padding: 10, border: "1px solid #a33", borderRadius: 8, color: "#f3b3b3", fontSize: 13 }}>
            <strong>Layout warnings</strong>
            <ul style={{ margin: "6px 0 0 18px" }}>{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
          </div>
        )}
      </div>

      <div className="surface-card" style={{ padding: 14 }}>
        <h3 className="surface-title">3. Preview, approve and assign</h3>
        <p className="surface-meta">Preview uses the real renderer and the uploaded master. Synthetic artwork can be previewed but can never be issued as an official certificate.</p>
        <label style={{ display: "block", marginTop: 8 }}>Preview sample values (JSON)
          <textarea className="field-input" rows={8} value={sample} onChange={(event) => setSample(event.target.value)} />
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          <button className="btn-secondary" disabled={busy !== "" || !familyId} onClick={() => void validateLocal()}>Check layout</button>
          <button className="btn-primary" disabled={busy !== "" || !familyId} onClick={() => void createVersion()}>Create draft v{nextVersion}</button>
          <button className="btn-secondary" disabled={busy !== "" || !versionId} onClick={() => void previewVersion()}>{busy === "preview" ? "Rendering…" : "Preview personalized certificate"}</button>
        </div>
        {versionId && <p className="surface-meta" style={{ marginTop: 8 }}>Version ID: {versionId}</p>}
        {preview && (
          <div style={{ marginTop: 12 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Personalized certificate preview" style={{ maxWidth: "100%", border: "1px solid rgba(120,120,120,.35)", borderRadius: 8 }} />
          </div>
        )}
        <label style={{ display: "block", marginTop: 12 }}>Review note (required)
          <input className="field-input" value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} />
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          <button className="btn-primary" disabled={busy !== "" || !versionId} onClick={() => void approveVersion()}>Approve immutable version</button>
          <input className="field-input" style={{ maxWidth: 220 }} placeholder="Qualification to assign" value={assignmentGrade} onChange={(event) => setAssignmentGrade(event.target.value)} />
          <button className="btn-secondary" disabled={busy !== "" || !versionId || !programId} onClick={() => void assignVersion()}>Assign to qualification</button>
        </div>

        {familyVersions.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <h4 className="surface-title">Version history</h4>
            <div style={{ display: "grid", gap: 8 }}>
              {familyVersions.map((version) => (
                <div key={version.id} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", border: "1px solid rgba(120,120,120,.25)", borderRadius: 8, padding: 10, fontSize: 13 }}>
                  <strong>v{version.version}</strong>
                  <span>{version.state}</span>
                  <span>{String(version.config?.purpose || "")}</span>
                  <span>{String(version.config?.widthMm || "?")}×{String(version.config?.heightMm || "?")} mm</span>
                  <span>{version.approved_at ? `approved ${version.approved_at.slice(0, 10)}` : "not approved"}</span>
                  <button className="btn-secondary" type="button" onClick={() => void loadVersion(version)}>Load</button>
                  <span style={{ opacity: 0.65, wordBreak: "break-all" }}>{version.id}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
