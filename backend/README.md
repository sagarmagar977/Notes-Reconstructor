# Python API

## Local setup

From the repository root, create and activate a virtual environment, then install the backend dependencies:

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -e .[dev]
uvicorn educational_notes.api.main:app --app-dir backend --reload
```

The health endpoint is `GET /api/v1/health`. Interactive API documentation is available at `/docs`.

`POST /api/v1/inputs/validate` accepts a transcript upload (`JSON`, `SRT`, `VTT`, or timestamped `TXT`), an optional ZIP of extracted frames, an optional JSON frame manifest, and optional JSON metadata as multipart form fields. The frame manifest uses the PRD shape:

```json
{"frames": [{"filename": "frame_000001.png", "timestamp": 12.5}]}
```

When no manifest is supplied, frame names must contain a timestamp such as `frame_000001_00-00-12-500.png`.

`POST /api/v1/transcripts/analyze` extracts candidate segment labels, concepts, and adjacent topic groups. It uses a deterministic heuristic baseline by default. Pass a local `model_id` form field to run a Transformers text model instead. `POST /api/v1/visual/analyze` loads the selected vision model lazily, analyzes frames sequentially, returns structured evidence, and writes JSON evidence and timing artifacts.

`POST /api/v1/runs` validates uploaded source files, stores a local run record, and starts the full processing pipeline. `GET /api/v1/runs` lists runs; `GET /api/v1/runs/{run_id}` returns status and stage artifacts. Failed/interrupted runs support `POST /api/v1/runs/{run_id}/resume`. The UI uses the same API for original-frame viewing, note edits, review flags, and Markdown/JSON exports.

Install optional vision inference packages with `python -m pip install -e .[vision]`. Vision weights may need substantial disk, RAM, and GPU memory and can download at first request. Model ID and placement settings are in `TransformersVLMConfig`.

## Scope

Uploads are currently read into memory; deployment upload limits and durable job storage remain future work. Intermediate analysis artifacts are written locally to `data/intermediate/<run_id>/`.
