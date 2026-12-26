from __future__ import annotations

from ..pipeline.artifacts import ArtifactStore
from ..schemas import TranscriptAnalysis, TranscriptSegment
from .adapters import TranscriptModelAdapter
from .analyzer import TranscriptAnalyzer


class TranscriptProcessingService:
    def __init__(self, artifacts: ArtifactStore | None = None, adapter: TranscriptModelAdapter | None = None) -> None:
        self.artifacts = artifacts or ArtifactStore()
        self.analyzer = TranscriptAnalyzer(adapter=adapter)

    def analyze(self, segments: list[TranscriptSegment], run_id: str = "transcript-run") -> TranscriptAnalysis:
        result = self.analyzer.analyze(segments)
        self.artifacts.write_json(run_id, "transcript_analysis", result.model_dump(mode="json"))
        return result
