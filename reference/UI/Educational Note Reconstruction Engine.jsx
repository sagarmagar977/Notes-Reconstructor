import React, { useState, useMemo } from "react";
import {
  FileText,
  FolderOpen,
  Activity,
  Layers,
  GitBranch,
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Play,
  RotateCcw,
  Search,
  ChevronRight,
  ChevronDown,
  Upload,
  Check,
  X,
  Info,
  SlidersHorizontal,
  ExternalLink,
  Image as ImageIcon,
  AlignLeft,
  BookOpen,
} from "lucide-react";

// ============================================================================
// Realistic Seed Data (Aligned with Phase 0 Pydantic Schemas)
// ============================================================================

const INITIAL_RUNS = [
  {
    id: "run_20261226_01",
    title: "Introduction to Derivatives & Limit Definition",
    subject: "Mathematics — Calculus I",
    duration: "10:14",
    framesCount: 6,
    segmentsCount: 7,
    status: "needs_review",
    updatedAt: "2026-12-26 22:18",
    noteStyle: "detailed",
    flaggedCount: 2,
  },
  {
    id: "run_20261225_04",
    title: "Backpropagation Through a Single Hidden Layer",
    subject: "Machine Learning",
    duration: "14:52",
    framesCount: 18,
    segmentsCount: 34,
    status: "success",
    updatedAt: "2026-12-25 18:40",
    noteStyle: "standard",
    flaggedCount: 0,
  },
  {
    id: "run_20261224_02",
    title: "Binary Search Invariants and Off-by-One Errors",
    subject: "Computer Science",
    duration: "08:30",
    framesCount: 11,
    segmentsCount: 19,
    status: "partial",
    updatedAt: "2026-12-24 11:05",
    noteStyle: "detailed",
    flaggedCount: 1,
  },
];

const PIPELINE_STAGES = [
  {
    step: 1,
    key: "ingestion",
    name: "Input Ingestion & Validation",
    file: "01_inputs.json",
    status: "success",
    duration: "0.4s",
    summary: "6 frames validated (PNG), 7 transcript segments loaded (JSON). Chronological ordering verified.",
    vram: "0.0 GB",
  },
  {
    step: 2,
    key: "visual",
    name: "Visual Evidence Extraction (VLM)",
    file: "02_frame_evidence.json",
    status: "partial",
    duration: "42.8s",
    summary: "LFM2.5-VL-3B (4-bit). 4 success, 1 partial (retry=1), 1 unstructured fallback preserved.",
    vram: "4.6 GB peak",
  },
  {
    step: 3,
    key: "audio",
    name: "Transcript Analysis",
    file: "03_transcript_evidence.json",
    status: "success",
    duration: "11.2s",
    summary: "7 segments classified into definitions, explanations, and worked examples.",
    vram: "2.1 GB peak",
  },
  {
    step: 4,
    key: "alignment",
    name: "Temporal & Concept Alignment",
    file: "04_alignments.json",
    status: "success",
    duration: "0.6s",
    summary: "Provisional heuristic C = 0.4T + 0.4S + 0.2O. 11 edges created; 1 unmatched frame flagged.",
    vram: "0.0 GB",
  },
  {
    step: 5,
    key: "knowledge",
    name: "Multimodal Knowledge Builder",
    file: "05_knowledge_units.json",
    status: "success",
    duration: "0.8s",
    summary: "4 knowledge units constructed spanning 00:00–02:18 with explicit source references.",
    vram: "0.0 GB",
  },
  {
    step: 6,
    key: "notes",
    name: "Note Planning & Generation",
    file: "06_reconstructed_note.json",
    status: "success",
    duration: "24.5s",
    summary: "Generated 4 structured sections in 'detailed' style with inline frame/segment citations.",
    vram: "3.4 GB peak",
  },
  {
    step: 7,
    key: "verification",
    name: "Evidence Verification Pass",
    file: "06_reconstructed_note.json",
    status: "needs_review",
    duration: "3.1s",
    summary: "Rule-based + review pass found 1 equation token warning and 1 unstructured frame requiring audit.",
    vram: "1.9 GB peak",
  },
];

const FRAMES = [
  {
    frame_id: "frame_000001",
    timestamp: 12.5,
    tsLabel: "00:12.5",
    filename: "frame_000001_00-00-12-500.png",
    content_type: "slide_text",
    processing_status: "success",
    retry_count: 0,
    headings: ["Introduction to Derivatives"],
    visible_text: ["Calculus I — Lecture 04", "Instantaneous Rate of Change", "Motivation: Tangent Slope"],
    equations: [],
    concepts: ["derivative", "instantaneous rate of change", "tangent slope"],
    description: "Title slide outlining the transition from average rate of change to instantaneous rate of change.",
    raw_response: null,
    sketchType: "title",
  },
  {
    frame_id: "frame_000002",
    timestamp: 25.8,
    tsLabel: "00:25.8",
    filename: "frame_000002_00-00-25-800.png",
    content_type: "mathematical_equation",
    processing_status: "success",
    retry_count: 0,
    headings: ["Difference Quotient"],
    visible_text: ["Average rate of change over [x, x+h]:"],
    equations: ["m_sec = [f(x + h) - f(x)] / h"],
    concepts: ["difference quotient", "secant line", "average rate of change"],
    description: "Whiteboard showing the secant slope formula between x and x+h.",
    raw_response: null,
    sketchType: "secant",
  },
  {
    frame_id: "frame_000003",
    timestamp: 48.2,
    tsLabel: "00:48.2",
    filename: "frame_000003_00-00-48-200.png",
    content_type: "mathematical_equation",
    processing_status: "success",
    retry_count: 0,
    headings: ["Limit Definition of the Derivative"],
    visible_text: ["Taking the limit as h approaches 0:"],
    equations: ["f'(x) = lim(h→0) [f(x + h) - f(x)] / h"],
    concepts: ["derivative", "limit", "difference quotient"],
    description: "Final boxed equation for the limit definition of f'(x) with condition that the limit exists.",
    raw_response: null,
    sketchType: "limit",
  },
  {
    frame_id: "frame_000004",
    timestamp: 74.0,
    tsLabel: "01:14.0",
    filename: "frame_000004_00-01-14-000.png",
    content_type: "derivation",
    processing_status: "partial",
    retry_count: 1,
    headings: ["Worked Example: f(x) = x²"],
    visible_text: ["f(x + h) = (x + h)² = x² + 2xh + h²", "Subtract f(x) = x²", "Divide by h"],
    equations: ["lim(h→0) (2xh + h²) / h = lim(h→0) (2x + h) = 2x"],
    concepts: ["worked example", "polynomial derivative", "limit"],
    description: "Handwritten derivation for f(x) = x². Bottom-right cancellation mark was partially occluded by instructor's hand.",
    raw_response: null,
    warnings: ["Retry 1 succeeded after malformed JSON brace; bottom-right corner marked uncertain."],
    sketchType: "derivation",
  },
  {
    frame_id: "frame_000005",
    timestamp: 102.4,
    tsLabel: "01:42.4",
    filename: "frame_000005_00-01-42-400.png",
    content_type: "diagram",
    processing_status: "unstructured",
    retry_count: 1,
    headings: [],
    visible_text: [],
    equations: [],
    concepts: ["tangent line", "x = 2"],
    description: null,
    raw_response:
      "The board displays a parabola y = x^2 with a tangent line drawn at x=2, slope=4. {invalid_json: missing quotes on key, truncated",
    warnings: ["VLM JSON validation failed after retry; raw response preserved verbatim."],
    sketchType: "graph",
  },
  {
    frame_id: "frame_000006",
    timestamp: 129.0,
    tsLabel: "02:09.0",
    filename: "frame_000006_00-02-09-000.png",
    content_type: "slide_text",
    processing_status: "success",
    retry_count: 0,
    headings: ["When Does a Derivative Exist?"],
    visible_text: ["Requires continuity at x", "Sharp corners / cusps are not differentiable", "Vertical tangents fail"],
    equations: [],
    concepts: ["differentiability", "continuity", "cusp"],
    description: "Summary slide listing three common failure cases for differentiability.",
    raw_response: null,
    sketchType: "summary",
  },
];

const SEGMENTS = [
  {
    segment_id: "seg_001",
    start: 10.2,
    end: 20.5,
    tsLabel: "00:10.2 – 00:20.5",
    content_type: "concept_explanation",
    text: "Today we are going to understand derivatives—specifically how to measure the instantaneous rate of change of a function at a single point.",
    concepts: ["derivative", "instantaneous rate of change"],
  },
  {
    segment_id: "seg_002",
    start: 20.5,
    end: 36.0,
    tsLabel: "00:20.5 – 00:36.0",
    content_type: "concept_explanation",
    text: "We start with the average rate of change over an interval from x to x plus h. Geometrically, that's just the slope of the secant line connecting those two points.",
    concepts: ["average rate of change", "secant line", "difference quotient"],
  },
  {
    segment_id: "seg_003",
    start: 36.0,
    end: 58.4,
    tsLabel: "00:36.0 – 00:58.4",
    content_type: "definition",
    text: "As we shrink h closer and closer to zero, the secant line approaches the tangent line. Provided this limit exists, we define the derivative f prime of x as the limit as h goes to zero of f of x plus h minus f of x, divided by h.",
    concepts: ["derivative", "limit", "tangent line", "difference quotient"],
  },
  {
    segment_id: "seg_004",
    start: 58.4,
    end: 88.2,
    tsLabel: "00:58.4 – 01:28.2",
    content_type: "worked_example",
    text: "Let's test this on f of x equals x squared. Expanding x plus h squared gives x squared plus two x h plus h squared. Subtract x squared, divide every term by h, and cancel the common h since h is not zero inside the limit.",
    concepts: ["worked example", "polynomial derivative", "limit"],
  },
  {
    segment_id: "seg_005",
    start: 88.2,
    end: 98.0,
    tsLabel: "01:28.2 – 01:38.0",
    content_type: "worked_example",
    text: "Evaluating the limit as h approaches zero leaves us with two x.",
    concepts: ["worked example", "limit"],
  },
  {
    segment_id: "seg_006",
    start: 98.0,
    end: 118.5,
    tsLabel: "01:38.0 – 01:58.5",
    content_type: "concept_explanation",
    text: "So at x equals 2, the slope of the curve is 4. Notice how steeply the parabola rises compared to x equals 1.",
    concepts: ["tangent line", "x = 2"],
  },
  {
    segment_id: "seg_007",
    start: 118.5,
    end: 138.0,
    tsLabel: "01:58.5 – 02:18.0",
    content_type: "concept_explanation",
    text: "One quick caveat: a function must be continuous at x to be differentiable there, though continuity alone isn't enough. Sharp corners like the absolute value function at zero have no unique tangent slope.",
    concepts: ["differentiability", "continuity", "cusp"],
  },
];

const ALIGNMENTS = [
  { id: "aln_01", frame_id: "frame_000001", segment_id: "seg_001", T: 0.94, S: 0.67, O: 1.0, C: 0.84 },
  { id: "aln_02", frame_id: "frame_000002", segment_id: "seg_002", T: 0.96, S: 1.0, O: 1.0, C: 0.98 },
  { id: "aln_03", frame_id: "frame_000003", segment_id: "seg_003", T: 0.92, S: 0.75, O: 1.0, C: 0.87 },
  { id: "aln_04", frame_id: "frame_000004", segment_id: "seg_004", T: 0.98, S: 1.0, O: 1.0, C: 0.99 },
  { id: "aln_05", frame_id: "frame_000004", segment_id: "seg_005", T: 0.64, S: 0.50, O: 0.9, C: 0.64 },
  { id: "aln_06", frame_id: "frame_000005", segment_id: "seg_006", T: 0.91, S: 0.50, O: 1.0, C: 0.76 },
  { id: "aln_07", frame_id: "frame_000006", segment_id: "seg_007", T: 0.95, S: 1.0, O: 1.0, C: 0.98 },
];

const KNOWLEDGE_UNITS = [
  {
    topic_id: "topic_001",
    title: "1. Instantaneous Rate of Change & Secant Slope",
    start: "00:10.2",
    end: "00:36.0",
    confidence: 0.91,
    status: "success",
    concepts: ["derivative", "instantaneous rate of change", "average rate of change", "secant line", "difference quotient"],
    frame_refs: ["frame_000001", "frame_000002"],
    segment_refs: ["seg_001", "seg_002"],
    equations: ["m_sec = [f(x + h) - f(x)] / h"],
  },
  {
    topic_id: "topic_002",
    title: "2. Limit Definition of the Derivative",
    start: "00:36.0",
    end: "00:58.4",
    confidence: 0.87,
    status: "success",
    concepts: ["derivative", "limit", "tangent line", "difference quotient"],
    frame_refs: ["frame_000003"],
    segment_refs: ["seg_003"],
    equations: ["f'(x) = lim(h→0) [f(x + h) - f(x)] / h"],
  },
  {
    topic_id: "topic_003",
    title: "3. Worked Derivation: f(x) = x²",
    start: "00:58.4",
    end: "01:58.5",
    confidence: 0.79,
    status: "needs_review",
    concepts: ["worked example", "polynomial derivative", "limit", "tangent line"],
    frame_refs: ["frame_000004", "frame_000005"],
    segment_refs: ["seg_004", "seg_005", "seg_006"],
    equations: ["lim(h→0) (2xh + h²) / h = lim(h→0) (2x + h) = 2x"],
    missing_modality_note: "frame_000005 failed structured JSON validation; diagram details taken from raw_response.",
  },
  {
    topic_id: "topic_004",
    title: "4. Conditions for Differentiability",
    start: "01:58.5",
    end: "02:18.0",
    confidence: 0.98,
    status: "success",
    concepts: ["differentiability", "continuity", "cusp"],
    frame_refs: ["frame_000006"],
    segment_refs: ["seg_007"],
    equations: [],
  },
];

const INITIAL_SECTIONS = [
  {
    section_id: "sec_01",
    heading: "1. Average vs. Instantaneous Rate of Change",
    body: `The derivative measures the **instantaneous rate of change** of a function at a single point. Before taking a limit, we approximate this behavior using the average rate of change over an interval $[x, x+h]$, represented geometrically by the slope of the secant line:

$$m_{\\text{sec}} = \\frac{f(x + h) - f(x)}{h}$$

This expression is known as the **difference quotient**.`,
    source_frame_ids: ["frame_000001", "frame_000002"],
    source_segment_ids: ["seg_001", "seg_002"],
    topic_ids: ["topic_001"],
  },
  {
    section_id: "sec_02",
    heading: "2. Limit Definition of the Derivative",
    body: `As $h$ approaches zero, the secant line approaches the tangent line at $x$. Provided the limit exists, the derivative $f'(x)$ is defined as:

$$f'(x) = \\lim_{h \\to 0} \\frac{f(x + h) - f(x)}{h}$$

Notice that evaluating this expression directly at $h = 0$ produces the indeterminate form $0/0$, so algebraic simplification is required before applying the limit.`,
    source_frame_ids: ["frame_000003"],
    source_segment_ids: ["seg_003"],
    topic_ids: ["topic_002"],
  },
  {
    section_id: "sec_03",
    heading: "3. Worked Example: f(x) = x²",
    body: `Applying the limit definition to $f(x) = x^2$:

1. Expand $f(x + h) = (x + h)^2 = x^2 + 2xh + h^2$.
2. Subtract $f(x) = x^2$ to obtain $2xh + h^2$.
3. Divide by $h$ and cancel the common factor (valid because $h \\neq 0$ inside the limit):

$$\\lim_{h \\to 0} \\frac{2xh + h^2}{h} = \\lim_{h \\to 0} (2x + h) = 2x$$

At $x = 2$, the slope of the parabola's tangent line is $f'(2) = 4$.`,
    source_frame_ids: ["frame_000004", "frame_000005"],
    source_segment_ids: ["seg_004", "seg_005", "seg_006"],
    topic_ids: ["topic_003"],
  },
  {
    section_id: "sec_04",
    heading: "4. When a Derivative Exists",
    body: `Differentiability at a point $x$ requires the function to be **continuous** at $x$. However, continuity alone is not sufficient:

- **Sharp corners or cusps** (such as $|x|$ at $x = 0$) fail to have a unique tangent slope.
- **Vertical tangents** produce an unbounded slope and are not differentiable.`,
    source_frame_ids: ["frame_000006"],
    source_segment_ids: ["seg_007"],
    topic_ids: ["topic_004"],
  },
];

const INITIAL_FLAGS = [
  {
    id: "flag_01",
    section_id: "sec_03",
    issue_type: "unstructured_evidence",
    severity: "warning",
    message:
      "frame_000005 returned malformed JSON after 1 retry. The claim 'At x = 2, slope = 4' relies on raw_response and transcript seg_006.",
    evidence_refs: ["frame_000005", "seg_006"],
    resolved: false,
  },
  {
    id: "flag_02",
    section_id: "sec_03",
    issue_type: "partial_occlusion",
    severity: "info",
    message:
      "frame_000004 cancellation step was partially occluded by the instructor's hand; equation verified against seg_004.",
    evidence_refs: ["frame_000004", "seg_004"],
    resolved: false,
  },
];

// ============================================================================
// Minimal, Realistic Keyframe SVG Previews (resembling actual lecture boards)
// ============================================================================

function FrameThumbnail({ type, className = "" }) {
  return (
    <div
      className={`bg-[#FAF9F6] border border-[#DFDDD6] rounded-[3px] overflow-hidden select-none ${className}`}
      style={{ aspectRatio: "16 / 9" }}
    >
      {type === "title" && (
        <svg viewBox="0 0 320 180" className="w-full h-full">
          <rect width="320" height="180" fill="#1E2429" />
          <line x1="28" y1="62" x2="96" y2="62" stroke="#5A87A8" strokeWidth="2" />
          <text x="28" y="50" fill="#9AA6B2" fontSize="9" fontFamily="monospace">
            CALCULUS I · LECTURE 04
          </text>
          <text x="28" y="88" fill="#F2F2EF" fontSize="16" fontWeight="600" fontFamily="sans-serif">
            Introduction to Derivatives
          </text>
          <text x="28" y="110" fill="#C4C9CE" fontSize="10" fontFamily="sans-serif">
            Instantaneous Rate of Change &amp; Tangent Slope
          </text>
        </svg>
      )}
      {type === "secant" && (
        <svg viewBox="0 0 320 180" className="w-full h-full">
          <rect width="320" height="180" fill="#FAF9F5" />
          <text x="20" y="28" fill="#3D3C38" fontSize="10" fontWeight="600" fontFamily="sans-serif">
            Difference Quotient
          </text>
          <text x="20" y="64" fill="#1F1F1D" fontSize="13" fontFamily="monospace">
            m_sec = [f(x+h) - f(x)] / h
          </text>
          <line x1="40" y1="150" x2="280" y2="150" stroke="#A6A49B" strokeWidth="1" />
          <path d="M 55 142 Q 160 130 250 48" fill="none" stroke="#2F5D7C" strokeWidth="2" />
          <line x1="100" y1="132" x2="225" y2="70" stroke="#9E4A3B" strokeWidth="1.5" strokeDasharray="4 2" />
          <circle cx="110" cy="127" r="3" fill="#1F1F1D" />
          <circle cx="215" cy="75" r="3" fill="#1F1F1D" />
          <text x="104" y="162" fill="#5D5B54" fontSize="8" fontFamily="monospace">
            x
          </text>
          <text x="206" y="162" fill="#5D5B54" fontSize="8" fontFamily="monospace">
            x+h
          </text>
        </svg>
      )}
      {type === "limit" && (
        <svg viewBox="0 0 320 180" className="w-full h-full">
          <rect width="320" height="180" fill="#FAF9F5" />
          <text x="20" y="30" fill="#5D5B54" fontSize="9" fontFamily="monospace">
            DEFINITION 2.1
          </text>
          <rect x="26" y="54" width="268" height="68" fill="#F2F0E9" stroke="#2F5D7C" strokeWidth="1.5" />
          <text x="160" y="94" textAnchor="middle" fill="#1F1F1D" fontSize="14" fontFamily="monospace">
            f&apos;(x) = lim(h→0) [f(x+h) - f(x)] / h
          </text>
          <text x="28" y="146" fill="#5D5B54" fontSize="9" fontFamily="sans-serif">
            provided the limit exists
          </text>
        </svg>
      )}
      {type === "derivation" && (
        <svg viewBox="0 0 320 180" className="w-full h-full">
          <rect width="320" height="180" fill="#F9F8F3" />
          <text x="20" y="28" fill="#3D3C38" fontSize="10" fontWeight="600" fontFamily="sans-serif">
            Example: f(x) = x²
          </text>
          <text x="20" y="56" fill="#2A2926" fontSize="11" fontFamily="monospace">
            = lim [(x+h)² - x²] / h
          </text>
          <text x="20" y="82" fill="#2A2926" fontSize="11" fontFamily="monospace">
            = lim [x² + 2xh + h² - x²] / h
          </text>
          <text x="20" y="108" fill="#2A2926" fontSize="11" fontFamily="monospace">
            = lim (2xh + h²) / h
          </text>
          <text x="20" y="136" fill="#2F5D7C" fontSize="12" fontWeight="600" fontFamily="monospace">
            = lim (2x + h) = 2x
          </text>
          <rect x="210" y="96" width="90" height="60" fill="#E6E4DC" fillOpacity="0.7" />
          <text x="255" y="128" textAnchor="middle" fill="#6E6C64" fontSize="8" fontFamily="monospace">
            [occluded]
          </text>
        </svg>
      )}
      {type === "graph" && (
        <svg viewBox="0 0 320 180" className="w-full h-full">
          <rect width="320" height="180" fill="#FAF9F5" />
          <line x1="60" y1="20" x2="60" y2="155" stroke="#8C897E" strokeWidth="1" />
          <line x1="30" y1="140" x2="290" y2="140" stroke="#8C897E" strokeWidth="1" />
          <path d="M 60 140 Q 150 140 230 28" fill="none" stroke="#1F1F1D" strokeWidth="2" />
          <line x1="125" y1="148" x2="225" y2="34" stroke="#9E4A3B" strokeWidth="1.5" />
          <circle cx="178" cy="87" r="3.5" fill="#9E4A3B" />
          <text x="188" y="92" fill="#9E4A3B" fontSize="9" fontFamily="monospace">
            x=2, m=4
          </text>
          <text x="236" y="42" fill="#1F1F1D" fontSize="9" fontFamily="monospace">
            y=x²
          </text>
        </svg>
      )}
      {type === "summary" && (
        <svg viewBox="0 0 320 180" className="w-full h-full">
          <rect width="320" height="180" fill="#1E2429" />
          <text x="24" y="38" fill="#F2F2EF" fontSize="12" fontWeight="600" fontFamily="sans-serif">
            When Does a Derivative Exist?
          </text>
          <line x1="24" y1="48" x2="296" y2="48" stroke="#3B454E" strokeWidth="1" />
          <text x="24" y="76" fill="#D5D8DC" fontSize="9.5" fontFamily="sans-serif">
            • Must be continuous at x
          </text>
          <text x="24" y="102" fill="#D5D8DC" fontSize="9.5" fontFamily="sans-serif">
            • Sharp corners / cusps fail
          </text>
          <text x="24" y="128" fill="#D5D8DC" fontSize="9.5" fontFamily="sans-serif">
            • Vertical tangents fail
          </text>
        </svg>
      )}
    </div>
  );
}

// ============================================================================
// Status Badge (Muted, functional, no glowing pills)
// ============================================================================

function StatusLabel({ status }) {
  const styles = {
    success: "text-[#2A6041] bg-[#EDF5F0] border-[#C9E0D2]",
    partial: "text-[#805514] bg-[#FBF4E7] border-[#E8D4AE]",
    unstructured: "text-[#8F3528] bg-[#FAEEEC] border-[#E6C5BF]",
    needs_review: "text-[#805514] bg-[#FBF4E7] border-[#E8D4AE]",
    failed: "text-[#8F3528] bg-[#FAEEEC] border-[#E6C5BF]",
  };
  const labels = {
    success: "success",
    partial: "partial",
    unstructured: "unstructured",
    needs_review: "needs_review",
    failed: "failed",
  };
  return (
    <span
      className={`inline-block px-1.5 py-0.5 text-[11px] font-mono border rounded-[2px] leading-none ${
        styles[status] || styles.partial
      }`}
    >
      {labels[status] || status}
    </span>
  );
}

// Lightweight LaTeX-to-readable-math formatter for preview (no external deps)
function formatLatex(expr) {
  return expr
    .replace(/\\text\{([^}]*)\}/g, "$1")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "($1) / ($2)")
    .replace(/\\lim_\{([^}]*)\}/g, "lim[$1] ")
    .replace(/\\to/g, "→")
    .replace(/\\neq/g, "≠")
    .replace(/\^2/g, "²")
    .replace(/\\,/g, " ")
    .replace(/\\([a-zA-Z]+)/g, "$1")
    .trim();
}

function renderInlineMarkdown(text) {
  const tokens = text.split(/(\*\*[^*]+\*\*|\$[^$]+\$)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-[#1F1F1D]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("$") && token.endsWith("$")) {
      return (
        <span
          key={idx}
          className="font-mono text-[13px] px-1 py-0.2 bg-[#F4F3EF] border border-[#E6E4DC] rounded-[2px] text-[#1F1F1D]"
        >
          {formatLatex(token.slice(1, -1))}
        </span>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function MarkdownPreview({ body }) {
  const blocks = body.split(/\n\n+/);
  return (
    <div className="space-y-3 text-[14px] leading-[1.7] text-[#2A2926]">
      {blocks.map((block, i) => {
        const trimmed = block.trim();
        if (trimmed.startsWith("$$") && trimmed.endsWith("$$")) {
          const math = trimmed.slice(2, -2).trim();
          return (
            <div
              key={i}
              className="my-2 px-4 py-3 bg-[#FAF9F6] border border-[#DCDAD2] border-l-2 border-l-[#2F5D7C] rounded-[2px] font-mono text-[13.5px] text-[#1F1F1D] overflow-x-auto"
            >
              {formatLatex(math)}
            </div>
          );
        }
        const lines = trimmed.split("\n");
        if (lines.every((l) => /^\s*-\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc pl-5 space-y-1">
              {lines.map((l, j) => (
                <li key={j}>{renderInlineMarkdown(l.replace(/^\s*-\s+/, ""))}</li>
              ))}
            </ul>
          );
        }
        if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) {
          return (
            <ol key={i} className="list-decimal pl-5 space-y-1">
              {lines.map((l, j) => (
                <li key={j}>{renderInlineMarkdown(l.replace(/^\s*\d+\.\s+/, ""))}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {renderInlineMarkdown(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

// ============================================================================
// Main Application
// ============================================================================

const NAV_ITEMS = [
  { id: "dashboard", label: "Overview", icon: FolderOpen },
  { id: "new", label: "New Reconstruction", icon: Upload },
  { id: "processing", label: "Processing", icon: Activity },
  { id: "evidence", label: "Evidence Explorer", icon: ImageIcon },
  { id: "knowledge", label: "Knowledge Explorer", icon: GitBranch },
  { id: "notes", label: "Notes Editor", icon: FileText },
  { id: "review", label: "Review", icon: AlertCircle },
];

export default function App() {
  const [activeView, setActiveView] = useState("dashboard");
  const [runs, setRuns] = useState(INITIAL_RUNS);
  const [activeRunId, setActiveRunId] = useState(INITIAL_RUNS[0].id);

  // Evidence Explorer state
  const [selectedFrameId, setSelectedFrameId] = useState(FRAMES[0].frame_id);
  const [evidenceFilter, setEvidenceFilter] = useState("all");

  // Knowledge Explorer state
  const [expandedTopicId, setExpandedTopicId] = useState(KNOWLEDGE_UNITS[2].topic_id);

  // Notes Editor state
  const [sections, setSections] = useState(INITIAL_SECTIONS);
  const [selectedSectionId, setSelectedSectionId] = useState(INITIAL_SECTIONS[0].section_id);
  const [noteStyle, setNoteStyle] = useState("detailed");
  const [editorMode, setEditorMode] = useState("split"); // "edit" | "preview" | "split"

  // Review state
  const [flags, setFlags] = useState(INITIAL_FLAGS);
  const [selectedFlagId, setSelectedFlagId] = useState(INITIAL_FLAGS[0].id);

  // New Reconstruction form state
  const [formTitle, setFormTitle] = useState("");
  const [formSubject, setFormSubject] = useState("Mathematics");
  const [formStyle, setFormStyle] = useState("detailed");
  const [formVlm, setFormVlm] = useState("LFM2.5-VL-3B (4-bit)");
  const [selectedFrameFiles, setSelectedFrameFiles] = useState([]);
  const [selectedTranscriptFile, setSelectedTranscriptFile] = useState(null);
  const [uploadNotice, setUploadNotice] = useState("");

  // Processing state
  const [replayingStage, setReplayingStage] = useState(null);
  const [pipelineStages, setPipelineStages] = useState(PIPELINE_STAGES);

  // Hidden file input refs
  const frameInputRef = React.useRef(null);
  const transcriptInputRef = React.useRef(null);

  const activeRun = runs.find((r) => r.id === activeRunId) || runs[0];
  const unresolvedCount = flags.filter((f) => !f.resolved).length;

  const selectedFrame = useMemo(
    () => FRAMES.find((f) => f.frame_id === selectedFrameId) || FRAMES[0],
    [selectedFrameId]
  );

  const filteredFrames = useMemo(() => {
    if (evidenceFilter === "all") return FRAMES;
    if (evidenceFilter === "flagged") {
      return FRAMES.filter(
        (f) => f.processing_status === "partial" || f.processing_status === "unstructured"
      );
    }
    return FRAMES.filter((f) => f.content_type === evidenceFilter);
  }, [evidenceFilter]);

  const linkedSegmentsForFrame = useMemo(() => {
    const edges = ALIGNMENTS.filter((a) => a.frame_id === selectedFrame.frame_id);
    return edges.map((edge) => ({
      edge,
      segment: SEGMENTS.find((s) => s.segment_id === edge.segment_id),
    }));
  }, [selectedFrame]);

  const selectedSection = useMemo(
    () => sections.find((s) => s.section_id === selectedSectionId) || sections[0],
    [sections, selectedSectionId]
  );

  const fullMarkdown = useMemo(() => {
    return (
      `# ${activeRun.title}\n\n` +
      sections
        .map(
          (s) =>
            `## ${s.heading}\n\n${s.body}\n\n<!-- sources: frames=[${s.source_frame_ids.join(
              ", "
            )}] segments=[${s.source_segment_ids.join(", ")}] -->`
        )
        .join("\n\n")
    );
  }, [activeRun.title, sections]);

  const downloadFile = (filename, content, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMarkdown = () => {
    downloadFile(`${activeRun.id}_notes.md`, fullMarkdown, "text/markdown");
  };

  const handleExportJSON = () => {
    const payload = {
      schema_version: "1.0.0",
      run_id: activeRun.id,
      title: activeRun.title,
      note_style: noteStyle,
      frames: FRAMES,
      segments: SEGMENTS,
      alignments: ALIGNMENTS,
      knowledge_units: KNOWLEDGE_UNITS,
      sections,
      verification_flags: flags,
    };
    downloadFile(
      `${activeRun.id}_reconstructed_note.json`,
      JSON.stringify(payload, null, 2),
      "application/json"
    );
  };

  const handleToggleFlagResolved = (flagId) => {
    setFlags((prev) =>
      prev.map((f) => (f.id === flagId ? { ...f, resolved: !f.resolved } : f))
    );
  };

  const handleSectionBodyChange = (newBody) => {
    setSections((prev) =>
      prev.map((s) => (s.section_id === selectedSection.section_id ? { ...s, body: newBody } : s))
    );
  };

  const handleJumpToEvidence = (frameId) => {
    setSelectedFrameId(frameId);
    setActiveView("evidence");
  };

  const handleStartReconstruction = (e) => {
    e.preventDefault();
    const newId = `run_${new Date().toISOString().slice(0, 10).replace(/-/g, "")}_${String(
      runs.length + 1
    ).padStart(2, "0")}`;
    const newRun = {
      id: newId,
      title: formTitle.trim() || "Untitled Reconstruction Run",
      subject: formSubject.trim() || "General",
      duration: "00:00",
      framesCount: selectedFrameFiles.length || 6,
      segmentsCount: selectedTranscriptFile ? 12 : 7,
      status: "partial",
      updatedAt: new Date().toISOString().slice(0, 16).replace("T", " "),
      noteStyle: formStyle,
      flaggedCount: 0,
    };
    setRuns((prev) => [newRun, ...prev]);
    setActiveRunId(newId);
    setNoteStyle(formStyle);
    setUploadNotice(
      `Created ${newId}${
        selectedFrameFiles.length ? ` with ${selectedFrameFiles.length} frame file(s)` : ""
      }${selectedTranscriptFile ? ` and ${selectedTranscriptFile.name}` : ""}. Pipeline queued.`
    );
    setFormTitle("");
    setSelectedFrameFiles([]);
    setSelectedTranscriptFile(null);
    setActiveView("processing");
  };

  const handleSimulateRerun = (key) => {
    setReplayingStage(key);
    setPipelineStages((prev) =>
      prev.map((s) => (s.key === key ? { ...s, status: "partial" } : s))
    );
    setTimeout(() => {
      setPipelineStages((prev) =>
        prev.map((s) =>
          s.key === key
            ? {
                ...s,
                status: s.key === "verification" ? "needs_review" : "success",
                summary: `${s.summary.split(" [re-run")[0]} [re-run complete]`,
              }
            : s
        )
      );
      setReplayingStage(null);
    }, 700);
  };

  const handleAddSection = () => {
    const nextNum = sections.length + 1;
    const newSection = {
      section_id: `sec_${String(nextNum).padStart(2, "0")}`,
      heading: `${nextNum}. New Section`,
      body: "Add reconstructed notes here.",
      source_frame_ids: [],
      source_segment_ids: [],
      topic_ids: [],
    };
    setSections((prev) => [...prev, newSection]);
    setSelectedSectionId(newSection.section_id);
  };

  const handleResetSections = () => {
    setSections(INITIAL_SECTIONS);
    setSelectedSectionId(INITIAL_SECTIONS[0].section_id);
  };

  return (
    <div className="min-h-screen flex bg-[#F7F6F3] text-[#1F1F1D] font-sans antialiased">
      {/* Compact Left Sidebar */}
      <aside className="w-[228px] shrink-0 bg-[#F1F0EC] border-r border-[#DCDAD2] flex flex-col justify-between sticky top-0 h-screen">
        <div>
          <div className="px-4 py-4 border-b border-[#DCDAD2]">
            <div className="text-[12px] font-semibold tracking-tight text-[#1F1F1D] leading-snug">
              Note Reconstruction
            </div>
            <div className="text-[11px] font-mono text-[#6B6962] mt-0.5">
              MVP v1.0 · schema 1.0.0
            </div>
          </div>

          <nav className="py-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id)}
                  className={`w-full flex items-center justify-between px-4 py-2 text-[13px] transition-colors text-left ${
                    isActive
                      ? "bg-[#E7E5DF] text-[#1F1F1D] font-medium border-l-2 border-[#2F5D7C] pl-[14px]"
                      : "text-[#4E4C46] hover:bg-[#EAE8E2] hover:text-[#1F1F1D]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </span>
                  {item.id === "review" && unresolvedCount > 0 && (
                    <span className="text-[10px] font-mono text-[#805514] bg-[#FBF4E7] border border-[#E8D4AE] px-1.5 py-0.5 rounded-[2px]">
                      {unresolvedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Active Workspace Context */}
        <div className="p-4 border-t border-[#DCDAD2] text-[11px] space-y-1.5 text-[#5D5B54]">
          <div className="font-mono text-[#6B6962] uppercase tracking-wider text-[10px]">
            Active Run
          </div>
          <div className="font-mono text-[#1F1F1D] truncate" title={activeRun.id}>
            {activeRun.id}
          </div>
          <div className="truncate text-[#4E4C46]" title={activeRun.title}>
            {activeRun.title}
          </div>
          <div className="pt-1 flex items-center gap-1.5">
            <StatusLabel status={activeRun.status} />
            <span className="font-mono text-[10px] text-[#6B6962]">{activeRun.duration}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar */}
        <header className="h-[48px] shrink-0 bg-[#FFFFFF] border-b border-[#DCDAD2] px-6 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-[13px] font-medium text-[#1F1F1D] truncate">
              {NAV_ITEMS.find((n) => n.id === activeView)?.label}
            </span>
            <span className="text-[#C8C6BE]">/</span>
            <span className="text-[12px] font-mono text-[#6B6962] truncate">
              {activeRun.id}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] text-[#3D3C38] bg-[#FFFFFF] border border-[#CFCDC4] rounded-[3px] hover:bg-[#F4F3EF] transition-colors"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
              Markdown
            </button>
            <button
              onClick={handleExportJSON}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] text-[#3D3C38] bg-[#FFFFFF] border border-[#CFCDC4] rounded-[3px] hover:bg-[#F4F3EF] transition-colors"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
              JSON
            </button>
          </div>
        </header>

        {/* Screen Body */}
        <div className="flex-1 min-w-0 overflow-auto">
          {/* ---------------------------------------------------------------
              1. DASHBOARD / OVERVIEW
          --------------------------------------------------------------- */}
          {activeView === "dashboard" && (
            <div className="max-w-5xl mx-auto px-6 py-6 space-y-6">
              <div className="flex items-end justify-between border-b border-[#DCDAD2] pb-4">
                <div>
                  <h1 className="text-[18px] font-semibold tracking-tight text-[#1F1F1D]">
                    Project Overview
                  </h1>
                  <p className="text-[13px] text-[#5D5B54] mt-1">
                    Standalone multimodal reconstruction runs stored in{" "}
                    <span className="font-mono text-[12px]">data/intermediate/</span>.
                  </p>
                </div>
                <button
                  onClick={() => setActiveView("new")}
                  className="px-3 py-1.5 text-[12px] font-medium bg-[#2F5D7C] text-white rounded-[3px] hover:bg-[#264C66] transition-colors"
                >
                  New Reconstruction
                </button>
              </div>

              {/* Runs Table */}
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#6B6962] mb-2">
                  Recent Runs
                </div>
                <div className="bg-[#FFFFFF] border border-[#DCDAD2] rounded-[3px] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-[#DCDAD2] bg-[#FAF9F6] text-[11px] font-mono uppercase text-[#6B6962]">
                        <th className="py-2.5 px-4 font-medium">Run ID</th>
                        <th className="py-2.5 px-4 font-medium">Title &amp; Subject</th>
                        <th className="py-2.5 px-4 font-medium">Inputs</th>
                        <th className="py-2.5 px-4 font-medium">Style</th>
                        <th className="py-2.5 px-4 font-medium">Status</th>
                        <th className="py-2.5 px-4 font-medium text-right">Updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {runs.map((run) => {
                        const selected = run.id === activeRunId;
                        return (
                          <tr
                            key={run.id}
                            onClick={() => setActiveRunId(run.id)}
                            className={`border-b last:border-b-0 border-[#ECEAE4] cursor-pointer transition-colors ${
                              selected ? "bg-[#F3F6F8]" : "hover:bg-[#FAF9F6]"
                            }`}
                          >
                            <td className="py-3 px-4 font-mono text-[12px] text-[#2F5D7C] whitespace-nowrap">
                              {run.id}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-[#1F1F1D]">{run.title}</div>
                              <div className="text-[12px] text-[#6B6962]">{run.subject}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-[12px] text-[#4E4C46] whitespace-nowrap">
                              {run.framesCount} frames · {run.segmentsCount} seg
                            </td>
                            <td className="py-3 px-4 font-mono text-[12px] text-[#4E4C46]">
                              {run.noteStyle}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <StatusLabel status={run.status} />
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-[#6B6962] text-right whitespace-nowrap">
                              {run.updatedAt}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Quick Workspace Links (Flat hairline list, not cards) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <div className="border-t border-[#DCDAD2] pt-3">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#6B6962] mb-2">
                    Active Run Summary
                  </div>
                  <dl className="divide-y divide-[#E7E5DE] text-[13px]">
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#5D5B54]">Visual evidence parsed</dt>
                      <dd className="font-mono text-[#1F1F1D]">4 success, 1 partial, 1 unstructured</dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#5D5B54]">Alignment heuristic</dt>
                      <dd className="font-mono text-[#1F1F1D]">C = 0.4T + 0.4S + 0.2O</dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#5D5B54]">Knowledge units built</dt>
                      <dd className="font-mono text-[#1F1F1D]">4 topics (00:10.2 – 02:18.0)</dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#5D5B54]">Unresolved verification flags</dt>
                      <dd className="font-mono text-[#805514]">
                        <button
                          onClick={() => setActiveView("review")}
                          className="hover:underline"
                        >
                          {unresolvedCount} requiring review
                        </button>
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="border-t border-[#DCDAD2] pt-3">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#6B6962] mb-2">
                    Environment &amp; Model Config
                  </div>
                  <dl className="divide-y divide-[#E7E5DE] text-[13px]">
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#5D5B54]">VLM adapter</dt>
                      <dd className="font-mono text-[#1F1F1D]">LFM2.5-VL-3B (4-bit)</dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#5D5B54]">VRAM budget</dt>
                      <dd className="font-mono text-[#1F1F1D]">6.0 GB (RTX 2060 Max-Q)</dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#5D5B54]">Execution mode</dt>
                      <dd className="font-mono text-[#1F1F1D]">Sequential, atomic JSON</dd>
                    </div>
                    <div className="py-2 flex justify-between">
                      <dt className="text-[#5D5B54]">Thesis pipeline link</dt>
                      <dd className="font-mono text-[#6B6962]">Decoupled (standalone MVP)</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              2. NEW RECONSTRUCTION (File Ingestion Workspace)
          --------------------------------------------------------------- */}
          {activeView === "new" && (
            <form
              onSubmit={handleStartReconstruction}
              className="max-w-4xl mx-auto px-6 py-6 space-y-6"
            >
              <div className="border-b border-[#DCDAD2] pb-4">
                <h1 className="text-[18px] font-semibold tracking-tight text-[#1F1F1D]">
                  New Reconstruction
                </h1>
                <p className="text-[13px] text-[#5D5B54] mt-1">
                  Provide pre-extracted keyframes and a timestamped transcript. No video decoding or
                  audio transcription is performed by this module.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Keyframes Input */}
                <div className="bg-[#FFFFFF] border border-[#DCDAD2] rounded-[3px] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-semibold text-[#1F1F1D]">
                      1. Keyframes Directory or ZIP
                    </label>
                    <span className="text-[11px] font-mono text-[#6B6962]">PNG / JPG / WEBP</span>
                  </div>
                  <input
                    ref={frameInputRef}
                    type="file"
                    multiple
                    accept=".png,.jpg,.jpeg,.webp,.zip"
                    onChange={(e) => setSelectedFrameFiles(Array.from(e.target.files || []))}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => frameInputRef.current?.click()}
                    className="w-full border border-dashed border-[#C8C6BE] bg-[#FAF9F6] hover:bg-[#F3F2ED] rounded-[3px] px-4 py-6 text-center transition-colors"
                  >
                    <Upload className="w-4 h-4 mx-auto text-[#6B6962] mb-1.5" strokeWidth={1.75} />
                    <div className="text-[12px] text-[#3D3C38]">
                      {selectedFrameFiles.length > 0
                        ? `${selectedFrameFiles.length} file(s) selected`
                        : "Select frame images or a ZIP archive"}
                    </div>
                    <div className="text-[11px] font-mono text-[#6B6962] mt-1 truncate">
                      {selectedFrameFiles.length > 0
                        ? selectedFrameFiles.map((f) => f.name).join(", ")
                        : "frame_000001_00-00-12-500.png"}
                    </div>
                  </button>
                  <div className="text-[11px] text-[#5D5B54]">
                    Original images are preserved for evidence inspection and verification.
                  </div>
                </div>

                {/* Transcript Input */}
                <div className="bg-[#FFFFFF] border border-[#DCDAD2] rounded-[3px] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-semibold text-[#1F1F1D]">
                      2. Timestamped Transcript
                    </label>
                    <span className="text-[11px] font-mono text-[#6B6962]">JSON / SRT / VTT</span>
                  </div>
                  <input
                    ref={transcriptInputRef}
                    type="file"
                    accept=".json,.srt,.vtt,.txt"
                    onChange={(e) => setSelectedTranscriptFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => transcriptInputRef.current?.click()}
                    className="w-full border border-dashed border-[#C8C6BE] bg-[#FAF9F6] hover:bg-[#F3F2ED] rounded-[3px] px-4 py-6 text-center transition-colors"
                  >
                    <AlignLeft className="w-4 h-4 mx-auto text-[#6B6962] mb-1.5" strokeWidth={1.75} />
                    <div className="text-[12px] text-[#3D3C38]">
                      {selectedTranscriptFile
                        ? selectedTranscriptFile.name
                        : "Select pre-generated transcript file"}
                    </div>
                    <div className="text-[11px] font-mono text-[#6B6962] mt-1">
                      segments[].start / end / text
                    </div>
                  </button>
                  <div className="text-[11px] text-[#5D5B54]">
                    Malformed timestamps (end &lt; start) are rejected at Stage 01 ingestion.
                  </div>
                </div>
              </div>

              {/* Metadata & Config */}
              <div className="bg-[#FFFFFF] border border-[#DCDAD2] rounded-[3px] p-5 space-y-4">
                <div className="text-[12px] font-semibold text-[#1F1F1D]">
                  3. Metadata &amp; Run Configuration
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-[12px] text-[#4E4C46]">Lecture Title</span>
                    <input
                      type="text"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="e.g., Introduction to Derivatives"
                      className="w-full px-3 py-1.5 text-[13px] bg-[#FAF9F6] border border-[#CFCDC4] rounded-[3px] focus:outline-none focus:border-[#2F5D7C]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[12px] text-[#4E4C46]">Subject / Domain</span>
                    <input
                      type="text"
                      value={formSubject}
                      onChange={(e) => setFormSubject(e.target.value)}
                      className="w-full px-3 py-1.5 text-[13px] bg-[#FAF9F6] border border-[#CFCDC4] rounded-[3px] focus:outline-none focus:border-[#2F5D7C]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[12px] text-[#4E4C46]">Note Style</span>
                    <select
                      value={formStyle}
                      onChange={(e) => setFormStyle(e.target.value)}
                      className="w-full px-3 py-1.5 text-[13px] bg-[#FAF9F6] border border-[#CFCDC4] rounded-[3px] focus:outline-none focus:border-[#2F5D7C]"
                    >
                      <option value="concise">concise</option>
                      <option value="standard">standard</option>
                      <option value="detailed">detailed (default)</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[12px] text-[#4E4C46]">VLM Adapter</span>
                    <select
                      value={formVlm}
                      onChange={(e) => setFormVlm(e.target.value)}
                      className="w-full px-3 py-1.5 text-[13px] font-mono bg-[#FAF9F6] border border-[#CFCDC4] rounded-[3px] focus:outline-none focus:border-[#2F5D7C]"
                    >
                      <option>LFM2.5-VL-3B (4-bit)</option>
                      <option>LFM2.5-VL-1.6B</option>
                      <option>MockAdapter (Phase 0 testing)</option>
                    </select>
                  </label>
                </div>
                <div className="pt-2 border-t border-[#ECEAE4] flex items-center justify-between">
                  <span className="text-[11px] font-mono text-[#6B6962]">
                    Optional manifest: frames_manifest.json
                  </span>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium bg-[#2F5D7C] text-white rounded-[3px] hover:bg-[#264C66] transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Validate &amp; Start Pipeline
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* ---------------------------------------------------------------
              3. PROCESSING PIPELINE
          --------------------------------------------------------------- */}
          {activeView === "processing" && (
            <div className="max-w-5xl mx-auto px-6 py-6 space-y-5">
              <div className="flex items-end justify-between border-b border-[#DCDAD2] pb-4">
                <div>
                  <h1 className="text-[18px] font-semibold tracking-tight text-[#1F1F1D]">
                    Pipeline Execution
                  </h1>
                  <p className="text-[13px] text-[#5D5B54] mt-1">
                    Each stage writes atomically to{" "}
                    <span className="font-mono text-[12px]">
                      data/intermediate/{activeRun.id}/
                    </span>{" "}
                    so failed stages can be re-run without repeating prior work.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-[#6B6962]">
                  Total runtime: 83.4s
                </span>
              </div>

              {uploadNotice && (
                <div className="px-3.5 py-2 bg-[#F3F6F8] border border-[#C6D5DF] rounded-[3px] text-[12px] text-[#264C66] flex items-center justify-between">
                  <span>{uploadNotice}</span>
                  <button onClick={() => setUploadNotice("")} className="text-[#4E4C46]">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="bg-[#FFFFFF] border border-[#DCDAD2] rounded-[3px] divide-y divide-[#E7E5DE]">
                {pipelineStages.map((stage) => {
                  const isReplaying = replayingStage === stage.key;
                  return (
                    <div
                      key={stage.key}
                      className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="font-mono text-[11px] text-[#6B6962] w-6 shrink-0 pt-0.5">
                          {String(stage.step).padStart(2, "0")}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-[13px] font-medium text-[#1F1F1D]">
                              {stage.name}
                            </span>
                            <StatusLabel status={isReplaying ? "partial" : stage.status} />
                          </div>
                          <p className="text-[12px] text-[#5D5B54] mt-1">{stage.summary}</p>
                          <div className="flex items-center gap-4 mt-1.5 text-[11px] font-mono text-[#6B6962]">
                            <span>{stage.file}</span>
                            <span>{stage.duration}</span>
                            <span>VRAM: {stage.vram}</span>
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleSimulateRerun(stage.key)}
                        className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-[#4E4C46] border border-[#CFCDC4] rounded-[2px] hover:bg-[#F4F3EF] transition-colors self-start"
                        title={`--force-stage ${stage.key}`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        {isReplaying ? "running..." : "re-run"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              4. EVIDENCE EXPLORER (Split image & transcript inspector)
          --------------------------------------------------------------- */}
          {activeView === "evidence" && (
            <div className="h-[calc(100vh-48px)] flex flex-col lg:flex-row">
              {/* Left: Frame List */}
              <div className="w-full lg:w-[290px] shrink-0 border-r border-[#DCDAD2] bg-[#FAF9F6] flex flex-col min-h-0">
                <div className="p-3 border-b border-[#DCDAD2] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#6B6962]">
                    Keyframes ({filteredFrames.length})
                  </span>
                  <select
                    value={evidenceFilter}
                    onChange={(e) => setEvidenceFilter(e.target.value)}
                    className="text-[11px] font-mono bg-[#FFFFFF] border border-[#CFCDC4] rounded-[2px] px-1.5 py-0.5 focus:outline-none"
                  >
                    <option value="all">all</option>
                    <option value="flagged">flagged only</option>
                    <option value="mathematical_equation">equations</option>
                    <option value="derivation">derivations</option>
                    <option value="diagram">diagrams</option>
                  </select>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-[#E7E5DE]">
                  {filteredFrames.map((frame) => {
                    const isSelected = frame.frame_id === selectedFrame.frame_id;
                    return (
                      <button
                        key={frame.frame_id}
                        onClick={() => setSelectedFrameId(frame.frame_id)}
                        className={`w-full text-left p-3 flex gap-3 transition-colors ${
                          isSelected
                            ? "bg-[#EBF0F4] border-l-2 border-[#2F5D7C] pl-[10px]"
                            : "hover:bg-[#F1F0EC]"
                        }`}
                      >
                        <div className="w-20 shrink-0">
                          <FrameThumbnail type={frame.sketchType} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] text-[#1F1F1D] font-medium">
                              {frame.tsLabel}
                            </span>
                            <StatusLabel status={frame.processing_status} />
                          </div>
                          <div className="font-mono text-[10px] text-[#6B6962] truncate">
                            {frame.frame_id}
                          </div>
                          <div className="text-[11px] text-[#4E4C46] truncate">
                            {frame.content_type}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Frame Detail & Linked Transcript */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-[#F7F6F3]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCDAD2] pb-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-mono text-[14px] font-semibold text-[#1F1F1D]">
                        {selectedFrame.frame_id}
                      </h2>
                      <StatusLabel status={selectedFrame.processing_status} />
                      <span className="font-mono text-[12px] text-[#6B6962]">
                        @{selectedFrame.tsLabel}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-[#6B6962] mt-0.5">
                      {selectedFrame.filename} · retry_count={selectedFrame.retry_count}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  {/* Visual Evidence */}
                  <div className="space-y-4">
                    <FrameThumbnail type={selectedFrame.sketchType} />

                    {selectedFrame.warnings && selectedFrame.warnings.length > 0 && (
                      <div className="px-3 py-2 bg-[#FBF4E7] border border-[#E8D4AE] rounded-[3px] text-[12px] text-[#805514]">
                        {selectedFrame.warnings.map((w, i) => (
                          <div key={i}>{w}</div>
                        ))}
                      </div>
                    )}

                    <div className="bg-[#FFFFFF] border border-[#DCDAD2] rounded-[3px] p-4 space-y-3 text-[13px]">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[#6B6962]">
                        Extracted Visual Evidence
                      </div>
                      {selectedFrame.processing_status === "unstructured" ? (
                        <div className="space-y-2">
                          <div className="text-[12px] text-[#8F3528]">
                            Structured JSON failed after retry. Raw model output preserved verbatim:
                          </div>
                          <pre className="p-3 bg-[#FAF9F6] border border-[#DCDAD2] rounded-[2px] font-mono text-[11px] text-[#3D3C38] whitespace-pre-wrap">
                            {selectedFrame.raw_response}
                          </pre>
                        </div>
                      ) : (
                        <>
                          {selectedFrame.description && (
                            <p className="text-[#2E2D2A] leading-relaxed">
                              {selectedFrame.description}
                            </p>
                          )}
                          {selectedFrame.equations.length > 0 && (
                            <div>
                              <div className="text-[11px] font-mono text-[#6B6962] mb-1">
                                Equations
                              </div>
                              {selectedFrame.equations.map((eq, i) => (
                                <div
                                  key={i}
                                  className="px-2.5 py-1.5 bg-[#FAF9F6] border border-[#E2E0D8] rounded-[2px] font-mono text-[12px] text-[#1F1F1D]"
                                >
                                  {eq}
                                </div>
                              ))}
                            </div>
                          )}
                          {selectedFrame.visible_text.length > 0 && (
                            <div>
                              <div className="text-[11px] font-mono text-[#6B6962] mb-1">
                                Visible Text
                              </div>
                              <ul className="list-disc pl-4 space-y-0.5 text-[12px] text-[#3D3C38]">
                                {selectedFrame.visible_text.map((t, i) => (
                                  <li key={i}>{t}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {selectedFrame.concepts.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {selectedFrame.concepts.map((c) => (
                                <span
                                  key={c}
                                  className="px-2 py-0.5 text-[11px] font-mono bg-[#F1F0EC] text-[#4E4C46] rounded-[2px]"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Aligned Transcript Segments */}
                  <div className="space-y-3">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#6B6962]">
                      Aligned Transcript Segments ({linkedSegmentsForFrame.length})
                    </div>
                    {linkedSegmentsForFrame.map(({ edge, segment }) => (
                      <div
                        key={edge.id}
                        className="bg-[#FFFFFF] border border-[#DCDAD2] rounded-[3px] p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="text-[#2F5D7C] font-medium">
                            {segment.segment_id} · {segment.tsLabel}
                          </span>
                          <span className="text-[#1F1F1D]">C = {edge.C.toFixed(2)}</span>
                        </div>
                        <p className="text-[13px] text-[#2A2926] leading-relaxed">
                          &ldquo;{segment.text}&rdquo;
                        </p>
                        <div className="pt-2 border-t border-[#ECEAE4] flex items-center gap-4 text-[11px] font-mono text-[#6B6962]">
                          <span>T={edge.T.toFixed(2)}</span>
                          <span>S={edge.S.toFixed(2)}</span>
                          <span>O={edge.O.toFixed(2)}</span>
                          <span className="ml-auto">{segment.content_type}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              5. KNOWLEDGE EXPLORER (Structured hierarchy)
          --------------------------------------------------------------- */}
          {activeView === "knowledge" && (
            <div className="max-w-5xl mx-auto px-6 py-6 space-y-5">
              <div className="border-b border-[#DCDAD2] pb-4">
                <h1 className="text-[18px] font-semibold tracking-tight text-[#1F1F1D]">
                  Knowledge Explorer
                </h1>
                <p className="text-[13px] text-[#5D5B54] mt-1">
                  Unified multimodal topics from{" "}
                  <span className="font-mono text-[12px]">05_knowledge_units.json</span> preserving
                  chronological sequence and modality coverage.
                </p>
              </div>

              <div className="bg-[#FFFFFF] border border-[#DCDAD2] rounded-[3px] divide-y divide-[#E7E5DE]">
                {KNOWLEDGE_UNITS.map((unit) => {
                  const isOpen = expandedTopicId === unit.topic_id;
                  return (
                    <div key={unit.topic_id}>
                      <button
                        onClick={() =>
                          setExpandedTopicId(isOpen ? null : unit.topic_id)
                        }
                        className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-[#FAF9F6] text-left transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4 text-[#6B6962] shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[#6B6962] shrink-0" />
                          )}
                          <span className="text-[13px] font-medium text-[#1F1F1D] truncate">
                            {unit.title}
                          </span>
                          <StatusLabel status={unit.status} />
                        </div>
                        <div className="flex items-center gap-4 shrink-0 text-[11px] font-mono text-[#6B6962]">
                          <span>
                            {unit.start} – {unit.end}
                          </span>
                          <span>conf: {unit.confidence.toFixed(2)}</span>
                        </div>
                      </button>

                      {isOpen && (
                        <div className="px-10 pb-4 pt-1 bg-[#FAF9F6] border-t border-[#ECEAE4] space-y-3 text-[13px]">
                          {unit.missing_modality_note && (
                            <div className="px-3 py-1.5 bg-[#FBF4E7] border border-[#E8D4AE] rounded-[2px] text-[12px] text-[#805514]">
                              {unit.missing_modality_note}
                            </div>
                          )}

                          {unit.equations.length > 0 && (
                            <div>
                              <div className="text-[11px] font-mono text-[#6B6962] mb-1">
                                Key Equations
                              </div>
                              {unit.equations.map((eq, i) => (
                                <div
                                  key={i}
                                  className="px-3 py-1.5 bg-[#FFFFFF] border border-[#DCDAD2] rounded-[2px] font-mono text-[12px] text-[#1F1F1D]"
                                >
                                  {eq}
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                            <div>
                              <div className="text-[11px] font-mono text-[#6B6962] mb-1">
                                Visual References
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {unit.frame_refs.map((fid) => (
                                  <button
                                    key={fid}
                                    onClick={() => handleJumpToEvidence(fid)}
                                    className="px-2 py-0.5 font-mono text-[11px] bg-[#FFFFFF] border border-[#CFCDC4] text-[#2F5D7C] rounded-[2px] hover:bg-[#EBF0F4]"
                                  >
                                    {fid}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px] font-mono text-[#6B6962] mb-1">
                                Transcript References
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {unit.segment_refs.map((sid) => (
                                  <span
                                    key={sid}
                                    className="px-2 py-0.5 font-mono text-[11px] bg-[#F1F0EC] text-[#4E4C46] rounded-[2px]"
                                  >
                                    {sid}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {unit.concepts.map((c) => (
                              <span
                                key={c}
                                className="text-[11px] font-mono text-[#5D5B54] before:content-['#'] before:opacity-40"
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              6. NOTES EDITOR (Document-first writing environment)
          --------------------------------------------------------------- */}
          {activeView === "notes" && (
            <div className="h-[calc(100vh-48px)] flex flex-col">
              {/* Toolbar */}
              <div className="h-[40px] shrink-0 bg-[#FAF9F6] border-b border-[#DCDAD2] px-6 flex items-center justify-between text-[12px]">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-[#6B6962]">Style:</span>
                  <select
                    value={noteStyle}
                    onChange={(e) => setNoteStyle(e.target.value)}
                    className="font-mono text-[11px] bg-[#FFFFFF] border border-[#CFCDC4] rounded-[2px] px-1.5 py-0.5"
                  >
                    <option value="concise">concise</option>
                    <option value="standard">standard</option>
                    <option value="detailed">detailed</option>
                  </select>
                </div>
                <div className="flex items-center border border-[#CFCDC4] rounded-[2px] overflow-hidden text-[11px] font-mono">
                  {["edit", "split", "preview"].map((m) => (
                    <button
                      key={m}
                      onClick={() => setEditorMode(m)}
                      className={`px-2.5 py-0.5 transition-colors ${
                        editorMode === m
                          ? "bg-[#2F5D7C] text-white"
                          : "bg-[#FFFFFF] text-[#4E4C46] hover:bg-[#F1F0EC]"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-h-0 flex">
                {/* Outline Sidebar */}
                <div className="hidden md:block w-[220px] shrink-0 border-r border-[#DCDAD2] bg-[#FAF9F6] p-3 overflow-y-auto space-y-1">
                  <div className="flex items-center justify-between px-2 mb-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#6B6962]">
                      Outline
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={handleAddSection}
                        className="text-[10px] font-mono px-1.5 py-0.5 border border-[#CFCDC4] rounded-[2px] text-[#2F5D7C] hover:bg-[#EBF0F4]"
                        title="Add section"
                      >
                        + Add
                      </button>
                      <button
                        onClick={handleResetSections}
                        className="text-[10px] font-mono px-1.5 py-0.5 border border-[#CFCDC4] rounded-[2px] text-[#5D5B54] hover:bg-[#EFECE6]"
                        title="Reset sections"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                  {sections.map((s) => (
                    <button
                      key={s.section_id}
                      onClick={() => setSelectedSectionId(s.section_id)}
                      className={`w-full text-left px-2 py-1.5 rounded-[2px] text-[12px] leading-snug transition-colors ${
                        s.section_id === selectedSection.section_id
                          ? "bg-[#E7E5DF] text-[#1F1F1D] font-medium"
                          : "text-[#4E4C46] hover:bg-[#EFECE6]"
                      }`}
                    >
                      {s.heading}
                    </button>
                  ))}
                </div>

                {/* Editor / Preview Pane */}
                <div className="flex-1 min-w-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#DCDAD2]">
                  {editorMode !== "preview" && (
                    <div
                      className={`flex flex-col min-h-0 bg-[#FFFFFF] ${
                        editorMode === "edit" ? "lg:col-span-2" : ""
                      }`}
                    >
                      <div className="px-5 py-2.5 border-b border-[#ECEAE4] flex items-center justify-between">
                        <span className="font-mono text-[11px] text-[#6B6962]">
                          {selectedSection.section_id} · Markdown source
                        </span>
                        <div className="flex items-center gap-1.5">
                          {selectedSection.source_frame_ids.map((fid) => (
                            <button
                              key={fid}
                              onClick={() => handleJumpToEvidence(fid)}
                              className="font-mono text-[10px] px-1.5 py-0.5 bg-[#F1F0EC] text-[#2F5D7C] rounded-[2px] hover:bg-[#E3EBF1]"
                            >
                              {fid}
                            </button>
                          ))}
                        </div>
                      </div>
                      <textarea
                        value={selectedSection.body}
                        onChange={(e) => handleSectionBodyChange(e.target.value)}
                        className="flex-1 w-full p-5 font-mono text-[13px] leading-relaxed text-[#1F1F1D] bg-[#FFFFFF] resize-none focus:outline-none"
                      />
                    </div>
                  )}

                  {editorMode !== "edit" && (
                    <div
                      className={`overflow-y-auto p-8 bg-[#FFFFFF] ${
                        editorMode === "preview" ? "lg:col-span-2" : ""
                      }`}
                    >
                      <article className="max-w-2xl mx-auto space-y-6">
                        <header className="border-b border-[#DCDAD2] pb-3">
                          <h1 className="text-[22px] font-semibold tracking-tight text-[#1F1F1D]">
                            {activeRun.title}
                          </h1>
                          <div className="text-[12px] font-mono text-[#6B6962] mt-1">
                            {activeRun.subject} · style={noteStyle}
                          </div>
                        </header>
                        {sections.map((s) => (
                          <section
                            key={s.section_id}
                            className={`space-y-2.5 ${
                              s.section_id === selectedSection.section_id
                                ? "border-l-2 border-[#2F5D7C] pl-4 -ml-4"
                                : ""
                            }`}
                          >
                            <h2 className="text-[16px] font-semibold text-[#1F1F1D]">
                              {s.heading}
                            </h2>
                            <MarkdownPreview body={s.body} />
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <span className="text-[10px] font-mono text-[#6B6962]">
                                Sources:
                              </span>
                              {s.source_frame_ids.map((fid) => (
                                <button
                                  key={fid}
                                  onClick={() => handleJumpToEvidence(fid)}
                                  className="text-[10px] font-mono text-[#2F5D7C] hover:underline"
                                >
                                  [{fid}]
                                </button>
                              ))}
                              {s.source_segment_ids.map((sid) => (
                                <span
                                  key={sid}
                                  className="text-[10px] font-mono text-[#6B6962]"
                                >
                                  [{sid}]
                                </span>
                              ))}
                            </div>
                          </section>
                        ))}
                      </article>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------
              7. REVIEW (Verification flags & evidence comparison)
          --------------------------------------------------------------- */}
          {activeView === "review" && (
            <div className="max-w-5xl mx-auto px-6 py-6 space-y-5">
              <div className="border-b border-[#DCDAD2] pb-4 flex items-end justify-between">
                <div>
                  <h1 className="text-[18px] font-semibold tracking-tight text-[#1F1F1D]">
                    Verification &amp; Review Queue
                  </h1>
                  <p className="text-[13px] text-[#5D5B54] mt-1">
                    Audit flagged sections where visual extraction was incomplete, occluded, or
                    relied on unstructured fallback output.
                  </p>
                </div>
                <span className="font-mono text-[12px] text-[#5D5B54]">
                  {unresolvedCount} open / {flags.length} total
                </span>
              </div>

              <div className="bg-[#FFFFFF] border border-[#DCDAD2] rounded-[3px] divide-y divide-[#E7E5DE]">
                {flags.map((flag) => (
                  <div
                    key={flag.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                      flag.resolved ? "opacity-60" : ""
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[11px] font-medium text-[#1F1F1D]">
                          {flag.issue_type}
                        </span>
                        <StatusLabel
                          status={flag.severity === "warning" ? "needs_review" : "partial"}
                        />
                        <span className="font-mono text-[11px] text-[#6B6962]">
                          section: {flag.section_id}
                        </span>
                        {flag.resolved && (
                          <span className="font-mono text-[10px] text-[#2A6041]">
                            [resolved]
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] text-[#2E2D2A] leading-relaxed">
                        {flag.message}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        {flag.evidence_refs.map((ref) =>
                          ref.startsWith("frame_") ? (
                            <button
                              key={ref}
                              onClick={() => handleJumpToEvidence(ref)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono bg-[#FAF9F6] border border-[#CFCDC4] text-[#2F5D7C] rounded-[2px] hover:bg-[#EBF0F4]"
                            >
                              <ExternalLink className="w-3 h-3" />
                              {ref}
                            </button>
                          ) : (
                            <span
                              key={ref}
                              className="px-2 py-0.5 text-[11px] font-mono bg-[#F1F0EC] text-[#4E4C46] rounded-[2px]"
                            >
                              {ref}
                            </span>
                          )
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleFlagResolved(flag.id)}
                      className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] border border-[#CFCDC4] rounded-[2px] hover:bg-[#F4F3EF] transition-colors text-[#3D3C38]"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {flag.resolved ? "Reopen" : "Mark Reviewed"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}