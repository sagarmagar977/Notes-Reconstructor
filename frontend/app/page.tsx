"use client";

import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type EditableSection, type RunDetail, type RunSummary } from "../lib/api";

const API = api.base;
type View = "dashboard" | "new" | "processing" | "evidence" | "alignment" | "knowledge" | "notes" | "review";
const NAV: { id: View; label: string; mark: string }[] = [
  { id: "dashboard", label: "Dashboard", mark: "◫" }, { id: "new", label: "New run", mark: "+" },
  { id: "processing", label: "Processing", mark: "◷" }, { id: "evidence", label: "Evidence", mark: "▧" },
  { id: "alignment", label: "Alignment", mark: "⇌" }, { id: "knowledge", label: "Knowledge explorer", mark: "⌘" },
  { id: "notes", label: "Notes editor", mark: "▤" }, { id: "review", label: "Review queue", mark: "✓" },
];
const STAGES = ["input_normalization", "visual_analysis", "transcript_analysis", "alignment", "knowledge_reconstruction", "note_generation", "verification", "export"];
const pretty = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

function Inline({ text }: { text: string }) {
  return <>{text.split(/(\*\*.*?\*\*|`[^`]+`)/g).map((part, i) => part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith("`") && part.endsWith("`") ? <code key={i}>{part.slice(1, -1)}</code> : part)}</>;
}
function MarkdownBody({ body }: { body: string }) {
  const nodes: ReactNode[] = [];
  const list: string[] = [];
  let code: string[] = [];
  let inCode = false;
  const flushList = () => { if (list.length) nodes.push(<ul key={`list-${nodes.length}`}>{list.splice(0).map((line, i) => <li key={i}><Inline text={line} /></li>)}</ul>); };
  body.split("\n").forEach((line) => {
    if (line.trim().startsWith("```")) { flushList(); if (inCode) { nodes.push(<pre key={`code-${nodes.length}`}><code>{code.join("\n")}</code></pre>); code = []; } inCode = !inCode; return; }
    if (inCode) { code.push(line); return; }
    if (line.startsWith("- ")) { list.push(line.slice(2)); return; }
    flushList(); if (!line.trim()) return;
    if (line.startsWith("### ") || line.startsWith("## ")) nodes.push(<h3 key={`h-${nodes.length}`}>{line.replace(/^#{2,3}\s+/, "")}</h3>);
    else if (line.startsWith("# ")) nodes.push(<h2 key={`h-${nodes.length}`}>{line.slice(2)}</h2>);
    else nodes.push(<p key={`p-${nodes.length}`}><Inline text={line} /></p>);
  });
  flushList(); if (code.length) nodes.push(<pre key="last-code"><code>{code.join("\n")}</code></pre>);
  return <div className="markdown-body">{nodes}</div>;
}

export default function HomePage() {
  const [view, setView] = useState<View>("dashboard");
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [framesFile, setFramesFile] = useState<File | null>(null);
  const [transcriptFile, setTranscriptFile] = useState<File | null>(null);
  const [manifestFile, setManifestFile] = useState<File | null>(null);
  const [form, setForm] = useState({ title: "", subject: "", language: "English", duration: "", style: "detailed", modelId: "LiquidAI/LFM2.5-VL-3B", noteModelId: "" });
  const [sections, setSections] = useState<EditableSection[]>([]);
  const [saved, setSaved] = useState(true);
  const [filter, setFilter] = useState("all");
  const [selectedFrame, setSelectedFrame] = useState("");

  const loadRuns = useCallback(async () => {
    try { setRuns(await api.listRuns()); setError(""); }
    catch { setError(`Cannot reach the API at ${API}. Start the FastAPI service to use reconstruction runs.`); }
  }, []);
  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    try { setDetail(await api.getRun(id)); }
    catch { /* The API may be restarting while a model is loading. */ }
  }, []);
  useEffect(() => { void loadRuns(); const timer = window.setInterval(() => { void loadRuns(); }, 2500); return () => window.clearInterval(timer); }, [loadRuns]);
  useEffect(() => { if (selectedId) void loadDetail(selectedId); }, [selectedId, loadDetail]);
  useEffect(() => {
    if (!selectedId || detail?.state === "complete" || detail?.state === "failed") return;
    const timer = window.setInterval(() => { void loadDetail(selectedId); }, 1800);
    return () => window.clearInterval(timer);
  }, [selectedId, detail?.state, loadDetail]);
  useEffect(() => { const output = detail?.artifacts?.reconstruction; if (output?.sections) { setSections(output.sections); setSaved(true); } }, [detail?.run_id, detail?.artifacts?.reconstruction]);

  const artifacts = detail?.artifacts ?? {};
  const visual = artifacts.visual_evidence ?? [];
  const audio = artifacts.transcript_analysis?.segments ?? [];
  const alignment = artifacts.alignment;
  const knowledge = artifacts.knowledge_units ?? [];
  const output = artifacts.reconstruction;
  const flags = output?.verification_issues ?? [];
  const unresolved = flags.filter((flag: any) => !flag.resolved).length;
  const frameList = useMemo(() => filter === "all" ? visual : visual.filter((item: any) => item.content_types?.includes(filter)), [visual, filter]);

  async function startRun(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!framesFile || !transcriptFile) { setError("Choose a frame ZIP and a timestamped transcript first."); return; }
    setBusy(true); setError("");
    const data = new FormData(); data.set("frames_zip", framesFile); data.set("transcript", transcriptFile); data.set("model_id", form.modelId);
    if (form.noteModelId.trim()) data.set("note_model_id", form.noteModelId.trim());
    data.set("metadata", JSON.stringify({ title: form.title || undefined, subject: form.subject || undefined, language: form.language, duration: form.duration ? Number(form.duration) : undefined, note_style: form.style }));
    if (manifestFile) data.set("frame_manifest", await manifestFile.text());
    try {
      const result = await api.createRun(data);
      setSelectedId(result.run_id); setView("processing"); await loadRuns();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not start the run."); }
    finally { setBusy(false); }
  }
  function editSection(id: string, key: "heading" | "body", value: string) { setSections((items) => items.map((s) => s.section_id === id ? { ...s, [key]: value } : s)); setSaved(false); }
  async function saveNotes() {
    if (!detail) return; setBusy(true);
    try { await api.saveNotes(detail.run_id, sections); setSaved(true); await loadDetail(detail.run_id); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save notes."); }
    finally { setBusy(false); }
  }
  async function toggleIssue(issue: any) {
    if (!detail) return;
    try { await api.setReviewResolved(detail.run_id, issue.issue_id, !issue.resolved); await loadDetail(detail.run_id); } catch (e) { setError(e instanceof Error ? e.message : "Could not update review."); }
  }
  const activeView = NAV.find((item) => item.id === view)?.label ?? "Dashboard";

  return <main className="workspace">
    <aside className="sidebar"><div className="brand"><span className="brand-mark">N</span><span>Note Reconstruction</span></div><div className="side-caption">WORKSPACE</div>
      <nav className="nav-list" aria-label="Workspace navigation">{NAV.map((item) => <button key={item.id} onClick={() => setView(item.id)} className={`nav-link ${view === item.id ? "selected" : ""}`}><span className="nav-mark">{item.mark}</span>{item.label}{item.id === "review" && unresolved > 0 && <span className="nav-count">{unresolved}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><span className={`connection-dot ${error ? "offline" : ""}`} />{error ? "API unavailable" : "Local API connected"}<small>Standalone MVP</small></div>
    </aside>
    <section className="main-panel"><header className="topbar"><div className="crumb">Workspace <span>/</span> {activeView}</div><div className="top-actions">{detail && <span className="run-chip">{detail.title}</span>}<button className="primary small" onClick={() => setView("new")}>+ New run</button></div></header>
      <div className="page-content">
        {error && <div className="alert"><span>{error}</span><button onClick={() => setError("")}>Dismiss</button></div>}
        {view === "dashboard" && <>
          <div className="eyebrow">EDUCATIONAL NOTE RECONSTRUCTION ENGINE</div><h1>Reconstruct knowledge from a lecture.</h1><p className="lede">Combine extracted keyframes and timestamped speech to produce structured, traceable educational notes.</p>
          <div className="hero-callout"><div><strong>Ready for a new reconstruction</strong><p>Upload extracted frames and their matching transcript to begin a run.</p></div><button className="primary" onClick={() => setView("new")}>Create a run →</button></div>
          <div className="section-head"><div><h2>Recent runs</h2><p>Saved reconstruction jobs and their current stage.</p></div><span className="mono-count">{runs.length} total</span></div>
          {runs.length ? <div className="run-table"><div className="table-head"><span>RUN</span><span>INPUTS</span><span>STATUS</span><span>STAGE</span><span /></div>{runs.map((run) => <button className="run-row" key={run.run_id} onClick={() => { setSelectedId(run.run_id); setView("processing"); }}><span><strong>{run.title}</strong><small>{run.run_id}</small></span><span>{run.frame_count ?? "–"} frames · {run.segment_count ?? "–"} segments</span><Status state={run.state} /><span className="stage-text">{pretty(run.stage)}</span><span className="row-arrow">↗</span></button>)}</div> : <Empty text="No runs yet. Your uploaded lectures and generated notes will appear here." />}
          <div className="section-head gap-top"><div><h2>Reconstruction pipeline</h2><p>Each stage retains its intermediate evidence for inspection.</p></div></div><div className="pipeline-cards">{STAGES.slice(0, 4).map((stage, i) => <div key={stage} className="pipeline-card"><span className="step-index">0{i + 1}</span><strong>{pretty(stage)}</strong><span className="step-arrow">{i < 3 ? "→" : ""}</span></div>)}</div>
        </>}
        {view === "new" && <>
          <PageHeading title="New reconstruction" subtitle="Provide already-extracted keyframes and a timestamped transcript. This tool does not extract or transcribe video." />
          <form className="new-run-form" onSubmit={startRun}><div className="form-section"><h2>Source files</h2><p>Keep each frame timestamped in a manifest or filename.</p><div className="upload-grid">
            <Upload label="Frame archive" hint="ZIP containing PNG, JPG, JPEG, or WEBP images" accept=".zip,application/zip" file={framesFile} onChange={(f) => setFramesFile(f)} required />
            <Upload label="Timestamped transcript" hint="JSON, SRT, VTT, or timestamped TXT" accept=".json,.srt,.vtt,.txt,application/json,text/plain" file={transcriptFile} onChange={(f) => setTranscriptFile(f)} required />
            <Upload label="Frame manifest" hint="JSON mapping each frame filename to a timestamp" accept=".json,application/json" file={manifestFile} onChange={(f) => setManifestFile(f)} />
          </div></div>
          <div className="form-section"><h2>Lecture details</h2><p>Metadata helps organize the output; it is not treated as evidence.</p><div className="field-grid"><label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Introduction to Derivatives" /></label><label>Subject<input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Mathematics" /></label><label>Language<input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} /></label><label>Duration (seconds)<input type="number" min="1" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="Optional" /></label><label>Note style<select value={form.style} onChange={(e) => setForm({ ...form, style: e.target.value })}><option value="concise">Concise</option><option value="standard">Standard</option><option value="detailed">Detailed</option></select></label></div></div>
          <div className="form-section"><h2>Models</h2><p>Model weights may download on first run. Vision defaults to the PRD candidate; text generation is optional.</p><div className="field-grid"><label>Vision model ID<input value={form.modelId} onChange={(e) => setForm({ ...form, modelId: e.target.value })} /></label><label>Optional text generation model ID<input value={form.noteModelId} onChange={(e) => setForm({ ...form, noteModelId: e.target.value })} placeholder="Leave blank for evidence-grounded baseline" /></label></div></div>
          <div className="form-submit"><span>Processing runs locally through the FastAPI backend.</span><button className="primary" disabled={busy}>{busy ? "Starting…" : "Validate and start run →"}</button></div></form>
        </>}
        {view === "processing" && <RunProcessing run={detail} onOpen={setView} onResume={async () => { if (!detail) return; try { await api.resumeRun(detail.run_id); await loadDetail(detail.run_id); await loadRuns(); } catch (e) { setError(e instanceof Error ? e.message : "Could not resume run."); } }} />}
        {view === "evidence" && <>
          <PageHeading title="Source evidence" subtitle="Inspect frame interpretations and transcript analysis with their original timestamps." />
          <div className="segmented">{["all", "equation", "code", "diagram", "chart", "table"].map((item) => <button className={filter === item ? "on" : ""} key={item} onClick={() => setFilter(item)}>{pretty(item)}</button>)}</div>
          <div className="evidence-layout"><div><div className="subhead"><h3>Visual frames</h3><span>{frameList.length} evidence items</span></div>{frameList.length ? frameList.map((item: any) => <article key={item.frame_id} className={`evidence-card ${selectedFrame === item.frame_id ? "focused" : ""}`} onClick={() => setSelectedFrame(item.frame_id)}><div className="evidence-top"><strong>{item.frame_id}</strong><time>{item.timestamp.toFixed(2)}s</time></div>{detail && <img className="frame-thumb" src={api.frameUrl(detail.run_id, item.filename)} alt={`Original frame ${item.frame_id}`} />}{item.description && <p>{item.description}</p>}{item.headings?.map((x: string) => <div className="evidence-label" key={x}>Heading · {x}</div>)}{item.equations?.map((x: string, i: number) => <code className="evidence-code" key={i}>{x}</code>)}{item.code?.map((x: string, i: number) => <pre className="evidence-code" key={i}>{x}</pre>)}{item.visible_text?.length > 0 && <p className="visible-copy">{item.visible_text.join(" · ")}</p>}{item.uncertain_fields?.length > 0 && <span className="warning-pill">Uncertain: {item.uncertain_fields.join(", ")}</span>}</article>) : <Empty text="Visual evidence will appear after the run completes." />}</div>
            <div><div className="subhead"><h3>Transcript segments</h3><span>{audio.length} analyzed</span></div>{audio.length ? audio.map((item: any) => <article className="transcript-card" key={item.segment_id}><div className="evidence-top"><strong>{item.segment_id}</strong><time>{item.start.toFixed(1)}–{item.end.toFixed(1)}s</time></div><p>{item.original_text}</p><div className="tag-row">{item.content_types?.map((tag: string) => <span className="tag" key={tag}>{tag}</span>)}</div><div className="concept-line">{item.concepts?.join(" · ")}</div></article>) : <Empty text="Transcript analysis will appear after the run completes." />}</div></div>
        </>}
        {view === "alignment" && <>
          <PageHeading title="Temporal alignment" subtitle="Many-to-many frame and transcript links scored by time proximity and concept overlap." />
          <div className="alignment-summary"><Metric value={alignment?.edges?.length ?? 0} label="evidence links" /><Metric value={alignment?.unmatched_frame_ids?.length ?? 0} label="unmatched frames" /><Metric value={alignment?.unmatched_segment_ids?.length ?? 0} label="unmatched segments" /><Metric value={alignment?.window_seconds ? `${alignment.window_seconds}s` : "–"} label="time window" /></div>
          {alignment?.edges?.length ? <div className="alignment-list">{alignment.edges.map((edge: any, i: number) => <article className="alignment-card" key={`${edge.frame_id}-${edge.segment_id}-${i}`}><div className="edge-nodes"><button onClick={() => { setSelectedFrame(edge.frame_id); setView("evidence"); }}><span>FRAME</span>{edge.frame_id}</button><span className="edge-arrow">⇌</span><div><span>TRANSCRIPT</span>{edge.segment_id}</div></div><div className="edge-score"><strong>{edge.confidence.toFixed(2)}</strong><span>confidence</span></div><div className="score-bars"><span>Temporal <b>{edge.temporal_score.toFixed(2)}</b><i style={{ width: `${edge.temporal_score * 100}%` }} /></span><span>Concept <b>{edge.concept_score.toFixed(2)}</b><i style={{ width: `${edge.concept_score * 100}%` }} /></span><span>Topic <b>{edge.topic_continuity_score.toFixed(2)}</b><i style={{ width: `${edge.topic_continuity_score * 100}%` }} /></span></div></article>)}</div> : <Empty text="Alignment links will appear after the run completes." />}
          {!!alignment && <div className="unmatched-grid"><div><h3>Unmatched frames</h3>{alignment.unmatched_frame_ids?.length ? alignment.unmatched_frame_ids.map((id: string) => <button className="reference-chip" key={id} onClick={() => { setSelectedFrame(id); setView("evidence"); }}>{id}</button>) : <p>All frames have a candidate link.</p>}</div><div><h3>Unmatched transcript</h3>{alignment.unmatched_segment_ids?.length ? alignment.unmatched_segment_ids.map((id: string) => <span className="reference-chip muted" key={id}>{id}</span>) : <p>All segments have a candidate link.</p>}</div></div>}
        </>}
        {view === "knowledge" && <><PageHeading title="Knowledge explorer" subtitle="Chronological topics built from aligned and unmatched source evidence." />{knowledge.length ? <div className="knowledge-list">{knowledge.map((unit: any) => <details className="knowledge-item" key={unit.topic_id}><summary><div><strong>{unit.title}</strong><span>{unit.start.toFixed(1)}–{unit.end.toFixed(1)}s</span></div><div className="knowledge-meta"><span>{unit.frame_refs.length} frames · {unit.segment_refs.length} segments</span><b>conf {unit.confidence.toFixed(2)}</b></div></summary><div className="knowledge-content">{unit.missing_modality_note && <div className="warning-pill">{unit.missing_modality_note}</div>}{unit.equations?.map((eq: string, i: number) => <code className="equation-block" key={i}>{eq}</code>)}{unit.audio_evidence?.map((x: string, i: number) => <p key={`a${i}`}>{x}</p>)}{unit.visual_evidence?.map((x: string, i: number) => <p key={`v${i}`}>{x}</p>)}<div className="source-row"><span>Frames</span>{unit.frame_refs.map((ref: string) => <button className="reference-chip" key={ref} onClick={() => { setSelectedFrame(ref); setView("evidence"); }}>{ref}</button>)}<span>Segments</span>{unit.segment_refs.map((ref: string) => <span className="reference-chip muted" key={ref}>{ref}</span>)}</div><div className="concept-line">{unit.concepts?.map((x: string) => `#${x}`).join("  ")}</div></div></details>)}</div> : <Empty text="Knowledge units will appear after alignment finishes." />}</>}
        {view === "notes" && <><PageHeading title="Notes editor" subtitle="Edit generated sections, check source references, and save the Markdown output." />{!output ? <Empty text="Generated notes will appear here after the run completes." /> : <><div className="editor-toolbar"><span>Style: {output.note_style}</span><div className="editor-actions"><span className={saved ? "saved-label" : "unsaved-label"}>{saved ? "Saved" : "Unsaved changes"}</span><a className="secondary-link" href={api.exportUrl(detail!.run_id, "markdown")}>Export Markdown</a><a className="secondary-link" href={api.exportUrl(detail!.run_id, "json")}>Export JSON</a><button className="primary small" disabled={busy || saved} onClick={saveNotes}>Save notes</button></div></div><div className="note-editor"><aside className="outline"><span>OUTLINE</span>{sections.map((section) => <button key={section.section_id} onClick={() => document.getElementById(section.section_id)?.scrollIntoView({ behavior: "smooth", block: "center" })}>{section.heading}</button>)}</aside><div className="note-sections">{sections.map((section) => <section className="note-section" id={section.section_id} key={section.section_id}><div className="source-bar">{section.source_frame_ids.map((ref) => <button key={ref} onClick={() => { setSelectedFrame(ref); setView("evidence"); }}>{ref}</button>)}{section.source_segment_ids.map((ref) => <span key={ref}>{ref}</span>)}</div><input className="heading-input" value={section.heading} onChange={(e) => editSection(section.section_id, "heading", e.target.value)} /><div className="edit-preview"><label><span>MARKDOWN</span><textarea value={section.body} onChange={(e) => editSection(section.section_id, "body", e.target.value)} /></label><article><span>PREVIEW</span><MarkdownBody body={section.body} /></article></div></section>)}</div></div></>}</>}
        {view === "review" && <><PageHeading title="Verification and review queue" subtitle="Rule checks flag missing references and claims that deserve a closer look." /><div className="review-count">{unresolved} open / {flags.length} total</div>{flags.length ? <div className="review-list">{flags.map((flag: any) => <article className={`review-card ${flag.resolved ? "resolved" : ""}`} key={flag.issue_id}><div className="review-copy"><div className="review-labels"><strong>{pretty(flag.issue_type)}</strong><span className={`severity ${flag.severity}`}>{flag.severity}</span><span className="mono">section: {flag.section_id}</span>{flag.resolved && <span className="resolved-text">reviewed</span>}</div><p>{flag.message}</p><div className="source-bar">{flag.evidence_refs?.map((ref: string) => <span key={ref}>{ref}</span>)}</div></div><button className="secondary" onClick={() => toggleIssue(flag)}>{flag.resolved ? "Reopen" : "Mark reviewed"}</button></article>)}</div> : <Empty text="No flags are available yet, or the rule checks found nothing to review." />}</>}
      </div>
    </section>
  </main>;
}

function Upload({ label, hint, accept, file, onChange, required = false }: { label: string; hint: string; accept: string; file: File | null; onChange: (file: File | null) => void; required?: boolean }) {
  return <label className="upload-card"><span className="upload-symbol">{label.startsWith("Frame") ? "▧" : label.startsWith("Timestamp") ? "≋" : "◷"}</span><strong>{label} <em>{required ? "required" : "optional"}</em></strong><small>{hint}</small><input type="file" accept={accept} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.files?.[0] ?? null)} /><span className="file-name">{file?.name ?? "Choose a file"}</span></label>;
}
function PageHeading({ title, subtitle }: { title: string; subtitle: string }) { return <div className="page-heading"><div><div className="eyebrow">{title.toUpperCase()}</div><h1>{title}</h1><p>{subtitle}</p></div></div>; }
function Empty({ text }: { text: string }) { return <div className="empty-state compact"><span className="empty-icon">◌</span><p>{text}</p></div>; }
function Status({ state }: { state: string }) { return <span className={`status-badge ${state}`}>{state}</span>; }
function Metric({ value, label }: { value: string | number; label: string }) { return <div><strong>{value}</strong><span>{label}</span></div>; }

function RunProcessing({ run, onOpen, onResume }: { run: RunDetail | null; onOpen: (view: View) => void; onResume: () => void }) {
  if (!run) return <><PageHeading title="Processing" subtitle="Select a run from the dashboard to view progress." /><Empty text="No run selected." /></>;
  const current = STAGES.indexOf(run.stage);
  return <><PageHeading title="Processing" subtitle="Stage outputs persist as the pipeline moves forward." /><div className="run-overview"><div><span className="eyebrow">ACTIVE RUN</span><h2>{run.title}</h2><p>{run.run_id} · {run.frame_count} frames · {run.segment_count} transcript segments</p></div><Status state={run.state} /></div>{run.error && <div className="alert">{run.error}</div>}<div className="stage-list">{STAGES.map((stage, i) => <div className={`stage-row ${run.stage === stage ? "current" : current > i || run.state === "complete" ? "done" : ""}`} key={stage}><span className="stage-check">{current > i || run.state === "complete" ? "✓" : String(i + 1).padStart(2, "0")}</span><strong>{pretty(stage)}</strong>{run.stage === stage && run.state === "running" && <span className="working">Working</span>}</div>)}</div>{run.state === "failed" && <button className="primary" onClick={onResume}>Resume from saved stages</button>}{run.state === "complete" && <div className="run-next"><strong>Reconstruction is ready.</strong><div>{(["evidence", "alignment", "knowledge", "notes", "review"] as View[]).map((item) => <button className="secondary" key={item} onClick={() => onOpen(item)}>{pretty(item)} →</button>)}</div></div>}</>;
}
