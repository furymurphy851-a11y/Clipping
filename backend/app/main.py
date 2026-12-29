"""FastAPI application entry point for the local-first viral clipping studio."""

import io
import json
import uuid
import zipfile
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from .config import BASE_DIR, DATA_DIR, EXPORTS_DIR, FRONTEND_ORIGIN
from .database import get_conn, init_db
from .schemas import (
    BatchExportRequest,
    ChunkUploadInit,
    ClipUpdate,
    ProjectCreate,
    SourceInspectRequest,
    YouTubeIngestRequest,
)
from .services.auth import create_access_token, decode_access_token, hash_password, verify_password
from .services.discovery import discover_viral_clips
from .services.ffmpeg_builder import build_srt_from_words
from .services.ingest import (
    assemble_chunks,
    download_youtube_video,
    get_chunk_dir,
    get_runtime_diagnostics,
    probe_video,
    set_active_cookies_path,
    validate_upload_extension,
    validate_upload_size,
    validate_youtube_url,
)
from .services.jobs import job_queue
from .services.tracking import clamp_timestamps
from .services.transcribe import detect_silence_gaps, transcribe_with_word_timestamps

app = FastAPI(title="ClipForge API", version="0.1.0")

MEDIA_CLIPS_DIR = DATA_DIR / "media" / "clips"
MEDIA_THUMBS_DIR = DATA_DIR / "media" / "thumbs"
MEDIA_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
MEDIA_THUMBS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=str(DATA_DIR / "media")), name="media")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        FRONTEND_ORIGIN,
        "https://clipforgee-tau.vercel.app",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_origin_regex=r"^https://.*\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Range", "Accept-Ranges"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    origin = request.headers.get("origin", FRONTEND_ORIGIN)
    return JSONResponse(
        status_code=500,
        content={"detail": str(exc)},
        headers={
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
        },
    )


@app.on_event("startup")
def on_startup() -> None:
    init_db()
    job_queue.ensure_worker()
    diag = get_runtime_diagnostics()
    print(f"[ClipForge startup] {diag}", flush=True)


@app.get("/api/diagnostics")
@app.get("/api/health/ytdlp")
def diagnostics() -> dict:
    return get_runtime_diagnostics()


@app.get("/api/debug/media")
def debug_media() -> dict:
    """List the last 10 clip/thumbnail files in MEDIA_DIR with sizes and ffprobe check."""
    files = []
    for folder, kind in ((MEDIA_CLIPS_DIR, "clip"), (MEDIA_THUMBS_DIR, "thumb")):
        for p in sorted(folder.glob("*"), key=lambda x: x.stat().st_mtime, reverse=True)[:10]:
            if not p.is_file():
                continue
            size = p.stat().st_size
            probed = probe_video(p) if kind == "clip" and size > 0 else None
            files.append(
                {
                    "kind": kind,
                    "name": p.name,
                    "url": f"/media/{'clips' if kind == 'clip' else 'thumbs'}/{p.name}",
                    "size_bytes": size,
                    "probe": probed,
                }
            )
    return {"media_clips_dir": str(MEDIA_CLIPS_DIR), "media_thumbs_dir": str(MEDIA_THUMBS_DIR), "files": files}


@app.post("/api/settings/cookies")
async def upload_cookies_file(file: UploadFile = File(...)) -> dict:
    """Save uploaded Netscape cookies.txt to backend/cookies.txt and activate immediately."""
    dest = (BASE_DIR / "cookies.txt").resolve()
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded cookies.txt file is empty.")
    dest.write_bytes(data)
    set_active_cookies_path(dest)
    line_count = sum(1 for _ in dest.open("r", encoding="utf-8", errors="ignore"))
    return {"saved": True, "cookies_file_path": str(dest), "line_count": line_count}


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


# --- Authentication ---
def get_current_user(request: Request) -> dict:
    token = None
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    if not token:
        token = request.cookies.get("clipforge_token")
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required.")
    user_id = decode_access_token(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired session.")
    with get_conn() as conn:
        row = conn.execute("SELECT id, email, username, created_at FROM users WHERE id = ?", (user_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="User not found.")
    return dict(row)


def _set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key="clipforge_token",
        value=token,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 14,
        path="/",
    )


@app.post("/api/auth/register")
def register_user(payload: dict, response: Response) -> dict:
    import re
    email = str(payload.get("email", "")).strip().lower()
    username = str(payload.get("username", "")).strip()
    password = str(payload.get("password", ""))
    confirm = str(payload.get("confirm_password", ""))

    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if not (3 <= len(username) <= 24) or not re.match(r"^[a-zA-Z0-9_.-]+$", username):
        raise HTTPException(status_code=400, detail="Username must be 3–24 characters (letters, numbers, _ . -).")
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
    if password != confirm:
        raise HTTPException(status_code=400, detail="Passwords do not match.")

    user_id = str(uuid.uuid4())
    pw_hash = hash_password(password)
    with get_conn() as conn:
        if conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="Email is already registered.")
        if conn.execute("SELECT id FROM users WHERE LOWER(username) = LOWER(?)", (username,)).fetchone():
            raise HTTPException(status_code=409, detail="Username is already taken.")
        conn.execute(
            "INSERT INTO users (id, email, username, password_hash) VALUES (?, ?, ?, ?)",
            (user_id, email, username, pw_hash),
        )

    token = create_access_token(user_id)
    _set_auth_cookie(response, token)
    return {"token": token, "user": {"id": user_id, "email": email, "username": username}}


@app.post("/api/auth/login")
def login_user(payload: dict, response: Response) -> dict:
    identifier = str(payload.get("identifier") or payload.get("email") or "").strip().lower()
    password = str(payload.get("password", ""))
    if not identifier or not password:
        raise HTTPException(status_code=400, detail="Email/username and password are required.")

    with get_conn() as conn:
        row = conn.execute(
            "SELECT id, email, username, password_hash FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?",
            (identifier, identifier),
        ).fetchone()

    if not row:
        print(f"[AUTH] login failed: user not found for identifier={identifier!r}", flush=True)
        raise HTTPException(status_code=401, detail="Invalid email/username or password.")
    if not verify_password(password, row["password_hash"]):
        print(f"[AUTH] login failed: password hash mismatch for user_id={row['id']}", flush=True)
        raise HTTPException(status_code=401, detail="Invalid email/username or password.")

    token = create_access_token(row["id"])
    _set_auth_cookie(response, token)
    return {"token": token, "user": {"id": row["id"], "email": row["email"], "username": row["username"]}}


@app.post("/api/auth/logout")
def logout_user(response: Response) -> dict:
    response.delete_cookie("clipforge_token", path="/")
    return {"logged_out": True}


@app.get("/api/auth/me")
def get_me(user: dict = Depends(get_current_user)) -> dict:
    return {"user": user}


# --- Projects ---
@app.get("/api/projects")
def list_projects() -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM projects ORDER BY created_at DESC").fetchall()
    return [dict(r) for r in rows]


@app.post("/api/projects")
def create_project(payload: ProjectCreate) -> dict:
    project_id = str(uuid.uuid4())
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO projects (id, name, description) VALUES (?, ?, ?)",
            (project_id, payload.name, payload.description),
        )
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    return dict(row)


def _extract_youtube_id(url: str) -> str | None:
    import re
    m = re.search(r"(?:v=|shorts/|live/|youtu\.be/)([\w\-]{11})", url)
    return m.group(1) if m else None


@app.post("/api/source/inspect")
def inspect_source(payload: SourceInspectRequest) -> dict:
    """Lightweight YouTube metadata inspection (no download, no job started)."""
    import subprocess
    import httpx

    try:
        url = validate_youtube_url(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    yt_id = _extract_youtube_id(url)
    # Try yt-dlp --dump-single-json --no-download first
    try:
        cmd = [
            "yt-dlp",
            "--no-playlist",
            "--force-ipv4",
            "--dump-single-json",
            "--no-download",
            url,
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=25)
        if proc.returncode == 0 and proc.stdout.strip():
            meta = json.loads(proc.stdout.strip().splitlines()[-1])
            return {
                "url": url,
                "youtube_id": meta.get("id") or yt_id,
                "title": meta.get("title") or "YouTube Video",
                "duration_sec": float(meta.get("duration") or 0),
                "thumbnail_url": meta.get("thumbnail") or (
                    f"https://i.ytimg.com/vi/{yt_id}/hqdefault.jpg" if yt_id else None
                ),
            }
    except Exception:
        pass

    # Lightweight oEmbed fallback (+ fetch real duration from watch page lengthSeconds)
    try:
        with httpx.Client(timeout=10.0, follow_redirects=True) as client:
            resp = client.get("https://www.youtube.com/oembed", params={"url": url, "format": "json"})
            if resp.status_code == 200:
                data = resp.json()
                real_duration = 0.0
                try:
                    import re as _re
                    page_resp = client.get(
                        url,
                        headers={
                            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36",
                            "Accept-Language": "en-US,en;q=0.9",
                        },
                        cookies={"CONSENT": "YES+cb"},
                    )
                    html = page_resp.text
                    m = _re.search(r'"lengthSeconds"\s*:\s*"(\d+)"', html)
                    if m:
                        real_duration = float(m.group(1))
                    else:
                        m_ms = _re.search(r'"approxDurationMs"\s*:\s*"(\d+)"', html)
                        if m_ms:
                            real_duration = round(float(m_ms.group(1)) / 1000.0, 2)
                        else:
                            m_iso = _re.search(r'itemprop="duration"\s+content="PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"', html)
                            if m_iso:
                                hrs = int(m_iso.group(1) or 0)
                                mins = int(m_iso.group(2) or 0)
                                secs = int(m_iso.group(3) or 0)
                                real_duration = float(hrs * 3600 + mins * 60 + secs)
                except Exception:
                    pass
                return {
                    "url": url,
                    "youtube_id": yt_id,
                    "title": data.get("title") or "YouTube Video",
                    "duration_sec": real_duration,
                    "thumbnail_url": data.get("thumbnail_url") or (
                        f"https://i.ytimg.com/vi/{yt_id}/hqdefault.jpg" if yt_id else None
                    ),
                }
    except Exception:
        pass

    raise HTTPException(
        status_code=422,
        detail="Could not fetch video metadata. Please check the URL or try uploading the file directly.",
    )


# --- Ingestion Source 1: YouTube URL ---
@app.post("/api/ingest/youtube")
def ingest_youtube(payload: YouTubeIngestRequest) -> dict:
    if not payload.accept_tos:
        raise HTTPException(
            status_code=400,
            detail="You must confirm you have rights/permission to clip this video (Terms of Service notice).",
        )
    try:
        url = validate_youtube_url(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    video_id = str(uuid.uuid4())
    try:
        meta = download_youtube_video(
            url,
            video_id,
            source_start=payload.source_start,
            source_end=payload.source_end,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    return _persist_source_and_discover(
        project_id=payload.project_id,
        video_id=video_id,
        source_type="youtube",
        source_url=url,
        original_filename=None,
        title=meta["title"],
        file_path=meta["file_path"],
        duration_sec=meta["duration_sec"],
        width=meta["width"],
        height=meta["height"],
        fps=meta["fps"],
        target_duration=payload.target_duration,
        num_clips=payload.num_clips,
    )


# --- Ingestion Source 2: Chunked Direct File Upload ---
@app.post("/api/ingest/upload/init")
def init_chunk_upload(payload: ChunkUploadInit) -> dict:
    try:
        ext = validate_upload_extension(payload.filename)
        validate_upload_size(payload.total_size)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    upload_id = str(uuid.uuid4())
    get_chunk_dir(upload_id)
    return {"upload_id": upload_id, "extension": ext, "total_chunks": payload.total_chunks}


@app.post("/api/ingest/upload/chunk")
async def upload_chunk(
    upload_id: str = Form(...),
    chunk_index: int = Form(...),
    file: UploadFile = File(...),
) -> dict:
    chunk_dir = get_chunk_dir(upload_id)
    chunk_path = chunk_dir / f"chunk_{chunk_index:05d}"
    data = await file.read()
    chunk_path.write_bytes(data)
    return {"upload_id": upload_id, "chunk_index": chunk_index, "bytes_written": len(data)}


@app.post("/api/ingest/upload/complete")
def complete_chunk_upload(
    project_id: str = Form(...),
    upload_id: str = Form(...),
    filename: str = Form(...),
    total_chunks: int = Form(...),
    target_duration: int = Form(30),
    num_clips: int = Form(3),
) -> dict:
    try:
        ext = validate_upload_extension(filename)
        final_path = assemble_chunks(upload_id, total_chunks, ext)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    probe = probe_video(final_path)
    return _persist_source_and_discover(
        project_id=project_id,
        video_id=upload_id,
        source_type="upload",
        source_url=None,
        original_filename=filename,
        title=Path(filename).stem,
        file_path=str(final_path),
        duration_sec=probe["duration_sec"],
        width=probe["width"],
        height=probe["height"],
        fps=probe["fps"],
        target_duration=target_duration,
        num_clips=max(1, min(20, num_clips)),
    )


def _persist_source_and_discover(
    project_id: str,
    video_id: str,
    source_type: str,
    source_url: str | None,
    original_filename: str | None,
    title: str,
    file_path: str,
    duration_sec: float,
    width: int,
    height: int,
    fps: float,
    target_duration: int = 30,
    num_clips: int = 3,
) -> dict:
    fp = Path(file_path)
    try:
        words = transcribe_with_word_timestamps(fp) if fp.exists() else []
    except Exception:
        words = []
    silence_gaps = detect_silence_gaps(fp) if fp.exists() else []
    candidates = discover_viral_clips(
        words,
        max(duration_sec, 10.0),
        title,
        target_duration=target_duration,
        num_clips=num_clips,
    )

    with get_conn() as conn:
        # Ensure project exists
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            conn.execute(
                "INSERT INTO projects (id, name) VALUES (?, ?)",
                (project_id, "Default Project"),
            )

        conn.execute(
            """
            INSERT INTO source_videos (
                id, project_id, source_type, source_url, original_filename,
                title, file_path, duration_sec, width, height, fps,
                transcript_json, energy_spikes_json, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready')
            """,
            (
                video_id,
                project_id,
                source_type,
                source_url,
                original_filename,
                title,
                file_path,
                duration_sec,
                width,
                height,
                fps,
                json.dumps(words),
                json.dumps(silence_gaps),
            ),
        )

        created_clips = []
        import subprocess
        for c in candidates:
            clip_id = str(uuid.uuid4())
            clip_mp4 = MEDIA_CLIPS_DIR / f"{clip_id}.mp4"
            thumb_jpg = MEDIA_THUMBS_DIR / f"{clip_id}.jpg"
            export_path_str: str | None = None

            if fp.exists():
                try:
                    slice_cmd = [
                        "ffmpeg", "-y",
                        "-ss", str(c["start_sec"]),
                        "-to", str(c["end_sec"]),
                        "-i", str(fp),
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
                        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                        "-c:a", "aac", "-b:a", "128k",
                        str(clip_mp4),
                    ]
                    r = subprocess.run(slice_cmd, capture_output=True, text=True, timeout=120)
                    if r.returncode == 0 and clip_mp4.exists():
                        export_path_str = str(clip_mp4)
                except Exception:
                    pass

                try:
                    thumb_time = min(max(0.0, float(duration_sec) - 0.5), float(c["start_sec"]) + 1.0)
                    thumb_cmd = [
                        "ffmpeg", "-y",
                        "-ss", str(round(thumb_time, 2)),
                        "-i", str(fp),
                        "-frames:v", "1", "-q:v", "2",
                        str(thumb_jpg),
                    ]
                    subprocess.run(thumb_cmd, capture_output=True, text=True, timeout=30)
                except Exception:
                    pass

            conn.execute(
                """
                INSERT INTO clips (
                    id, project_id, source_video_id, title, opening_hook, rationale,
                    hook_score, start_sec, end_sec, aspect_ratio, focus_mode, export_path
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '9:16', 'auto_speaker', ?)
                """,
                (
                    clip_id,
                    project_id,
                    video_id,
                    c["title"],
                    c["opening_hook"],
                    c["rationale"],
                    c["hook_score"],
                    c["start_sec"],
                    c["end_sec"],
                    export_path_str,
                ),
            )
            row = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
            created_clips.append(_clip_row_to_dict(row))

    return {"source_video_id": video_id, "title": title, "duration_sec": duration_sec, "clips": created_clips}


def _clip_row_to_dict(row) -> dict:
    d = dict(row)
    d["crop_keyframes"] = json.loads(d.pop("crop_keyframes_json", "[]") or "[]")
    d["captions_enabled"] = bool(d["captions_enabled"])
    d["word_highlight"] = bool(d["word_highlight"])
    d["trim_silence"] = bool(d["trim_silence"])
    d["punch_zoom"] = bool(d["punch_zoom"])
    d["loudnorm_enabled"] = bool(d["loudnorm_enabled"])
    clip_mp4 = MEDIA_CLIPS_DIR / f"{d['id']}.mp4"
    thumb_jpg = MEDIA_THUMBS_DIR / f"{d['id']}.jpg"
    d["video_url"] = f"/media/clips/{d['id']}.mp4" if clip_mp4.exists() else None
    d["thumbnail_url"] = f"/media/thumbs/{d['id']}.jpg" if thumb_jpg.exists() else None
    return d


# --- Clips ---
@app.get("/api/clips")
def list_clips(project_id: str | None = None) -> list[dict]:
    with get_conn() as conn:
        if project_id:
            rows = conn.execute(
                "SELECT * FROM clips WHERE project_id = ? ORDER BY hook_score DESC, created_at DESC",
                (project_id,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM clips ORDER BY hook_score DESC, created_at DESC").fetchall()
    return [_clip_row_to_dict(r) for r in rows]


@app.patch("/api/clips/{clip_id}")
def update_clip(clip_id: str, payload: ClipUpdate) -> dict:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Clip not found")
        source = conn.execute(
            "SELECT duration_sec FROM source_videos WHERE id = ?", (row["source_video_id"],)
        ).fetchone()
        duration = float(source["duration_sec"]) if source else max(float(row["end_sec"]), 60.0)

        new_start = payload.start_sec if payload.start_sec is not None else float(row["start_sec"])
        new_end = payload.end_sec if payload.end_sec is not None else float(row["end_sec"])
        cs, ce = clamp_timestamps(new_start, new_end, duration)

        updates = {
            "title": payload.title if payload.title is not None else row["title"],
            "opening_hook": payload.opening_hook if payload.opening_hook is not None else row["opening_hook"],
            "start_sec": cs,
            "end_sec": ce,
            "aspect_ratio": payload.aspect_ratio if payload.aspect_ratio is not None else row["aspect_ratio"],
            "focus_mode": payload.focus_mode if payload.focus_mode is not None else row["focus_mode"],
            "crop_keyframes_json": (
                json.dumps([kf.model_dump() for kf in payload.crop_keyframes])
                if payload.crop_keyframes is not None
                else row["crop_keyframes_json"]
            ),
            "captions_enabled": int(payload.captions_enabled) if payload.captions_enabled is not None else row["captions_enabled"],
            "word_highlight": int(payload.word_highlight) if payload.word_highlight is not None else row["word_highlight"],
            "trim_silence": int(payload.trim_silence) if payload.trim_silence is not None else row["trim_silence"],
            "punch_zoom": int(payload.punch_zoom) if payload.punch_zoom is not None else row["punch_zoom"],
            "loudnorm_enabled": int(payload.loudnorm_enabled) if payload.loudnorm_enabled is not None else row["loudnorm_enabled"],
        }
        conn.execute(
            """
            UPDATE clips SET
                title=:title, opening_hook=:opening_hook, start_sec=:start_sec, end_sec=:end_sec,
                aspect_ratio=:aspect_ratio, focus_mode=:focus_mode,
                crop_keyframes_json=:crop_keyframes_json,
                captions_enabled=:captions_enabled, word_highlight=:word_highlight,
                trim_silence=:trim_silence, punch_zoom=:punch_zoom,
                loudnorm_enabled=:loudnorm_enabled, updated_at=datetime('now')
            WHERE id=:id
            """,
            {**updates, "id": clip_id},
        )
        updated = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
    return _clip_row_to_dict(updated)


@app.delete("/api/clips/{clip_id}")
def delete_clip(clip_id: str) -> dict:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT export_path, srt_path FROM clips WHERE id = ?", (clip_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Clip not found")
        conn.execute("DELETE FROM clips WHERE id = ?", (clip_id,))
    for key in ("export_path", "srt_path"):
        if row[key]:
            Path(row[key]).unlink(missing_ok=True)
    return {"deleted": True, "id": clip_id}


@app.delete("/api/clips")
def clear_all_clips() -> dict:
    with get_conn() as conn:
        rows = conn.execute("SELECT export_path, srt_path FROM clips").fetchall()
        count = len(rows)
        conn.execute("DELETE FROM clips")
    for row in rows:
        for key in ("export_path", "srt_path"):
            if row[key]:
                Path(row[key]).unlink(missing_ok=True)
    return {"deleted": True, "count": count}


def _words_to_segments(words: list[dict], chunk_size: int = 4) -> list[dict]:
    segments = []
    for idx in range(0, len(words), chunk_size):
        chunk = words[idx:idx + chunk_size]
        if not chunk:
            continue
        start = float(chunk[0].get("start", 0.0))
        end = max(start + 0.15, float(chunk[-1].get("end", start + 0.5)))
        segments.append(
            {
                "id": f"seg-{idx // chunk_size + 1}",
                "start": round(start, 2),
                "end": round(end, 2),
                "text": " ".join(str(w.get("word", "")).strip() for w in chunk).strip(),
                "words": chunk,
            }
        )
    return segments


def _transcribe_clip_audio(clip_id: str, source_video_id: str) -> tuple[list[dict], list[dict]]:
    import subprocess

    clip_mp4 = MEDIA_CLIPS_DIR / f"{clip_id}.mp4"
    raw_mp4 = MEDIA_CLIPS_DIR / f"{clip_id}_raw.mp4"
    audio_src = raw_mp4 if raw_mp4.exists() else clip_mp4
    if not audio_src.exists():
        raise HTTPException(status_code=404, detail="Clip MP4 not found for transcription.")

    wav_path = EXPORTS_DIR / f"{clip_id}_16k.wav"
    cmd = [
        "ffmpeg", "-y",
        "-i", str(audio_src),
        "-vn", "-ac", "1", "-ar", "16000",
        str(wav_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    target = wav_path if (res.returncode == 0 and wav_path.exists()) else audio_src

    try:
        words = transcribe_with_word_timestamps(target)
    finally:
        wav_path.unlink(missing_ok=True)

    segments = _words_to_segments(words)
    with get_conn() as conn:
        conn.execute(
            "UPDATE source_videos SET transcript_json = ? WHERE id = ?",
            (json.dumps(words), source_video_id),
        )
    return segments, words


@app.post("/api/clips/{clip_id}/transcribe")
def transcribe_clip_endpoint(clip_id: str) -> dict:
    """Extract 16kHz mono audio from the clip MP4 and run faster-whisper word-level transcription."""
    with get_conn() as conn:
        clip = conn.execute(
            "SELECT id, source_video_id FROM clips WHERE id = ?", (clip_id,)
        ).fetchone()
        if not clip:
            raise HTTPException(status_code=404, detail="Clip not found")

    segments, words = _transcribe_clip_audio(clip_id, clip["source_video_id"])
    return {"clip_id": clip_id, "segments": segments, "words": words}


@app.post("/api/clips/{clip_id}/captions")
def update_clip_captions(clip_id: str, payload: dict) -> dict:
    """Save user-edited caption segments/style, burn into MP4 with relative Windows-safe libass paths."""
    import subprocess
    import time
    from .services.caption_presets import build_ass_from_segments

    style_id = str(payload.get("preset") or payload.get("style_id") or "brown_bold")
    placement = str(payload.get("placement", "bottom"))
    resolution = str(payload.get("resolution") or "1080p").strip() or "1080p"
    if resolution not in ("480p", "720p", "1080p"):
        resolution = "1080p"
    caption_scale = float(payload.get("caption_scale", 1.0))
    trim_dead_air = bool(payload.get("trim_dead_air", False))
    dynamic_zoom = bool(payload.get("dynamic_zoom", False))
    requested_ratio = payload.get("aspect_ratio")
    segments = payload.get("segments") or []

    preset_alias = {
        "bold": "viral_impact",
        "bubble": "pop_display",
        "slanted": "editorial_serif",
        "outline": "pop_display",
        "typewriter": "typewriter_tech",
        "glow": "clean_podcast",
    }
    resolved_style = preset_alias.get(style_id.lower(), style_id)

    with get_conn() as conn:
        clip = conn.execute("SELECT id, source_video_id, aspect_ratio, export_path FROM clips WHERE id = ?", (clip_id,)).fetchone()
        if not clip:
            raise HTTPException(status_code=404, detail="Clip not found")

    captions_enabled = bool(payload.get("enabled", True))
    if captions_enabled:
        if not segments:
            segments, _ = _transcribe_clip_audio(clip_id, clip["source_video_id"])
        if not segments:
            raise HTTPException(status_code=422, detail="No speech detected in clip audio.")

    res_map = {
        "9:16": {"480p": (480, 854), "720p": (720, 1280), "1080p": (1080, 1920)},
        "1:1": {"480p": (480, 480), "720p": (720, 720), "1080p": (1080, 1080)},
        "16:9": {"480p": (854, 480), "720p": (1280, 720), "1080p": (1920, 1080)},
    }
    ratio_key = requested_ratio if requested_ratio in res_map else (clip["aspect_ratio"] if clip["aspect_ratio"] in res_map else "9:16")
    width, height = res_map[ratio_key].get(resolution, res_map[ratio_key]["1080p"])

    ass_path = EXPORTS_DIR / f"{clip_id}.ass"
    srt_path = EXPORTS_DIR / f"{clip_id}.srt"
    ass_lines = 0
    if captions_enabled and segments:
        ass_content = build_ass_from_segments(
            segments,
            style_id=resolved_style,
            placement=placement,
            width=width,
            height=height,
            caption_scale=caption_scale,
        )
        ass_path.write_text(ass_content, encoding="utf-8")
        ass_lines = sum(1 for ln in ass_content.splitlines() if ln.startswith("Dialogue:"))
        if ass_lines == 0:
            raise HTTPException(status_code=422, detail="Generated ASS file has 0 dialogue events.")
        flat_words = [w for seg in segments for w in (seg.get("words") or [])]
        if flat_words:
            srt_path.write_text(build_srt_from_words(flat_words, 0.0, 99999.0), encoding="utf-8")

    # Always render from the clean uncaptioned source copy so old burned text NEVER stacks
    clip_mp4 = MEDIA_CLIPS_DIR / f"{clip_id}.mp4"
    raw_mp4 = MEDIA_CLIPS_DIR / f"{clip_id}_raw.mp4"
    if clip_mp4.exists() and not raw_mp4.exists():
        import shutil
        shutil.copy2(clip_mp4, raw_mp4)
    source_mp4 = raw_mp4 if raw_mp4.exists() else clip_mp4

    burned = False
    vf = ""
    if source_mp4.exists():
        rel_in = source_mp4.relative_to(BASE_DIR).as_posix()
        temp_out = MEDIA_CLIPS_DIR / f"{clip_id}_export.mp4"
        rel_out = temp_out.relative_to(BASE_DIR).as_posix()

        scale_w = int(width * 1.10) if dynamic_zoom else width
        scale_h = int(height * 1.10) if dynamic_zoom else height
        vf_parts = [
            f"scale={scale_w}:{scale_h}:force_original_aspect_ratio=increase",
            f"crop={width}:{height}",
        ]
        if captions_enabled and ass_lines > 0:
            rel_ass = ass_path.relative_to(BASE_DIR).as_posix()
            vf_parts.append(f"ass='{rel_ass}':fontsdir='fonts'")
        vf = ",".join(vf_parts)

        burn_cmd = [
            "ffmpeg", "-y",
            "-i", rel_in,
            "-vf", vf,
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        ]
        if trim_dead_air:
            burn_cmd.extend(["-af", "silenceremove=stop_periods=-1:stop_duration=0.45:stop_threshold=-35dB"])
        burn_cmd.extend(["-c:a", "aac", "-b:a", "128k", rel_out])

        res = subprocess.run(burn_cmd, cwd=str(BASE_DIR), capture_output=True, text=True, timeout=180)
        if res.returncode != 0:
            raise HTTPException(status_code=500, detail=f"FFmpeg caption burn failed: {(res.stderr or '')[-400:]}")
        if temp_out.exists():
            temp_out.replace(clip_mp4)
            burned = True

    print(
        f"[RENDER] clip={clip_id} res={resolution} ratio={ratio_key} ranges={ass_lines} out={clip_mp4}",
        flush=True,
    )

    with get_conn() as conn:
        conn.execute(
            "UPDATE clips SET captions_enabled = 1, srt_path = ?, updated_at = datetime('now') WHERE id = ?",
            (str(srt_path) if srt_path.exists() else None, clip_id),
        )

    ts = int(time.time() * 1000)
    return {
        "clip_id": clip_id,
        "style_id": resolved_style,
        "resolution": resolution,
        "placement": placement,
        "burned": burned,
        "ranges_burned": ass_lines,
        "video_url": f"/media/clips/{clip_id}.mp4?v={ts}" if clip_mp4.exists() else None,
        "ass_path": str(ass_path),
        "srt_path": str(srt_path) if srt_path.exists() else None,
        "segments_count": len(segments),
    }


@app.patch("/api/jobs/{job_id}/transcript")
def patch_job_transcript(job_id: str, payload: dict) -> dict:
    """Persist user-edited transcript segments for a job's source video."""
    segments = payload.get("segments") or []
    flat_words = [w for seg in segments for w in (seg.get("words") or [])]

    with get_conn() as conn:
        job = conn.execute("SELECT clip_id FROM render_jobs WHERE id = ?", (job_id,)).fetchone()
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
        clip = conn.execute("SELECT source_video_id FROM clips WHERE id = ?", (job["clip_id"],)).fetchone()
        if clip:
            conn.execute(
                "UPDATE source_videos SET transcript_json = ? WHERE id = ?",
                (json.dumps(flat_words), clip["source_video_id"]),
            )
    return {"job_id": job_id, "words_updated": len(flat_words)}


@app.get("/api/clips/{clip_id}/srt")
def download_clip_srt(clip_id: str) -> PlainTextResponse:
    with get_conn() as conn:
        clip = conn.execute("SELECT * FROM clips WHERE id = ?", (clip_id,)).fetchone()
        if not clip:
            raise HTTPException(status_code=404, detail="Clip not found")
        source = conn.execute(
            "SELECT transcript_json FROM source_videos WHERE id = ?", (clip["source_video_id"],)
        ).fetchone()
    words = json.loads(source["transcript_json"] or "[]") if source else []
    srt = build_srt_from_words(words, float(clip["start_sec"]), float(clip["end_sec"]))
    return PlainTextResponse(
        content=srt or "1\n00:00:00,000 --> 00:00:02,000\n(No transcript available)\n",
        headers={"Content-Disposition": f'attachment; filename="{clip_id}.srt"'},
    )


# --- Render Queue & Batch ZIP ---
@app.post("/api/clips/{clip_id}/render")
def enqueue_render(clip_id: str) -> dict:
    with get_conn() as conn:
        clip = conn.execute("SELECT id FROM clips WHERE id = ?", (clip_id,)).fetchone()
        if not clip:
            raise HTTPException(status_code=404, detail="Clip not found")
    return job_queue.enqueue_render(clip_id)


@app.get("/api/jobs")
def list_jobs() -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM render_jobs ORDER BY created_at DESC LIMIT 50").fetchall()
    return [dict(r) for r in rows]


@app.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str) -> dict:
    try:
        return job_queue.cancel(job_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Job not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.post("/api/jobs/{job_id}/retry")
def retry_job(job_id: str) -> dict:
    try:
        return job_queue.retry(job_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Job not found")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.get("/api/exports/{clip_id}")
def download_export(clip_id: str) -> FileResponse:
    with get_conn() as conn:
        clip = conn.execute("SELECT export_path FROM clips WHERE id = ?", (clip_id,)).fetchone()
    if not clip or not clip["export_path"] or not Path(clip["export_path"]).exists():
        raise HTTPException(status_code=404, detail="Rendered export not found")
    p = Path(clip["export_path"])
    return FileResponse(p, media_type="video/mp4", filename=p.name)


@app.post("/api/exports/batch-zip")
def batch_zip_export(payload: BatchExportRequest) -> StreamingResponse:
    buf = io.BytesIO()
    with get_conn() as conn:
        placeholders = ",".join("?" for _ in payload.clip_ids)
        rows = conn.execute(
            f"SELECT id, title, export_path, srt_path FROM clips WHERE id IN ({placeholders})",
            payload.clip_ids,
        ).fetchall()

    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        added = 0
        for row in rows:
            if row["export_path"] and Path(row["export_path"]).exists():
                p = Path(row["export_path"])
                zf.write(p, arcname=p.name)
                added += 1
            if row["srt_path"] and Path(row["srt_path"]).exists():
                sp = Path(row["srt_path"])
                zf.write(sp, arcname=sp.name)
        if added == 0:
            zf.writestr("README.txt", "No rendered clips found yet. Render clips before downloading ZIP.\n")

    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="clipforge_exports.zip"'},
    )
