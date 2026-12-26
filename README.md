# Educational Note Reconstruction Engine

Standalone MVP for reconstructing educational notes from extracted keyframes and timestamped transcription. The project uses a Next.js/React frontend and a Python/FastAPI backend. It does not import or run the separate thesis frame-extraction pipeline.

## Project status

Phases 1-7 implement the end-to-end MVP workflow: source ingestion, visual and transcript analysis, alignment, knowledge reconstruction, grounded notes, verification, exports, and the Next.js review interface. Local dependency installation and evaluation on your frame/transcript samples remain pending.

## Start the API

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -e .[dev]
uvicorn educational_notes.api.main:app --app-dir backend --reload
```

API documentation: `http://127.0.0.1:8000/docs`.

Optional model dependencies are isolated from the API base install:

```powershell
python -m pip install -e .[vision]
```

To enable an optional local text-generation model, install `python -m pip install -e .[inference]` as well. The text model ID is an optional field in the New Run form.

The visual endpoint lazily loads its configured Transformers model. It analyzes frames sequentially, defaults to FP16 with a 5 GiB GPU placement cap and CPU offload through Accelerate, and records per-run elapsed time. Adjust the settings in `TransformersVLMConfig` for the target machine.

## Start the frontend

```powershell
npm install
npm run dev
```

Frontend: `http://localhost:3000`.

## Input formats

- Frames: PNG, JPG, JPEG, or WEBP in a directory or ZIP.
- Frame timestamps: JSON manifest, or filenames like `frame_000001_00-00-12-500.png`.
- Transcript: JSON, SRT, VTT, or timestamped TXT.
- Metadata: optional JSON with title, subject/domain, language, duration, and note style.

Sample inputs are in `data/samples/`. The API validation endpoint accepts a transcript, optional frame ZIP, optional JSON frame manifest, and optional JSON metadata as multipart form data. `POST /api/v1/transcripts/analyze` runs the heuristic baseline by default or an optional local Transformers model. `POST /api/v1/visual/analyze` uses the configured vision model. Model weights can download on first request.

Analysis artifacts are written to `data/intermediate/<run_id>/` as stage JSON. Failed runs can resume from persisted stages. Baseline transcript labels and model-generated evidence are candidates that need review; uncertainty and raw visual model output are retained.
