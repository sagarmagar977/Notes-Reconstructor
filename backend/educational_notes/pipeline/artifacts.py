from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$")


class ArtifactStore:
    """Small local JSON artifact store; storage can be replaced without changing stages."""
    def __init__(self, root: str | Path = "data/intermediate") -> None:
        self.root = Path(root)

    def write_json(self, run_id: str, stage: str, payload: Any) -> Path:
        if not SAFE_ID.fullmatch(run_id) or not SAFE_ID.fullmatch(stage):
            raise ValueError("run_id and stage may contain only letters, numbers, underscores, and hyphens")
        target_dir = self.root / run_id
        target_dir.mkdir(parents=True, exist_ok=True)
        target = target_dir / f"{stage}.json"
        temporary = target.with_suffix(".json.tmp")
        temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temporary.replace(target)
        return target
