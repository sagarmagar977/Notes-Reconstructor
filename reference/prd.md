# PRD: Educational Note Reconstruction Engine
## Standalone MVP — Multimodal Educational Knowledge Reconstruction

**Project:** Educational Note Reconstruction Engine  
**Version:** 1.0  
**Development Stage:** MVP  
**Architecture:** Independent, modular Python application  
**Primary Approach:** Vision-Language Model + Transformer-Based Language Model  
**Integration:** Standalone initially; future integration with the Hierarchical Content-Aware Frame Selection thesis pipeline.

---

# 1. Project Overview

## 1.1 What We Are Building

We are building an AI-powered educational note reconstruction system.

The system takes two primary inputs:

1. Extracted keyframes from an educational video.
2. Timestamped audio transcription of that video.

It processes both modalities, identifies educational information, associates visual information with spoken explanations, reconstructs the knowledge conveyed throughout the lecture, and generates structured educational notes.

The primary objective is not simply to summarize a transcript.

The system should reconstruct the educational content represented across both visual and audio information.

For example:

- The instructor explains a mathematical concept verbally.
- A mathematical equation appears on the screen.
- The instructor modifies the equation.
- A derivation is completed.
- An example is presented.

A transcript-only summarizer may miss the actual equation and its intermediate visual states.

A frame-only system may identify the equation but fail to understand the instructor's explanation.

Our system combines both sources to reconstruct a more complete set of educational notes.

## 1.2 Development Independence

This project must be developed independently of the existing video keyframe extraction thesis.

The MVP must NOT:

- Import or execute the existing frame extraction pipeline.
- Depend on L1, L2, or L3 extraction code.
- Require the original educational video.
- Require access to the thesis repository.
- Perform video decoding or keyframe extraction.

The MVP receives already-extracted frames and transcription as external inputs.

Later, we will develop an integration adapter that connects the existing thesis pipeline to this generator.

The generator itself should not need architectural changes when that integration happens.

---

# 2. Product Objectives

The MVP must demonstrate that educational notes can be reconstructed using timestamped visual and audio information.

### Primary objectives

1. Understand the educational information contained in extracted keyframes.
2. Process timestamped audio transcription.
3. Associate visual information with relevant spoken explanations.
4. Identify concepts, definitions, equations, code, examples, and explanations.
5. Organize extracted knowledge into a logical educational structure.
6. Generate readable, comprehensive, structured notes.
7. Preserve the original meaning and technical details.
8. Maintain traceability between generated notes and their source evidence.

### Non-objectives for the MVP

The first version will not:

- Extract frames from videos.
- Transcribe audio.
- Generate quizzes or flashcards.
- Automatically create PowerPoint presentations.
- Search the internet for missing educational information.
- Use external knowledge bases.
- Implement RAG.
- Fine-tune or train foundation models.
- Require a cloud-hosted LLM.
- Implement a complex multi-agent architecture.

These features can be considered after the initial reconstruction engine works.

---

# 3. System Inputs

The application accepts three categories of input.

## 3.1 Visual Input: Extracted Keyframes

The user provides a directory containing extracted educational frames.

Supported formats:

- PNG
- JPG
- JPEG
- WEBP

Each frame must have an associated timestamp.

Recommended naming convention:

```text
frames/
    frame_000001_00-00-12-500.png
    frame_000002_00-00-18-200.png
    frame_000003_00-00-25-800.png
    frame_000004_00-00-34-100.png
```

Alternatively, accept a manifest file containing frame filenames and timestamps.

Example:

```json
{
  "frames": [
    {
      "filename": "frame_000001.png",
      "timestamp": 12.5
    },
    {
      "filename": "frame_000002.png",
      "timestamp": 18.2
    },
    {
      "filename": "frame_000003.png",
      "timestamp": 25.8
    }
  ]
}
```

Requirements:

- Preserve chronological ordering.
- Preserve original timestamps.
- Never silently discard frames.
- Validate missing or corrupted image files.
- Support configurable image resizing for model inference.
- Preserve the original image for evidence and verification.

## 3.2 Audio Input: Timestamped Transcription

The system accepts pre-generated transcription.

Supported formats:

- JSON
- SRT
- VTT
- TXT with timestamps.

Preferred format: JSON.

Example:

```json
{
  "segments": [
    {
      "start": 10.2,
      "end": 16.5,
      "text": "Today we are going to understand the concept of derivatives."
    },
    {
      "start": 16.5,
      "end": 25.0,
      "text": "The derivative represents the instantaneous rate of change."
    },
    {
      "start": 25.0,
      "end": 34.0,
      "text": "We can calculate it using the limit definition."
    }
  ]
}
```

Requirements:

- Preserve timestamps.
- Preserve original transcript text.
- Support variable segment lengths.
- Maintain chronological ordering.
- Validate malformed timestamps.
- Allow multiple sentences within a segment.
- Support long transcripts through chunking.

The system must not assume that each transcription segment corresponds to exactly one frame.

## 3.3 Metadata Input

Optional metadata:

```json
{
  "title": "Introduction to Derivatives",
  "subject": "Mathematics",
  "domain": "Mathematics",
  "language": "English",
  "duration": 600,
  "note_style": "detailed"
}
```

Metadata helps the system organize and contextualize the educational content.

It must not be treated as evidence for facts that are absent from the supplied materials.

---

# 4. Proposed Technical Architecture

The system should use a modular multimodal architecture.

```text
                 USER INPUT
                     |
          +----------+----------+
          |                     |
          v                     v
     KEYFRAME INPUT       TRANSCRIPT INPUT
          |                     |
          v                     v
     Frame Loader         Transcript Loader
          |                     |
          v                     v
   Vision-Language       Transcript Processing
   Model Analysis              |
          |                     |
          v                     v
   Visual Evidence       Audio Evidence
   Extraction                  |
          |                     |
          +----------+----------+
                     |
                     v
             TEMPORAL ALIGNMENT
                     |
                     v
          MULTIMODAL KNOWLEDGE
              REPRESENTATION
                     |
                     v
              NOTE PLANNING
                     |
                     v
           LANGUAGE GENERATION
                     |
                     v
             NOTE VERIFICATION
                     |
                     v
              FINAL OUTPUT
                     |
              +------+------+
              |             |
              v             v
          Markdown        JSON
             NOTES       STRUCTURE
```

Each component must be independently testable.

---

# 5. Module Specifications

## 5.1 Input Ingestion Module

**File:** `src/ingestion/`

Responsibilities:

- Load frame directories.
- Load frame timestamp manifests.
- Load transcription files.
- Load metadata.
- Validate all inputs.
- Create a unified internal representation.

The ingestion module must produce a normalized input object.

It must not perform AI inference.

## 5.2 Visual Understanding Module

**File:** `src/visual/`

Primary model: LFM2.5-VL-3B.

The model should be accessed through a replaceable model adapter.

Responsibilities:

Analyze each keyframe and identify:

1. Visible text.
2. Headings and titles.
3. Mathematical equations.
4. Mathematical derivations.
5. Programming code.
6. Code execution outputs.
7. Diagrams and charts.
8. Tables.
9. Bullet points.
10. Relationships between visible elements.

For each frame, generate structured visual evidence.

Example:

```json
{
  "frame_id": "frame_000001",
  "timestamp": 12.5,
  "content_type": "mathematical_equation",
  "visible_text": [
    "f'(x)"
  ],
  "equations": [
    "f'(x) = lim(h->0) [f(x+h)-f(x)]/h"
  ],
  "description": "The frame displays the limit definition of a derivative.",
  "concepts": [
    "derivative",
    "limit"
  ]
}
```

Important requirements:

- Preserve the original frame reference.
- Preserve the timestamp.
- Return structured JSON.
- Do not invent unreadable text.
- Allow uncertain visual interpretations to be marked as uncertain.
- Preserve equations and code as faithfully as possible.
- Do not treat model-generated descriptions as verified facts.

The model should analyze frames individually or in small batches initially.

A future optimization may introduce temporal frame batching.

## 5.3 Transcript Understanding Module

**File:** `src/audio/`

The MVP receives transcription, so speech recognition is outside its scope.

Responsibilities:

- Process timestamped transcript segments.
- Identify educational concepts.
- Identify definitions.
- Identify explanations.
- Identify examples.
- Identify questions and answers.
- Identify instructor emphasis.
- Identify mathematical or procedural reasoning.
- Group related transcript segments into topics.

Example output:

```json
{
  "segment_id": "segment_002",
  "start": 16.5,
  "end": 25.0,
  "content_type": "concept_explanation",
  "text": "The derivative represents the instantaneous rate of change.",
  "concepts": [
    "derivative",
    "instantaneous rate of change"
  ]
}
```

The original transcript must remain available throughout processing.

## 5.4 Temporal Alignment Module

**File:** `src/alignment/`

This is one of the most important components of the project.

The system must associate visual evidence with relevant audio explanations.

It should use:

- Frame timestamps.
- Transcript timestamps.
- Temporal proximity.
- Concept similarity.
- Topic continuity.
- Visual content transitions.

Example:

```text
Frame at 25.8 seconds:
    Visual: Limit definition of derivative.

Transcript at 25.0–34.0 seconds:
    Explanation of calculating the derivative using limits.

Association:
    Strong temporal and conceptual relationship.
```

The alignment algorithm must support:

- One frame associated with multiple transcript segments.
- Multiple frames associated with one transcript segment.
- Frames without matching transcript segments.
- Transcript segments without matching frames.
- Topics extending across multiple frames.

Do not implement a simplistic one-frame-to-one-transcript mapping.

For the MVP, use a configurable temporal window and concept similarity as the initial alignment method.

The system must retain alignment confidence and source references.

## 5.5 Multimodal Knowledge Representation

**File:** `src/reconstruction/knowledge_builder.py`

This component combines the visual and audio evidence.

It produces a unified representation of the educational information.

This representation will be the main intermediate input to the note-generation model.

Example:

```json
{
  "topic_id": "topic_001",
  "topic": "Definition of Derivative",
  "start": 10.2,
  "end": 34.0,
  "visual_evidence": [
    {
      "frame_id": "frame_000003",
      "timestamp": 25.8,
      "equation": "f'(x) = lim(h->0) [f(x+h)-f(x)]/h"
    }
  ],
  "audio_evidence": [
    {
      "segment_id": "segment_002",
      "text": "The derivative represents the instantaneous rate of change."
    }
  ],
  "concepts": [
    "derivative",
    "limit",
    "instantaneous rate of change"
  ],
  "confidence": 0.94
}
```

The actual confidence value must be calculated from available evidence and must not simply be invented by the language model.

This representation should support different educational domains.

It must not be designed exclusively around mathematics.

## 5.6 Note Planning Module

**File:** `src/reconstruction/note_planner.py`

Before generating notes, the system should organize the reconstructed knowledge into a logical structure.

Responsibilities:

- Identify major topics.
- Group related concepts.
- Identify prerequisite relationships where supported.
- Organize explanations.
- Identify derivations and examples.
- Detect potentially missing explanations.
- Produce a note outline.

Example:

```text
1. Introduction to Derivatives
2. Meaning of Derivatives
3. Instantaneous Rate of Change
4. Limit Definition
5. Mathematical Derivation
6. Worked Example
7. Summary
```

The planner must preserve the lecture's original educational sequence unless a different structure is explicitly requested.

It must not fabricate missing sections to make the outline look complete.

## 5.7 Note Generation Module

**File:** `src/reconstruction/note_generator.py`

Primary responsibility:

Generate comprehensive educational notes from the multimodal knowledge representation and note outline.

The generation model should be independently configurable.

Initial approach:

Use a lightweight instruction-following transformer model.

Evaluate LFM2.5 text models and LFM3-family alternatives before fixing the production model.

The visual model and text-generation model may be separate.

The note generator should produce:

- Title.
- Introduction.
- Main topics.
- Subtopics.
- Definitions.
- Explanations.
- Equations.
- Step-by-step derivations.
- Code snippets.
- Worked examples.
- Important observations.
- Summary.

Requirements:

1. Preserve technical correctness.
2. Use information from both modalities.
3. Do not omit important visual information.
4. Do not omit important instructor explanations.
5. Avoid unnecessary repetition.
6. Preserve mathematical notation.
7. Preserve code formatting.
8. Do not introduce unsupported external facts.
9. Maintain the original educational context.
10. Cite internal evidence references for generated sections.

The generator must support configurable note styles:

- Concise.
- Standard.
- Detailed.

Detailed should be the default.

## 5.8 Verification Module

**File:** `src/verification/`

The generated notes must undergo a verification pass.

Check:

- Whether generated equations match visual evidence.
- Whether code matches the supplied frame.
- Whether definitions preserve the transcript's meaning.
- Whether important concepts have been omitted.
- Whether unsupported claims have been introduced.
- Whether generated sections have valid source references.
- Whether the final note is logically organized.

The verifier should flag uncertain or conflicting information rather than silently correcting the source.

The MVP should implement rule-based validation and a model-assisted review pass.

It must not claim that an LLM verification pass guarantees correctness.

---

# 6. Foundation Models and Technology Stack

## 6.1 Vision-Language Model

Initial candidate:

**LFM2.5-VL-3B**

Responsibilities:

- Visual understanding.
- OCR-like text recognition.
- Mathematical and code interpretation.
- Diagram understanding.
- Frame descriptions.

Use a supported model implementation and checkpoint.

Investigate 4-bit quantization where supported.

Do not assume every quantization format supports the same inference backend.

## 6.2 Language Generation Model

The language model should handle:

- Transcript analysis.
- Topic organization.
- Knowledge representation generation.
- Note planning.
- Final note reconstruction.

Evaluate lightweight models that can run on limited hardware.

Keep model loading and inference behind interfaces so that models can be replaced without rewriting the application.

## 6.3 Proposed Technology Stack

| Component | Technology |
|---|---|
| Programming | Python |
| Model inference | PyTorch |
| Model ecosystem | Hugging Face Transformers |
| Vision-language inference | Compatible VLM backend |
| Quantization | Supported 4-bit implementation |
| Structured output | Pydantic |
| Data processing | Standard Python |
| API | FastAPI |
| Output | Markdown and JSON |
| Testing | Pytest |
| Experiment tracking | JSON/CSV initially |

The project should not require LangChain or LlamaIndex for the first version.

No vector database or RAG implementation is required.

## 6.4 Hardware Considerations

The initial development environment includes an NVIDIA RTX 2060 Max-Q with 6 GB VRAM.

Therefore:

- Prefer 4-bit model variants where compatible.
- Avoid loading multiple large models simultaneously.
- Support CPU offloading when necessary.
- Process frames sequentially or in small batches.
- Release unused model resources.
- Record VRAM and RAM consumption.
- Support configurable image resolution.
- Benchmark inference latency.

The application must not assume that 3B model weights, vision encoders, KV cache, and intermediate activations all fit into 6 GB VRAM.

Model compatibility and actual memory requirements must be experimentally verified.

---

# 7. Processing Strategy

The MVP must use a staged processing strategy.

```text
STEP 1: Load Inputs

STEP 2: Validate Frames and Timestamps

STEP 3: Validate Transcript

STEP 4: Analyze Frames Using VLM

STEP 5: Analyze Transcript Using LLM

STEP 6: Align Visual and Audio Evidence

STEP 7: Construct Multimodal Knowledge Units

STEP 8: Generate Educational Outline

STEP 9: Reconstruct Notes

STEP 10: Verify Generated Content

STEP 11: Export Final Notes
```

Each stage must produce a persistent intermediate result.

This is important for:

- Debugging.
- Reproducibility.
- Experimentation.
- Model comparison.
- Reprocessing failed stages without rerunning everything.

Intermediate outputs should be saved in JSON.

The system should support resuming processing from the last successfully completed stage.

---

# 8. Output Requirements

The MVP must generate two output formats.

## 8.1 Markdown Notes

Example:

```markdown
# Introduction to Derivatives

## 1. Definition

A derivative represents the instantaneous
rate of change of a function.

## 2. Mathematical Definition

The derivative is defined as:

f'(x) = lim(h→0) [f(x+h)-f(x)]/h

## 3. Explanation

The derivative describes how rapidly
a function changes at a particular point.

## 4. Important Concepts

- Limit
- Instantaneous rate of change
- Difference quotient

## 5. Summary

A derivative measures the instantaneous
rate of change of a function.
```

This is only an illustrative example. Actual generated content must be grounded in the supplied frames and transcript.

## 8.2 Structured JSON

The system must also export:

- Topics.
- Concepts.
- Visual evidence.
- Audio evidence.
- Frame references.
- Transcript references.
- Alignment relationships.
- Generated sections.
- Verification results.

The JSON should allow future applications to consume the reconstructed educational information.

---

# 9. User Interface

For the MVP, build a simple local web interface.

Recommended: Streamlit initially, or a lightweight frontend connected to FastAPI.

The interface should provide:

### Input screen

- Upload frames or a ZIP containing frames.
- Upload timestamp manifest.
- Upload transcription file.
- Enter video title.
- Enter subject/domain.
- Select note style.

### Processing screen

Display processing stages:

- Input validation.
- Visual analysis.
- Transcript analysis.
- Temporal alignment.
- Knowledge reconstruction.
- Note generation.
- Verification.

Show progress and useful error messages.

### Output screen

- Display generated Markdown notes.
- Download Markdown file.
- Download JSON representation.
- Inspect intermediate evidence.
- View which frames and transcript segments support each topic.

The interface must not expose unnecessary technical complexity.

---

# 10. Proposed Repository Structure

```text
educational-note-reconstruction/
│
├── app/
│   ├── main.py
│   └── ui/
│
├── src/
│   ├── ingestion/
│   │   ├── frame_loader.py
│   │   ├── transcript_loader.py
│   │   └── metadata_loader.py
│   │
│   ├── models/
│   │   ├── base_model.py
│   │   ├── vlm_adapter.py
│   │   ├── llm_adapter.py
│   │   └── model_manager.py
│   │
│   ├── visual/
│   │   └── frame_analyzer.py
│   │
│   ├── audio/
│   │   └── transcript_analyzer.py
│   │
│   ├── alignment/
│   │   ├── temporal_alignment.py
│   │   └── topic_alignment.py
│   │
│   ├── reconstruction/
│   │   ├── knowledge_builder.py
│   │   ├── note_planner.py
│   │   └── note_generator.py
│   │
│   ├── verification/
│   │   └── evidence_validator.py
│   │
│   ├── export/
│   │   ├── markdown_exporter.py
│   │   └── json_exporter.py
│   │
│   └── pipeline/
│       └── orchestrator.py
│
├── schemas/
│   ├── frame_evidence.py
│   ├── transcript_segment.py
│   ├── knowledge_unit.py
│   ├── alignment.py
│   └── reconstructed_note.py
│
├── data/
│   ├── input/
│   ├── output/
│   └── intermediate/
│
├── experiments/
│
├── tests/
│
├── configs/
│   └── default.yaml
│
├── requirements.txt
├── README.md
└── PRD.md
```

---

# 11. MVP Acceptance Criteria

The MVP is considered functional when all of the following are satisfied.

### Input handling

- [ ] Accept a directory or ZIP of extracted frames.
- [ ] Accept timestamped frame metadata.
- [ ] Accept JSON transcription.
- [ ] Accept SRT and VTT transcription.
- [ ] Validate missing files and malformed timestamps.

### Visual processing

- [ ] Load the selected VLM.
- [ ] Analyze educational frames.
- [ ] Extract visible text and important visual structures.
- [ ] Identify equations, code, and diagrams when present.
- [ ] Generate structured frame evidence.

### Audio processing

- [ ] Analyze transcript segments.
- [ ] Extract educational concepts and explanations.
- [ ] Preserve original timestamps.
- [ ] Group related information.

### Multimodal processing

- [ ] Align relevant frames and transcript segments.
- [ ] Support many-to-many associations.
- [ ] Generate a unified knowledge representation.
- [ ] Preserve source references.

### Note generation

- [ ] Generate structured educational notes.
- [ ] Preserve important equations and code.
- [ ] Generate meaningful explanations.
- [ ] Organize information into logical sections.
- [ ] Produce Markdown and JSON.

### Verification

- [ ] Validate source references.
- [ ] Identify unsupported statements where detectable.
- [ ] Flag conflicting evidence.
- [ ] Preserve uncertainty.

### Engineering

- [ ] Run independently of the thesis repository.
- [ ] Persist intermediate outputs.
- [ ] Support restarting failed stages.
- [ ] Include unit tests for core components.
- [ ] Record inference time and memory usage.

---

# 12. Initial Research Experiments

The system must be designed to support controlled experiments.

We should compare:

| Experiment | Input | Objective |
|---|---|---|
| E1 | Transcript only | Establish text-only baseline |
| E2 | Frames only | Establish visual-only baseline |
| E3 | Frames + transcript | Test multimodal reconstruction |
| E4 | Frames + transcript + alignment | Evaluate alignment contribution |

Evaluate:

- Concept coverage.
- Important information coverage.
- Explanation completeness.
- Equation fidelity.
- Code fidelity.
- Hallucination rate.
- Structural quality.
- Human-rated note usefulness.
- Inference time.

Build a small manually reviewed reference-note dataset for evaluation.

Do not use an LLM's self-reported quality score as the only evaluation metric.

---

# 13. Development Phases

## Phase 1 — Foundation and Input Pipeline

- Establish repository.
- Implement input loaders.
- Define Pydantic schemas.
- Implement validation.
- Create sample dataset.

**Deliverable:** Normalized educational input.

## Phase 2 — Visual Understanding

- Integrate the selected VLM.
- Implement frame analysis.
- Test mathematics, programming, and slide frames.
- Save structured visual evidence.

**Deliverable:** Visual evidence extraction.

## Phase 3 — Transcript Understanding

- Implement transcript processing.
- Extract concepts and explanations.
- Preserve temporal information.
- Produce structured audio evidence.

**Deliverable:** Transcript knowledge extraction.

## Phase 4 — Multimodal Alignment

- Implement timestamp-based alignment.
- Introduce concept similarity.
- Generate alignment relationships.
- Test unmatched and ambiguous evidence.

**Deliverable:** Unified multimodal evidence.

## Phase 5 — Knowledge Reconstruction

- Build knowledge units.
- Implement topic organization.
- Generate structured note outlines.

**Deliverable:** Multimodal knowledge representation and note plan.

## Phase 6 — Note Generation and Verification

- Integrate text-generation model.
- Generate Markdown notes.
- Implement verification.
- Export JSON.

**Deliverable:** Complete standalone reconstruction engine.

## Phase 7 — MVP Interface and Evaluation

- Implement upload interface.
- Add processing progress.
- Add output inspection.
- Run controlled experiments.
- Measure performance.

**Deliverable:** Usable standalone MVP.

---

# 14. Future Integration With the Existing Thesis

This is explicitly outside the initial MVP implementation.

The future integration will connect:

**Module 1: Hierarchical Content-Aware Frame Selection**

Inputs:
- Original educational video.

Outputs:
- L1 candidate frames.
- L2 state frames.
- L3 final keyframes.

**Module 2: Educational Note Reconstruction Engine**

Inputs:
- L3 final keyframes.
- Optional L2 supporting state frames.
- Timestamped transcription.
- Video metadata.

Outputs:
- Reconstructed educational notes.
- Structured knowledge representation.

Future integration:

```text
Original Educational Video
          |
          v
Hierarchical Frame Extraction
          |
          +---- L1
          |
          +---- L2
          |
          +---- L3
          |
          +---- Audio Transcription
                       |
                       v
             Note Reconstruction
                       |
                       v
             Multimodal Knowledge
                       |
                       v
               Educational Notes
```

The generator must expose a clean Python API and/or REST API so the existing thesis pipeline can call it later.

No direct dependency on the extraction engine should be introduced.

---

# 15. Important Architectural Principles

1. **Modularity:** Every processing stage must be replaceable and independently testable.

2. **Model independence:** Changing the VLM or LLM must not require rewriting the reconstruction pipeline.

3. **Evidence grounding:** Every important generated section should retain references to the visual and audio evidence that supports it.

4. **Temporal preservation:** Never discard source timestamps during processing.

5. **No unnecessary frameworks:** Avoid introducing LangChain, LlamaIndex, vector databases, and multi-agent frameworks without a demonstrated requirement.

6. **Reproducibility:** Save intermediate results and model configurations.

7. **Resource awareness:** The system must accommodate limited GPU memory.

8. **Independent development:** The generator must work without the thesis extraction repository.

9. **Research-oriented implementation:** Maintain experiment configurations and evaluation results.

10. **No premature fine-tuning:** First establish baseline performance using existing foundation models.

---

# 16. Definition of Success

The MVP succeeds when a user can:

1. Provide a collection of educational keyframes.
2. Provide timestamped audio transcription.
3. Provide basic video metadata.
4. Run the reconstruction pipeline.
5. Receive structured educational notes.
6. Inspect which visual and audio evidence supports the generated content.
7. Export the notes as Markdown and the intermediate knowledge as JSON.

The system must demonstrate that combining visual and audio information produces more complete educational notes than using either source independently.

**Final product objective:**

Transform extracted educational video information into structured, comprehensive, evidence-grounded educational notes through multimodal knowledge reconstruction.

**Development priority:**

Build the standalone MVP first. Integrate it with the existing hierarchical keyframe extraction thesis only after the independent generator has been implemented and evaluated.