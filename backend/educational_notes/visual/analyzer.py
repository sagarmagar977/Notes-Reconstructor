from __future__ import annotations

import json
import re
from io import BytesIO
from typing import Any

from PIL import Image, ImageOps
from pydantic import ValidationError

from ..ingestion.frames import FrameAsset
from ..schemas import VisualEvidence
from .adapters import VLMAdapter

PROMPT = """Inspect this educational lecture frame. Return one JSON object only with these keys:
content_types, visible_text, headings, equations, code, description, relationships, concepts.
Transcribe only content you can read. Keep equations and code as visible. Mark uncertainty by
adding the relevant field name to uncertain_fields. If content cannot be read, use an empty
list or short description and mark that field uncertain. Do not infer facts from context."""


def _json_object(text: str) -> dict[str, Any] | None:
    candidate = text.strip()
    if candidate.startswith("```"):
        candidate = re.sub(r"^```(?:json)?\s*|\s*```$", "", candidate, flags=re.IGNORECASE)
    try:
        value = json.loads(candidate)
        return value if isinstance(value, dict) else None
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", candidate, flags=re.DOTALL)
        if not match:
            return None
        try:
            value = json.loads(match.group(0))
            return value if isinstance(value, dict) else None
        except json.JSONDecodeError:
            return None


class FrameAnalyzer:
    def __init__(self, adapter: VLMAdapter, max_image_side: int = 1536) -> None:
        if max_image_side < 256:
            raise ValueError("max_image_side must be at least 256 pixels")
        self.adapter = adapter
        self.max_image_side = max_image_side

    def analyze_one(self, asset: FrameAsset) -> VisualEvidence:
        with Image.open(BytesIO(asset.content)) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.thumbnail((self.max_image_side, self.max_image_side), Image.Resampling.LANCZOS)
            output = self.adapter.analyze(image, PROMPT)
        frame_id = asset.reference.filename.rsplit(".", 1)[0]
        parsed = _json_object(output)
        if parsed is None:
            return VisualEvidence(
                frame_id=frame_id, filename=asset.reference.filename,
                timestamp=asset.reference.timestamp,
                uncertain_fields=["structured_output", "visible_text", "equations", "code"],
                raw_model_output=output, model_id=self.adapter.model_id,
            )
        try:
            return VisualEvidence(
                frame_id=frame_id, filename=asset.reference.filename,
                timestamp=asset.reference.timestamp, raw_model_output=output,
                model_id=self.adapter.model_id,
                **{key: parsed[key] for key in (
                    "content_types", "visible_text", "headings", "equations", "code",
                    "description", "relationships", "concepts", "uncertain_fields"
                ) if key in parsed},
            )
        except (ValidationError, TypeError, ValueError):
            return VisualEvidence(
                frame_id=frame_id, filename=asset.reference.filename,
                timestamp=asset.reference.timestamp,
                uncertain_fields=["structured_output"], raw_model_output=output,
                model_id=self.adapter.model_id,
            )

    def analyze(self, assets: list[FrameAsset]) -> list[VisualEvidence]:
        """Analyze sequentially to keep peak model and image memory bounded."""
        return [self.analyze_one(asset) for asset in sorted(assets, key=lambda item: item.reference.timestamp)]
