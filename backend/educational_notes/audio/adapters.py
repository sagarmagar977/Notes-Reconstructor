from __future__ import annotations

import json
import re
from typing import Protocol

from ..schemas import SegmentInsight, TranscriptSegment


class TranscriptModelAdapter(Protocol):
    """Replaceable segment-level transcript analysis backend."""

    @property
    def model_id(self) -> str: ...

    def analyze_chunk(self, segments: list[TranscriptSegment]) -> list[SegmentInsight]: ...


class TransformersTranscriptAdapter:
    """Optional local text model adapter; model choice remains configuration-driven."""

    def __init__(self, model_id: str, max_new_tokens: int = 1400) -> None:
        self._model_id = model_id
        self.max_new_tokens = max_new_tokens
        self._model = None
        self._tokenizer = None

    @property
    def model_id(self) -> str:
        return self._model_id

    def _load(self) -> None:
        if self._model is not None:
            return
        try:
            from transformers import AutoModelForCausalLM, AutoTokenizer
        except ImportError as exc:
            raise RuntimeError("Text model inference requires pip install -e .[inference].") from exc
        self._tokenizer = AutoTokenizer.from_pretrained(self._model_id, trust_remote_code=True)
        self._model = AutoModelForCausalLM.from_pretrained(
            self._model_id, trust_remote_code=True, device_map="auto"
        )

    def analyze_chunk(self, segments: list[TranscriptSegment]) -> list[SegmentInsight]:
        self._load()
        payload = [{"segment_id": item.segment_id, "start": item.start, "end": item.end, "text": item.text} for item in segments]
        prompt = (
            "Analyze the transcript segments below. Return only a JSON array with one object per segment. "
            "Each object must contain segment_id, content_types (choose from concept, definition, explanation, "
            "example, question, answer, emphasis, procedure), and concepts (short phrases supported by that "
            "segment). Do not add facts. Input JSON:\n" + json.dumps(payload, ensure_ascii=False)
        )
        encoded = self._tokenizer(prompt, return_tensors="pt").to(self._model.device)
        output = self._model.generate(**encoded, max_new_tokens=self.max_new_tokens, do_sample=False)
        generated = self._tokenizer.decode(output[0][encoded["input_ids"].shape[-1]:], skip_special_tokens=True)
        match = re.search(r"\[.*\]", generated, re.DOTALL)
        rows = json.loads(match.group(0) if match else generated)
        by_id = {row.get("segment_id"): row for row in rows if isinstance(row, dict)}
        result = []
        for segment in segments:
            row = by_id.get(segment.segment_id)
            if not row:
                continue
            result.append(SegmentInsight(
                segment_id=segment.segment_id or "unassigned", start=segment.start,
                end=segment.end, original_text=segment.text,
                content_types=row.get("content_types", []), concepts=row.get("concepts", []),
                analysis_method=self.model_id,
                uncertainty_note="Model-extracted labels and concepts require review.",
            ))
        return result
