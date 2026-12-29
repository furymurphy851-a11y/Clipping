"""Background job state machine and SQLite-backed worker queue."""

import subprocess
import threading
import uuid
from pathlib import Path
from typing import Optional

from ..config import EXPORTS_DIR
from ..database import get_conn
from .ffmpeg_builder import RenderOptions, build_ffmpeg_command, build_srt_from_words
import json

VALID_TRANSITIONS: dict[str, set[str]] = {
    "queued": {"running", "cancelled"},
    "running": {"completed", "failed", "cancelled"},
    "failed": {"queued", "cancelled"},
    "completed": set(),
    "cancelled": {"queued"},
}


def can_transition(current: str, target: str) -> bool:
    return target in VALID_TRANSITIONS.get(current, set())


def assert_transition(current: str, target: str) -> None:
    if not can_transition(current, target):
        raise ValueError(f"Invalid job state transition: {current} -> {target}")


class JobQueue:
    """Lightweight single-worker thread queue persisted in SQLite."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cancelled: set[str] = set()
        self._worker_started = False

    def enqueue_render(self, clip_id: str) -> dict:
        job_id = str(uuid.uuid4())
        with get_conn() as conn:
            conn.execute(
                """
                INSERT INTO render_jobs (id, clip_id, job_type, status, progress)
                VALUES (?, ?, 'render', 'queued', 0.0)
                """,
                (job_id, clip_id),
            )
            row = conn.execute("SELECT * FROM render_jobs WHERE id = ?", (job_id,)).fetchone()
        self.ensure_worker()
        return dict(row)

    def transition(
        self,
        job_id: str,
        target_status: str,
        progress: Optional[float] = None,
        error_message: Optional[str] = None,
        output_path: Optional[str] = None,
        ffmpeg_cmd: Optional[str] = None,
        increment_attempts: bool = False,
    ) -> dict:
        with get_conn() as conn:
            row = conn.execute("SELECT * FROM render_jobs WHERE id = ?", (job_id,)).fetchone()
            if not row:
                raise KeyError(f"Job not found: {job_id}")
            assert_transition(row["status"], target_status)

            new_progress = progress if progress is not None else row["progress"]
            new_attempts = row["attempts"] + (1 if increment_attempts else 0)
            conn.execute(
                """
                UPDATE render_jobs
                SET status = ?, progress = ?, attempts = ?, error_message = ?,
                    output_path = COALESCE(?, output_path),
                    ffmpeg_cmd = COALESCE(?, ffmpeg_cmd),
                    updated_at = datetime('now')
                WHERE id = ?
                """,
                (
                    target_status,
                    new_progress,
                    new_attempts,
                    error_message,
                    output_path,
                    ffmpeg_cmd,
                    job_id,
                ),
            )
            updated = conn.execute("SELECT * FROM render_jobs WHERE id = ?", (job_id,)).fetchone()
        return dict(updated)

    def cancel(self, job_id: str) -> dict:
        with self._lock:
            self._cancelled.add(job_id)
        return self.transition(job_id, "cancelled")

    def retry(self, job_id: str) -> dict:
        with self._lock:
            self._cancelled.discard(job_id)
        result = self.transition(job_id, "queued", progress=0.0, error_message=None)
        self.ensure_worker()
        return result

    def ensure_worker(self) -> None:
        with self._lock:
            if not self._worker_started:
                self._worker_started = True
                t = threading.Thread(target=self._run_loop, daemon=True)
                t.start()

    def _run_loop(self) -> None:
        import time
        while True:
            job_id = self._claim_next_job()
            if not job_id:
                time.sleep(0.75)
                continue
            self._execute_render_job(job_id)

    def _claim_next_job(self) -> Optional[str]:
        with get_conn() as conn:
            row = conn.execute(
                "SELECT id FROM render_jobs WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1"
            ).fetchone()
            if not row:
                return None
            return row["id"]

    def _execute_render_job(self, job_id: str) -> None:
        with self._lock:
            if job_id in self._cancelled:
                return
        try:
            self.transition(job_id, "running", progress=10.0, increment_attempts=True)
            with get_conn() as conn:
                job = conn.execute("SELECT * FROM render_jobs WHERE id = ?", (job_id,)).fetchone()
                clip = conn.execute("SELECT * FROM clips WHERE id = ?", (job["clip_id"],)).fetchone()
                if not clip:
                    raise ValueError("Clip no longer exists")
                source = conn.execute(
                    "SELECT * FROM source_videos WHERE id = ?", (clip["source_video_id"],)
                ).fetchone()
                if not source:
                    raise ValueError("Source video no longer exists")

            out_file = EXPORTS_DIR / f"{clip['id']}_{clip['aspect_ratio'].replace(':', 'x')}.mp4"
            srt_file: Optional[Path] = None
            transcript = json.loads(source["transcript_json"] or "[]")
            if clip["captions_enabled"] and transcript:
                srt_content = build_srt_from_words(transcript, clip["start_sec"], clip["end_sec"])
                if srt_content:
                    srt_file = EXPORTS_DIR / f"{clip['id']}.srt"
                    srt_file.write_text(srt_content, encoding="utf-8")

            opts = RenderOptions(
                input_path=source["file_path"],
                output_path=str(out_file),
                src_width=int(source["width"] or 1920),
                src_height=int(source["height"] or 1080),
                start_sec=float(clip["start_sec"]),
                end_sec=float(clip["end_sec"]),
                aspect_ratio=clip["aspect_ratio"],
                focus_mode=clip["focus_mode"],
                crop_keyframes=tuple(json.loads(clip["crop_keyframes_json"] or "[]")),
                captions_enabled=bool(clip["captions_enabled"]),
                word_highlight=bool(clip["word_highlight"]),
                srt_path=str(srt_file) if srt_file else None,
                trim_silence=bool(clip["trim_silence"]),
                punch_zoom=bool(clip["punch_zoom"]),
                loudnorm_enabled=bool(clip["loudnorm_enabled"]),
            )
            cmd = build_ffmpeg_command(opts)
            cmd_str = " ".join(cmd)

            with get_conn() as conn:
                conn.execute(
                    "UPDATE render_jobs SET progress = 35.0, ffmpeg_cmd = ?, updated_at = datetime('now') WHERE id = ?",
                    (cmd_str, job_id),
                )

            if not Path(source["file_path"]).exists():
                raise FileNotFoundError(f"Source video file not found: {source['file_path']}")

            proc = subprocess.run(cmd, capture_output=True, text=True)
            if proc.returncode != 0:
                raise RuntimeError(proc.stderr[-500:] if proc.stderr else "FFmpeg render failed")

            with get_conn() as conn:
                conn.execute(
                    "UPDATE clips SET export_path = ?, srt_path = ?, updated_at = datetime('now') WHERE id = ?",
                    (str(out_file), str(srt_file) if srt_file else None, clip["id"]),
                )

            self.transition(job_id, "completed", progress=100.0, output_path=str(out_file), ffmpeg_cmd=cmd_str)
        except Exception as exc:
            with self._lock:
                if job_id in self._cancelled:
                    return
            try:
                self.transition(job_id, "failed", error_message=str(exc)[:500])
            except Exception:
                pass


job_queue = JobQueue()
