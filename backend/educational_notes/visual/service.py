from __future__ import annotations

from time import perf_counter

from ..ingestion.frames import load_frame_zip
from ..pipeline.artifacts import ArtifactStore
from ..schemas import VisualEvidence
from .adapters import TransformersVLMAdapter, TransformersVLMConfig
from .analyzer import FrameAnalyzer


class VisualProcessingService:
    def __init__(self, artifacts: ArtifactStore | None = None) -> None:
        self.artifacts = artifacts or ArtifactStore()

    def analyze_zip(
        self, archive: bytes, manifest: str | None = None, run_id: str = "visual-run",
        config: TransformersVLMConfig | None = None, max_image_side: int = 1536,
    ) -> tuple[list[VisualEvidence], float]:
        assets = load_frame_zip(archive, manifest)
        config = config or TransformersVLMConfig()
        analyzer = FrameAnalyzer(TransformersVLMAdapter(config), max_image_side=max_image_side)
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
        evidence = analyzer.analyze(assets)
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
        self.artifacts.write_json(run_id, "visual_evidence", [item.model_dump(mode="json") for item in evidence])
        self.artifacts.write_json(run_id, "visual_run_metrics", {
            "model_id": config.model_id, "frame_count": len(evidence),
            "elapsed_seconds": round(elapsed, 3),
            "seconds_per_frame": round(elapsed / len(evidence), 3) if evidence else None,
            "dtype": config.dtype, "device_map": config.device_map,
            **gpu_metrics,
        })
        return evidence, elapsed
