import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from .config import DB_PATH

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS source_videos (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('youtube', 'upload')),
    source_url TEXT,
    original_filename TEXT,
    title TEXT NOT NULL,
    file_path TEXT NOT NULL,
    duration_sec REAL NOT NULL DEFAULT 0,
    width INTEGER NOT NULL DEFAULT 1920,
    height INTEGER NOT NULL DEFAULT 1080,
    fps REAL NOT NULL DEFAULT 30.0,
    transcript_json TEXT NOT NULL DEFAULT '[]',
    energy_spikes_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ingesting', 'transcribing', 'ready', 'failed')),
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS clips (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    source_video_id TEXT NOT NULL,
    title TEXT NOT NULL,
    opening_hook TEXT NOT NULL DEFAULT '',
    rationale TEXT NOT NULL DEFAULT '',
    hook_score INTEGER NOT NULL DEFAULT 75 CHECK (hook_score BETWEEN 0 AND 100),
    start_sec REAL NOT NULL,
    end_sec REAL NOT NULL,
    aspect_ratio TEXT NOT NULL DEFAULT '9:16' CHECK (aspect_ratio IN ('9:16', '1:1', '16:9')),
    focus_mode TEXT NOT NULL DEFAULT 'auto_speaker'
        CHECK (focus_mode IN ('auto_speaker', 'screen_focus', 'split_stack', 'manual_override')),
    crop_keyframes_json TEXT NOT NULL DEFAULT '[]',
    captions_enabled INTEGER NOT NULL DEFAULT 1,
    word_highlight INTEGER NOT NULL DEFAULT 1,
    trim_silence INTEGER NOT NULL DEFAULT 0,
    punch_zoom INTEGER NOT NULL DEFAULT 1,
    loudnorm_enabled INTEGER NOT NULL DEFAULT 1,
    export_path TEXT,
    srt_path TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (source_video_id) REFERENCES source_videos(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS render_jobs (
    id TEXT PRIMARY KEY,
    clip_id TEXT NOT NULL,
    job_type TEXT NOT NULL DEFAULT 'render' CHECK (job_type IN ('ingest', 'transcribe', 'discover', 'render')),
    status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
    progress REAL NOT NULL DEFAULT 0.0 CHECK (progress BETWEEN 0.0 AND 100.0),
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    error_message TEXT,
    output_path TEXT,
    ffmpeg_cmd TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (clip_id) REFERENCES clips(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_source_videos_project ON source_videos(project_id);
CREATE INDEX IF NOT EXISTS idx_clips_source ON clips(source_video_id);
CREATE INDEX IF NOT EXISTS idx_render_jobs_clip ON render_jobs(clip_id);
CREATE INDEX IF NOT EXISTS idx_render_jobs_status ON render_jobs(status);
"""


def init_db(db_path: Path = DB_PATH) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        # Safe migration: add user_id column to clips if it doesn't exist yet
        cols = [row[1] for row in conn.execute("PRAGMA table_info(clips)").fetchall()]
        if "user_id" not in cols:
            conn.execute("ALTER TABLE clips ADD COLUMN user_id TEXT")
        conn.commit()


@contextmanager
def get_conn(db_path: Path = DB_PATH) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(db_path, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
