# ClipForge — Local-First Viral Clipping Studio

Focused, local-first web application inspired by the clipping workflow of Wayin.ai (WayinVideo), strictly scoped to extracting viral short clips (`9:16` and `1:1`).

## Folder Structure

```text
Clipping/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI routes (ingest, clips, render queue, ZIP/SRT)
│   │   ├── config.py            # Paths, upload limits, Whisper & LLM env settings
│   │   ├── database.py          # SQLite WAL schema (projects, source_videos, clips, render_jobs)
│   │   ├── schemas.py           # Pydantic v2 models
│   │   └── services/
│   │       ├── ingest.py        # yt-dlp YouTube ingestion + chunked upload assembly
│   │       ├── transcribe.py    # faster-whisper word timestamps + silence detection
│   │       ├── discovery.py     # Pluggable LLM viral clip scoring + heuristic fallback
│   │       ├── tracking.py      # Timestamp clamping, 9:16/1:1/split_stack crop math, dead-zone smoothing
│   │       ├── ffmpeg_builder.py# Pure FFmpeg filter-graph builder + SRT generator
│   │       └── jobs.py          # SQLite-backed worker queue & state machine
│   ├── tests/
│   │   └── test_clip_math.py    # Unit tests (clamping, ratio math, job transitions)
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/                 # Next.js App Router layout, globals, main page
│   │   ├── components/
│   │   │   ├── IngestionBar.tsx     # YouTube URL + Chunked Direct Upload
│   │   │   ├── CanvasPreviewer.tsx  # Crop box, safe zones, captions, focus mode, trim
│   │   │   ├── ClipReviewGrid.tsx   # Cards, score, ratio badge, re-frame, batch ZIP
│   │   │   └── RenderQueuePanel.tsx # Progress bars, retry, cancel
│   │   ├── lib/api.ts
│   │   └── types/clip.ts
│   ├── Dockerfile
│   └── package.json
└── docker-compose.yml
```

## Architecture Diagram

```mermaid
flowchart LR
    U["User (Browser)"] --> FE["Next.js + Tailwind UI"]
    FE -->|YouTube URL / Chunked Upload| API["FastAPI Backend"]
    API --> ING["yt-dlp / Upload Assembler"]
    ING --> TR["faster-whisper + silencedetect"]
    TR --> LLM["Pluggable LLM Scoring Pass"]
    LLM --> DB["SQLite (WAL Mode)"]
    FE -->|Crop Keyframes & Polish Toggles| API
    API --> Q["Background Worker Queue"]
    Q --> FF["FFmpeg filter_complex Builder"]
    FF --> OUT["MP4 (1080x1920 / 1080x1080) + SRT + ZIP"]
```

## Local Run Instructions

### Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Docker Compose
```bash
docker compose up --build
```

## Run Unit Tests
```bash
cd backend
python -m unittest discover -s tests -v
```
