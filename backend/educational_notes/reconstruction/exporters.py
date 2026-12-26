from __future__ import annotations

import json

from ..schemas import ReconstructionOutput


def render_markdown(output: ReconstructionOutput) -> str:
    parts = [f"# {output.title}"]
    for section in output.sections:
        parts.append(f"## {section.heading}\n\n{section.body}")
        refs = [*section.source_frame_ids, *section.source_segment_ids]
        if refs:
            parts.append("Sources: " + ", ".join(f"`{ref}`" for ref in refs))
    return "\n\n".join(parts).rstrip() + "\n"


def export_json(output: ReconstructionOutput) -> str:
    return json.dumps(output.model_dump(mode="json"), ensure_ascii=False, indent=2) + "\n"
