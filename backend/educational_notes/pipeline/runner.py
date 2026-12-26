from __future__ import annotations

import json
from pathlib import Path
from collections.abc import Callable
from time import perf_counter

from ..alignment.aligner import align_evidence
from ..audio.analyzer import TranscriptAnalyzer
from ..audio.rule_based import RuleBasedTranscriptAdapter
from ..ingestion.frames import load_frame_zip
from ..ingestion.transcripts import load_transcript
from ..reconstruction.exporters import render_markdown
from ..reconstruction.generator import GroundedMarkdownGenerator, TransformersNoteGenerator
from ..reconstruction.knowledge import build_knowledge
from ..schemas import EducationalMetadata, ReconstructionOutput
from ..verification.validator import verify_output
from ..visual.adapters import TransformersVLMAdapter, TransformersVLMConfig
from ..visual.analyzer import FrameAnalyzer
from .artifacts import ArtifactStore


class PipelineRunner:
    """Runs processing stages in order and persists each completed intermediate."""
    def __init__(self, artifacts: ArtifactStore | None = None) -> None:
        self.artifacts = artifacts or ArtifactStore()

    def run(self, run_id: str, archive: bytes, transcript_content: bytes, transcript_filename: str,
            manifest: str | None, metadata: EducationalMetadata,
            model_id: str = "LiquidAI/LFM2.5-VL-3B", note_model_id: str | None = None,
            stage_callback: Callable[[str], None] | None = None, resume: bool = True) -> ReconstructionOutput:
        report = stage_callback or (lambda stage: None)
        report("input_normalization")
        assets = load_frame_zip(archive, manifest)
        segments = load_transcript(transcript_content, transcript_filename)
        self.artifacts.write_json(run_id, "normalized_input", {
            "frames": [asset.reference.model_dump(mode="json") for asset in assets],
            "segments": [segment.model_dump(mode="json") for segment in segments],
            "metadata": metadata.model_dump(mode="json"),
        })

        stored_visual = read_json_artifact(run_id, "visual_evidence") if resume else None
        if stored_visual is not None:
            from ..schemas import VisualEvidence
            frames = [VisualEvidence.model_validate(item) for item in stored_visual]
        else:
            report("visual_analysis")
            visual_adapter = TransformersVLMAdapter(TransformersVLMConfig(model_id=model_id))
            started = perf_counter()
            try:
                import torch
                if torch.cuda.is_available():
                    torch.cuda.reset_peak_memory_stats()
            except ImportError:
                torch = None
            try:
                import psutil
                ram_before = psutil.Process().memory_info().rss
            except ImportError:
                psutil, ram_before = None, None
            frames = FrameAnalyzer(visual_adapter).analyze(assets)
            elapsed = perf_counter() - started
            gpu_metrics = {}
            if torch is not None and torch.cuda.is_available():
                gpu_metrics = {
                    "peak_allocated_bytes": int(torch.cuda.max_memory_allocated()),
                    "peak_reserved_bytes": int(torch.cuda.max_memory_reserved()),
                }
            if psutil is not None:
                gpu_metrics["process_rss_before_bytes"] = int(ram_before)
                gpu_metrics["process_rss_after_bytes"] = int(psutil.Process().memory_info().rss)
            self.artifacts.write_json(run_id, "visual_evidence", [item.model_dump(mode="json") for item in frames])
            self.artifacts.write_json(run_id, "visual_run_metrics", {
                "model_id": model_id, "frame_count": len(frames), "elapsed_seconds": round(elapsed, 3),
                "seconds_per_frame": round(elapsed / len(frames), 3) if frames else None,
                **gpu_metrics,
            })
            del visual_adapter

        stored_transcript = read_json_artifact(run_id, "transcript_analysis") if resume else None
        if stored_transcript is not None:
            from ..schemas import TranscriptAnalysis
            transcript = TranscriptAnalysis.model_validate(stored_transcript)
        else:
            report("transcript_analysis")
            transcript = TranscriptAnalyzer(RuleBasedTranscriptAdapter()).analyze(segments)
            self.artifacts.write_json(run_id, "transcript_analysis", transcript.model_dump(mode="json"))
        stored_alignment = read_json_artifact(run_id, "alignment") if resume else None
        if stored_alignment is not None:
            from ..schemas import AlignmentResult
            alignment = AlignmentResult.model_validate(stored_alignment)
        else:
            report("alignment")
            alignment = align_evidence(frames, segments, transcript.segments, topics=transcript.topics)
            self.artifacts.write_json(run_id, "alignment", alignment.model_dump(mode="json"))
        stored_units = read_json_artifact(run_id, "knowledge_units") if resume else None
        stored_plan = read_json_artifact(run_id, "note_plan") if resume else None
        if stored_units is not None and stored_plan is not None:
            from ..schemas import KnowledgeUnit, NotePlanItem
            units = [KnowledgeUnit.model_validate(item) for item in stored_units]
            plan = [NotePlanItem.model_validate(item) for item in stored_plan]
        else:
            report("knowledge_reconstruction")
            units, plan = build_knowledge(frames, segments, transcript, alignment)
            self.artifacts.write_json(run_id, "knowledge_units", [item.model_dump(mode="json") for item in units])
            self.artifacts.write_json(run_id, "note_plan", [item.model_dump(mode="json") for item in plan])

        report("note_generation")
        generator = TransformersNoteGenerator(note_model_id) if note_model_id else GroundedMarkdownGenerator()
        output = generator.generate(metadata.title or "Reconstructed Educational Notes", metadata.note_style, units, plan, transcript)
        report("verification")
        output.verification_issues = verify_output(output, units)
        if isinstance(generator, TransformersNoteGenerator):
            try:
                output.verification_issues.extend(generator.review(output, units))
            except Exception as exc:
                self.artifacts.write_json(run_id, "model_review_warning", {
                    "message": f"Optional model-assisted review did not complete: {type(exc).__name__}: {exc}"
                })
        output.markdown = render_markdown(output)
        self.artifacts.write_json(run_id, "reconstruction", output.model_dump(mode="json"))
        note_path = Path("data") / "runs" / run_id / "notes.md"
        note_path.parent.mkdir(parents=True, exist_ok=True)
        note_path.write_text(output.markdown, encoding="utf-8")
        report("export")
        return output


def read_json_artifact(run_id: str, stage: str) -> dict | list | None:
    path = Path("data/intermediate") / run_id / f"{stage}.json"
    if not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf-8"))
