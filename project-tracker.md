# Project Tracker — Educational Note Reconstruction Engine

> Source of truth: [`reference/prd.md`](reference/prd.md) (MVP PRD, v1.0) and [`reference/UI/Educational Note Reconstruction Engine.jsx`](reference/UI/Educational%20Note%20Reconstruction%20Engine.jsx) (React UI concept).
>
> Use Markdown task checkboxes (`- [ ]` / `- [x]`) to track work. They are interactive in Markdown editors/viewers that support task lists (for example, Obsidian and many repository viewers). Preview behavior depends on the app; `Ctrl+Shift+V` and clickable controls are not universal. These are checkboxes, not radio buttons, because project tasks can be completed independently.

## Project decisions to confirm during Phase 1

- [x] Use **Next.js (React + TypeScript)** for the web frontend. The supplied UI is already a React app, so this keeps the existing interaction design and provides a clear route to a deployable, maintainable frontend.
- [x] Use **FastAPI** for the Python API and reconstruction engine, as specified in the PRD. FastAPI is suitable for an MVP and can scale behind multiple worker processes/containers; long model runs should use background jobs and durable state rather than occupying a web request. GPU/model capacity will be the practical limit before the framework is.
- [x] Keep model loading behind replaceable adapters. LFM2.5-VL-3B remains the PRD default candidate pending compatibility and 6 GB VRAM evaluation.
- [x] Use file-backed run/input metadata and stage JSON for the local MVP, with serialized FastAPI background execution. Move to object storage and a durable distributed queue when deployment/concurrency requirements are set.

## Phase 1 — Foundation and Input Pipeline

**Deliverable:** Validated, normalized educational input.

- [x] Establish repository layout for Next.js frontend and Python/FastAPI backend, keeping the reconstruction engine independent of the thesis pipeline.
- [x] Add backend project configuration and dependencies (FastAPI, Pydantic, Pytest, and required image/transcript utilities).
- [x] Define Pydantic schemas for frame references, transcript segments, metadata, and normalized input.
- [x] Implement frame directory and ZIP ingestion for PNG, JPG, JPEG, and WEBP.
- [x] Implement frame manifest ingestion and timestamp parsing from supported naming conventions.
- [x] Preserve frame ordering, timestamps, and original files; report missing/corrupt images rather than silently dropping them.
- [x] Implement JSON transcript ingestion and validation.
- [x] Implement SRT, VTT, and timestamped TXT transcript ingestion.
- [x] Validate timestamp ranges, chronological ordering, required fields, and supported formats with actionable errors.
- [x] Add optional metadata ingestion (title, subject/domain, language, duration, note style).
- [x] Create a small sample dataset covering valid and invalid inputs.
- [x] Add initial FastAPI health and input-validation endpoints.

## Phase 2 — Visual Understanding

**Deliverable:** Structured visual evidence with frame references and timestamps.

- [x] Define a replaceable VLM adapter interface and model configuration.
- [ ] Evaluate LFM2.5-VL-3B (and compatible inference/quantization options) on the target hardware before committing to a backend.
- [x] Implement sequential or small-batch frame analysis with configurable image resizing.
- [x] Extract visible text, headings, equations, derivations, code, outputs, diagrams, charts, tables, bullets, and relationships when present.
- [x] Store original frame reference, timestamp, structured evidence, and uncertainty for each frame.
- [x] Ensure unreadable content is marked uncertain instead of invented.
- [x] Persist visual evidence as an intermediate JSON artifact.
- [ ] Evaluate representative mathematics, programming, and slide frames; record latency and memory use.

## Phase 3 — Transcript Understanding

**Deliverable:** Structured audio evidence that preserves original transcript and timing.

- [x] Define transcript-analysis output schemas and a replaceable language-model adapter.
- [x] Process variable-length timestamped segments while retaining the original text.
- [x] Extract candidate concepts, definitions, explanations, examples, questions/answers, emphasis, and procedural reasoning.
- [x] Group related segments into topics without assuming one segment equals one frame.
- [x] Support long transcripts through configurable chunking with safe context overlap.
- [x] Persist transcript analysis as an intermediate JSON artifact.

## Phase 4 — Multimodal Alignment

**Deliverable:** Evidence links between frames and transcript segments, including unmatched evidence.

- [x] Implement configurable timestamp-window matching.
- [x] Add concept-similarity scoring and topic-continuity signals to temporal proximity.
- [x] Support many-to-many frame/segment relationships.
- [x] Preserve unmatched frames and transcript segments for inspection.
- [x] Record alignment method, evidence references, and calculated confidence.
- [ ] Test ambiguous, sparse, and unmatched evidence cases.
- [x] Persist alignment relationships as an intermediate JSON artifact.

## Phase 5 — Knowledge Reconstruction

**Deliverable:** Unified multimodal knowledge representation and note outline.

- [x] Build knowledge units from aligned visual and audio evidence.
- [x] Preserve source IDs, timestamps, equations/code, concepts, and modality coverage.
- [x] Calculate confidence from available evidence using documented logic; do not accept invented model confidence as ground truth.
- [x] Organize topics in the lecture’s original sequence.
- [x] Generate an outline with supported concepts, definitions, explanations, derivations, and examples.
- [x] Flag missing explanations or modality gaps without fabricating content.
- [x] Persist knowledge units and note plan as intermediate JSON artifacts.

## Phase 6 — Note Generation and Verification

**Deliverable:** Evidence-grounded Markdown notes and structured JSON export.

- [ ] Evaluate lightweight instruction-following text models on target hardware and select via configuration.
- [x] Generate concise, standard, and detailed notes (detailed by default).
- [x] Include supported title, introduction, topics, definitions, explanations, equations, code, examples, observations, and summary.
- [x] Preserve technical meaning and educational sequence; do not add unsupported external facts.
- [x] Attach internal source references to generated sections.
- [x] Implement rule-based checks for source IDs, equation/code evidence, and structural requirements.
- [x] Add optional model-assisted review for omissions, contradictions, and unsupported claims; label it as review, not a correctness guarantee.
- [x] Preserve uncertainty and conflicting evidence as review flags.
- [x] Export Markdown notes and JSON containing topics, evidence, alignments, generated sections, and verification results.
- [x] Persist every pipeline stage and support resuming from the last successful stage.

## Phase 7 — MVP Interface and Evaluation

**Deliverable:** Usable standalone application for running and inspecting reconstruction jobs.

### Frontend foundation

- [x] Port the supplied React UI concept to Next.js with TypeScript and reusable components.
- [x] Match the concept’s navigation and visual language: Dashboard, New Run, Processing, Evidence, Alignment, Knowledge Explorer, Notes Editor, and Review Queue.
- [x] Connect the frontend to FastAPI through a typed API client and documented API contract.
- [x] Implement upload form for frames/ZIP, manifest, transcript, and metadata.
- [x] Show validation feedback and job progress/status.

### Run and evidence workflow

- [x] Show run history, active run status, and stage-by-stage progress.
- [x] Inspect original frame images, frame evidence, and timestamped transcript evidence.
- [x] Browse frame/segment alignments with confidence and unmatched evidence.
- [x] Browse knowledge units and jump from source references to evidence.
- [x] Edit generated note sections and preview Markdown.
- [x] Review verification flags and mark them reviewed/resolved.
- [x] Export Markdown and JSON from the UI.
- [x] Persist run and editor state appropriately so refreshes do not lose completed work.

### Evaluation and operational readiness

- [ ] Run transcript-only, frames-only, multimodal, and multimodal-with-alignment experiments.
- [ ] Create a small manually reviewed reference-note dataset.
- [ ] Evaluate concept coverage, information coverage, explanation completeness, equation/code fidelity, hallucination rate, structure, and human usefulness.
- [x] Record inference time, process RAM, peak GPU memory, and model/configuration when a run is performed.
- [x] Document local setup, API use, input formats, limitations, and export workflow.
- [x] Keep the application independent of the thesis extraction repository.

## MVP acceptance checklist

- [x] A user can provide extracted frames, timestamped transcription, and optional metadata.
- [x] Inputs are validated and timestamps/source references survive every processing stage.
- [x] Visual and transcript evidence are analyzed and aligned without one-to-one mapping assumptions.
- [x] Knowledge units and an educational outline are produced from supplied evidence.
- [x] Notes are generated with traceable sources and verification flags.
- [x] Markdown and JSON outputs can be inspected and exported.
- [x] Intermediate stages persist and failed processing can resume.
- [ ] Performance and model resource use are recorded on the target hardware.

## Out of scope for this MVP

- [ ] Video decoding, frame extraction, or direct dependency on the thesis repository.
- [ ] Audio transcription / speech recognition.
- [ ] Quizzes, flashcards, PowerPoint generation, web search, external knowledge bases, RAG, fine-tuning, or multi-agent orchestration.
- [ ] Future thesis integration adapter (track separately after MVP).

## Review log

| Date | Phase/task reviewed | Outcome / notes |
|---|---|---|
| 2026-12-27 | Phase 1 — Foundation and Input Pipeline | Implemented project scaffolding, Pydantic input models, frame/transcript ingestion and validation, sample inputs, and initial FastAPI health/validation routes. Runtime setup and execution still need a local dependency install. |
| 2026-12-27 | Phases 2–3 — Visual and Transcript Understanding | Added replaceable Transformers adapters, sequential visual analysis, structured evidence schemas, heuristic and optional model transcript analysis, topic grouping, chunk overlap, and JSON artifacts. Hardware/model evaluation still needs representative frames and target-machine inference. |
| 2026-12-27 | Phases 4–7 — Alignment through MVP interface | Implemented alignment, knowledge units and outline, grounded note generation and verification, resumable persisted run API, exports, and the Next.js workflow screens. Data-dependent model/evaluation work remains open; the ambiguous/sparse alignment test task is also still open. |
