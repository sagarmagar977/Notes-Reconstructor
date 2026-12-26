from __future__ import annotations

import json
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from ..ingestion.errors import InputValidationError
from ..ingestion.frames import load_frame_zip
from ..ingestion.transcripts import load_transcript
from ..schemas import EducationalMetadata, NormalizedInput, TranscriptAnalysis, ValidationSummary, VisualEvidence
from ..audio.adapters import TransformersTranscriptAdapter
from ..audio.service import TranscriptProcessingService
from ..visual.adapters import TransformersVLMConfig
from ..visual.service import VisualProcessingService
from .runs import recover_interrupted_runs, router as runs_router

app = FastAPI(
    title="Educational Note Reconstruction Engine API",
    version="0.1.0",
    description="Input validation API for the standalone reconstruction engine.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(runs_router)


@app.on_event("startup")
def recover_runs_after_restart() -> None:
    recover_interrupted_runs()


@app.get("/api/v1/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok", "service": "educational-note-reconstruction"}


@app.post("/api/v1/inputs/validate", response_model=ValidationSummary, tags=["inputs"])
async def validate_uploaded_inputs(
    transcript: Annotated[UploadFile, File(description="JSON, SRT, VTT, or timestamped TXT transcript")],
    frames_zip: Annotated[UploadFile | None, File(description="ZIP of extracted frame images")] = None,
    frame_manifest: Annotated[str | None, Form(description="JSON frame manifest")] = None,
    metadata: Annotated[str | None, Form(description="Optional JSON educational metadata")] = None,
) -> ValidationSummary:
    try:
        transcript_content = await transcript.read()
        segments = load_transcript(transcript_content, transcript.filename or "transcript.json")
        frame_assets = []
        if frames_zip is not None:
            frame_content = await frames_zip.read()
            frame_assets = load_frame_zip(frame_content, frame_manifest)
        elif frame_manifest:
            raise InputValidationError("A frame manifest was supplied without a frame ZIP.")

        parsed_metadata = EducationalMetadata()
        if metadata:
            parsed_metadata = EducationalMetadata.model_validate(json.loads(metadata))
        NormalizedInput(
            frames=[asset.reference for asset in frame_assets],
            segments=segments,
            metadata=parsed_metadata,
        )
        warnings = []
        if not frame_assets:
            warnings.append("No frames were supplied; transcript-only processing is not yet implemented.")
        return ValidationSummary(
            valid=True,
            frame_count=len(frame_assets),
            segment_count=len(segments),
            warnings=warnings,
        )
    except (InputValidationError, ValidationError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        await transcript.close()
        if frames_zip is not None:
            await frames_zip.close()


@app.post("/api/v1/inputs/validate-json", response_model=ValidationSummary, tags=["inputs"])
def validate_normalized_json(payload: NormalizedInput) -> ValidationSummary:
    return ValidationSummary(
        valid=True,
        frame_count=len(payload.frames),
        segment_count=len(payload.segments),
        warnings=[] if payload.frames else ["No frames were supplied."],
    )


@app.post("/api/v1/transcripts/analyze", response_model=TranscriptAnalysis, tags=["transcripts"])
async def analyze_transcript(
    transcript: Annotated[UploadFile, File(description="JSON, SRT, VTT, or timestamped TXT transcript")],
    run_id: Annotated[str, Form()] = "transcript-run",
    model_id: Annotated[str | None, Form(description="Optional local Transformers text model ID; omit for rules baseline")] = None,
) -> TranscriptAnalysis:
    try:
        segments = load_transcript(await transcript.read(), transcript.filename or "transcript.json")
        adapter = TransformersTranscriptAdapter(model_id) if model_id else None
        return TranscriptProcessingService(adapter=adapter).analyze(segments, run_id=run_id)
    except (InputValidationError, ValidationError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    finally:
        await transcript.close()


@app.post("/api/v1/visual/analyze", response_model=list[VisualEvidence], tags=["visual"])
async def analyze_frames(
    frames_zip: Annotated[UploadFile, File(description="ZIP of timestamped extracted frames")],
    frame_manifest: Annotated[str | None, Form()] = None,
    run_id: Annotated[str, Form()] = "visual-run",
    model_id: Annotated[str, Form()] = "LiquidAI/LFM2.5-VL-3B",
    max_image_side: Annotated[int, Form(ge=256, le=4096)] = 1536,
) -> list[VisualEvidence]:
    try:
        config = TransformersVLMConfig(model_id=model_id)
        evidence, _ = VisualProcessingService().analyze_zip(
            await frames_zip.read(), manifest=frame_manifest, run_id=run_id,
            config=config, max_image_side=max_image_side,
        )
        return evidence
    except (InputValidationError, ValidationError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    finally:
        await frames_zip.close()
