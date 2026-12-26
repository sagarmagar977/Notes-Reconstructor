from __future__ import annotations

import json
import threading
import uuid
import zipfile
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import ValidationError

from ..ingestion.errors import InputValidationError
from ..ingestion.frames import load_frame_zip
from ..ingestion.transcripts import load_transcript
from ..pipeline.runner import PipelineRunner, read_json_artifact
from ..reconstruction.exporters import render_markdown
from ..schemas import EducationalMetadata, NotesEditRequest, ReconstructionOutput, ReviewUpdateRequest

router = APIRouter(prefix="/api/v1/runs", tags=["runs"])
RUN_ROOT = Path("data/runs")
_INFERENCE_LOCK = threading.Lock()
ARTIFACT_STAGES = ["normalized_input", "visual_evidence", "visual_run_metrics", "transcript_analysis", "alignment", "knowledge_units", "note_plan", "model_review_warning", "reconstruction"]


def _run_path(run_id: str) -> Path:
    if not run_id or any(char not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-" for char in run_id):
        raise HTTPException(status_code=404, detail="Run not found")
    path = RUN_ROOT / run_id
    if not path.is_dir():
        raise HTTPException(status_code=404, detail="Run not found")
    return path


def _save_status(run_id: str, status: dict) -> None:
    path = RUN_ROOT / run_id / "run.json"
    temp = path.with_suffix(".json.tmp")
    temp.write_text(json.dumps(status, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


def _execute_run(run_id: str) -> None:
    # Keep one local model pipeline active at a time on the constrained GPU.
    with _INFERENCE_LOCK:
        _execute_run_locked(run_id)


def _execute_run_locked(run_id: str) -> None:
    run_dir = _run_path(run_id)
    status = json.loads((run_dir / "run.json").read_text(encoding="utf-8"))

    def update_stage(stage: str) -> None:
        status.update(state="running", stage=stage)
        _save_status(run_id, status)

    try:
        PipelineRunner().run(
            run_id=run_id,
            archive=(run_dir / "inputs" / "frames.zip").read_bytes(),
            transcript_content=(run_dir / "inputs" / status["transcript_filename"]).read_bytes(),
            transcript_filename=status["transcript_filename"],
            manifest=(run_dir / "inputs" / "manifest.json").read_text(encoding="utf-8") if (run_dir / "inputs" / "manifest.json").exists() else None,
            metadata=EducationalMetadata.model_validate(status.get("metadata", {})),
            model_id=status.get("model_id", "LiquidAI/LFM2.5-VL-3B"),
            note_model_id=status.get("note_model_id"),
            stage_callback=update_stage,
        )
        status.update(state="complete", stage="complete")
        _save_status(run_id, status)
    except Exception as exc:
        status.update(state="failed", stage="failed", error=f"{type(exc).__name__}: {exc}")
        _save_status(run_id, status)


def recover_interrupted_runs() -> None:
    if not RUN_ROOT.exists():
        return
    for path in RUN_ROOT.iterdir():
        state_file = path / "run.json"
        if not path.is_dir() or not state_file.is_file():
            continue
        try:
            status = json.loads(state_file.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        if status.get("state") == "running":
            status.update(state="failed", stage="interrupted", error="The API restarted during processing. Resume to continue from saved stages.")
            _save_status(path.name, status)


@router.post("/{run_id}/resume")
def resume_run(run_id: str, background_tasks: BackgroundTasks) -> dict:
    _run_path(run_id)
    status_path = RUN_ROOT / run_id / "run.json"
    status = json.loads(status_path.read_text(encoding="utf-8"))
    if status.get("state") == "running":
        raise HTTPException(status_code=409, detail="Run is already processing")
    if status.get("state") == "complete":
        raise HTTPException(status_code=409, detail="Run is already complete")
    status.update(state="queued", stage="queued", error=None)
    _save_status(run_id, status)
    background_tasks.add_task(_execute_run, run_id)
    return status


@router.post("")
async def create_run(
    background_tasks: BackgroundTasks,
    frames_zip: Annotated[UploadFile, File(description="ZIP of extracted educational frames")],
    transcript: Annotated[UploadFile, File(description="JSON, SRT, VTT, or timestamped TXT transcript")],
    frame_manifest: Annotated[str | None, Form()] = None,
    metadata: Annotated[str | None, Form()] = None,
    model_id: Annotated[str, Form()] = "LiquidAI/LFM2.5-VL-3B",
    note_model_id: Annotated[str | None, Form()] = None,
) -> dict:
    run_id = uuid.uuid4().hex[:12]
    try:
        archive_bytes, transcript_bytes = await frames_zip.read(), await transcript.read()
        filename = transcript.filename or "transcript.json"
        segments = load_transcript(transcript_bytes, filename)
        parsed_metadata = EducationalMetadata.model_validate(json.loads(metadata)) if metadata else EducationalMetadata()
        assets = load_frame_zip(archive_bytes, frame_manifest)
    except (InputValidationError, ValidationError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        await frames_zip.close()
        await transcript.close()
    suffix = Path(filename).suffix.lower()
    run_dir = RUN_ROOT / run_id
    input_dir = run_dir / "inputs"
    input_dir.mkdir(parents=True, exist_ok=True)
    (input_dir / "frames.zip").write_bytes(archive_bytes)
    safe_transcript_name = f"transcript{suffix}"
    (input_dir / safe_transcript_name).write_bytes(transcript_bytes)
    if frame_manifest:
        (input_dir / "manifest.json").write_text(frame_manifest, encoding="utf-8")
    (input_dir / "metadata.json").write_text(parsed_metadata.model_dump_json(indent=2), encoding="utf-8")
    status = {
        "run_id": run_id, "state": "queued", "stage": "queued",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "title": parsed_metadata.title or "New reconstruction",
        "subject": parsed_metadata.subject or parsed_metadata.domain or "",
        "note_style": parsed_metadata.note_style, "frame_count": len(assets),
        "segment_count": len(segments), "transcript_filename": safe_transcript_name,
        "metadata": parsed_metadata.model_dump(mode="json"), "model_id": model_id,
        "note_model_id": note_model_id, "error": None,
    }
    _save_status(run_id, status)
    background_tasks.add_task(_execute_run, run_id)
    return status


@router.get("")
def list_runs() -> list[dict]:
    if not RUN_ROOT.exists():
        return []
    result = []
    for path in RUN_ROOT.iterdir():
        state = path / "run.json"
        if path.is_dir() and state.is_file():
            try:
                result.append(json.loads(state.read_text(encoding="utf-8")))
            except json.JSONDecodeError:
                continue
    return sorted(result, key=lambda item: item.get("created_at", item.get("run_id", "")), reverse=True)


@router.get("/{run_id}")
def get_run(run_id: str) -> dict:
    _run_path(run_id)
    status = json.loads((RUN_ROOT / run_id / "run.json").read_text(encoding="utf-8"))
    return {**status, "artifacts": {stage: read_json_artifact(run_id, stage) for stage in ARTIFACT_STAGES}}


@router.get("/{run_id}/frames/{filename}")
def get_original_frame(run_id: str, filename: str) -> Response:
    run_path = _run_path(run_id)
    if Path(filename).name != filename:
        raise HTTPException(status_code=404, detail="Frame not found")
    archive_path = run_path / "inputs" / "frames.zip"
    try:
        with zipfile.ZipFile(BytesIO(archive_path.read_bytes())) as archive:
            matches = [entry for entry in archive.infolist() if Path(entry.filename.replace("\\", "/")).name == filename and not entry.is_dir()]
            if len(matches) != 1:
                raise HTTPException(status_code=404, detail="Frame not found")
            content = archive.read(matches[0])
    except (OSError, zipfile.BadZipFile) as exc:
        raise HTTPException(status_code=404, detail="Frame not found") from exc
    content_type = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}.get(Path(filename).suffix.lower(), "application/octet-stream")
    return Response(content, media_type=content_type)


@router.patch("/{run_id}/notes")
def update_notes(run_id: str, request: NotesEditRequest) -> dict:
    _run_path(run_id)
    raw = read_json_artifact(run_id, "reconstruction")
    if raw is None:
        raise HTTPException(status_code=409, detail="Run has no completed notes yet")
    output = ReconstructionOutput.model_validate(raw)
    output.sections = request.sections
    from ..verification.validator import verify_output
    units_raw = read_json_artifact(run_id, "knowledge_units") or []
    from ..schemas import KnowledgeUnit
    output.verification_issues = verify_output(output, [KnowledgeUnit.model_validate(item) for item in units_raw])
    output.markdown = render_markdown(output)
    (Path("data/intermediate") / run_id / "reconstruction.json").write_text(output.model_dump_json(indent=2) + "\n", encoding="utf-8")
    (RUN_ROOT / run_id / "notes.md").write_text(output.markdown, encoding="utf-8")
    return output.model_dump(mode="json")


@router.patch("/{run_id}/review/{issue_id}")
def update_review(run_id: str, issue_id: str, request: ReviewUpdateRequest) -> dict:
    _run_path(run_id)
    raw = read_json_artifact(run_id, "reconstruction")
    if raw is None:
        raise HTTPException(status_code=409, detail="Run has no completed notes yet")
    output = ReconstructionOutput.model_validate(raw)
    for issue in output.verification_issues:
        if issue.issue_id == issue_id:
            issue.resolved = request.resolved
            break
    else:
        raise HTTPException(status_code=404, detail="Review issue not found")
    output.markdown = render_markdown(output)
    (Path("data/intermediate") / run_id / "reconstruction.json").write_text(output.model_dump_json(indent=2) + "\n", encoding="utf-8")
    (RUN_ROOT / run_id / "notes.md").write_text(output.markdown, encoding="utf-8")
    return output.model_dump(mode="json")


@router.get("/{run_id}/export/{file_type}")
def export_run(run_id: str, file_type: str) -> Response:
    _run_path(run_id)
    raw = read_json_artifact(run_id, "reconstruction")
    if raw is None:
        raise HTTPException(status_code=409, detail="Run has no completed output")
    output = ReconstructionOutput.model_validate(raw)
    if file_type == "markdown":
        return Response(output.markdown, media_type="text/markdown; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="{run_id}-notes.md"'})
    if file_type == "json":
        payload = {
            "run": json.loads((RUN_ROOT / run_id / "run.json").read_text(encoding="utf-8")),
            "transcript_analysis": read_json_artifact(run_id, "transcript_analysis"),
            "visual_evidence": read_json_artifact(run_id, "visual_evidence"),
            "alignment": read_json_artifact(run_id, "alignment"),
            "knowledge_units": read_json_artifact(run_id, "knowledge_units"),
            "note_plan": read_json_artifact(run_id, "note_plan"),
            "reconstruction": output.model_dump(mode="json"),
        }
        return Response(json.dumps(payload, ensure_ascii=False, indent=2), media_type="application/json", headers={"Content-Disposition": f'attachment; filename="{run_id}-notes.json"'})
    raise HTTPException(status_code=404, detail="Use markdown or json export")
