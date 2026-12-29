"""YouTube URL validation/ingestion via yt-dlp and chunked local file upload helpers."""

import json
import logging
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

from ..config import ALLOWED_VIDEO_EXTENSIONS, BASE_DIR, CHUNKS_DIR, MAX_UPLOAD_BYTES, UPLOADS_DIR

logger = logging.getLogger("clipforge.ingest")

YTDLP_CMD = [sys.executable, "-m", "yt_dlp"]
_LAST_ERROR_RAW: str = ""
_ACTIVE_COOKIES_PATH: Path | None = None


def set_active_cookies_path(path: Path | None) -> None:
    global _ACTIVE_COOKIES_PATH
    _ACTIVE_COOKIES_PATH = path


def resolve_cookies_file() -> tuple[Path | None, str]:
    """Resolve active or YTDLP_COOKIES_FILE path (also checks backend/cookies.txt)."""
    if _ACTIVE_COOKIES_PATH and _ACTIVE_COOKIES_PATH.exists():
        return _ACTIVE_COOKIES_PATH, f"loaded: {_ACTIVE_COOKIES_PATH}"

    raw = (os.getenv("YT_COOKIES_FILE") or os.getenv("YTDLP_COOKIES_FILE") or "").strip()
    if raw:
        p = Path(raw)
        if not p.is_absolute():
            p = (BASE_DIR / p).resolve()
        if p.exists() and p.is_file():
            return p, f"loaded: {p}"
        return None, f"missing: {p}"

    default_cookie = (BASE_DIR / "cookies.txt").resolve()
    if default_cookie.exists() and default_cookie.is_file():
        return default_cookie, f"loaded: {default_cookie}"

    return None, "not set"


def _detect_js_runtime() -> str | None:
    """Prefer deno (yt-dlp default), otherwise node or bun."""
    for candidate in ("deno", "node", "bun"):
        if shutil.which(candidate):
            return candidate
    return None


def _js_runtime_args() -> list[str]:
    rt = _detect_js_runtime()
    return ["--js-runtimes", rt] if rt else []


def get_runtime_diagnostics() -> dict[str, Any]:
    """Check yt-dlp version, ffmpeg availability, JS runtime, PO token provider, and cookie file details."""
    ytdlp_ver = "missing"
    try:
        r = subprocess.run([*YTDLP_CMD, "--version"], capture_output=True, text=True, timeout=10)
        if r.returncode == 0:
            ytdlp_ver = r.stdout.strip()
    except Exception:
        pass

    js_runtime = _detect_js_runtime()

    pot_providers = "none detected"
    try:
        pr = subprocess.run(
            [*YTDLP_CMD, "-v", "--simulate", "--skip-download", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        for line in (pr.stderr or "").splitlines():
            if "PO Token Providers" in line:
                pot_providers = line.strip()
                break
    except Exception:
        pass

    cookie_path, cookies_status = resolve_cookies_file()
    line_count = 0
    if cookie_path and cookie_path.exists():
        try:
            line_count = sum(1 for _ in cookie_path.open("r", encoding="utf-8", errors="ignore"))
        except Exception:
            line_count = 0

    return {
        "python": sys.executable,
        "yt_dlp_version": ytdlp_ver,
        "ffmpeg_available": shutil.which("ffmpeg") is not None,
        "js_runtime": js_runtime or "none",
        "pot_providers": pot_providers,
        "cookies_file_path": str(cookie_path) if cookie_path else None,
        "exists": cookie_path is not None and cookie_path.exists(),
        "line_count": line_count,
        "cookies_file": cookies_status,
        "cookies_from_browser": (os.getenv("YT_COOKIES_FROM_BROWSER") or os.getenv("YTDLP_COOKIES_FROM_BROWSER") or "").strip() or "not set",
        "last_error_raw": _LAST_ERROR_RAW[-400:] if _LAST_ERROR_RAW else None,
    }

YOUTUBE_REGEX = re.compile(
    r"^(https?://)?(www\.|m\.)?(youtube\.com/(watch\?v=|shorts/|live/)|youtu\.be/)[\w\-]{11}"
)


def validate_youtube_url(url: str) -> str:
    cleaned = url.strip()
    if not YOUTUBE_REGEX.match(cleaned):
        raise ValueError(
            "Invalid YouTube URL. Please provide a valid youtube.com/watch?v=, shorts/, or youtu.be/ link."
        )
    return cleaned


def probe_video(file_path: Path) -> dict[str, Any]:
    """Extract duration, resolution, and fps using ffprobe if available."""
    default = {"duration_sec": 60.0, "width": 1920, "height": 1080, "fps": 30.0}
    try:
        cmd = [
            "ffprobe",
            "-v", "error",
            "-select_streams", "v:0",
            "-show_entries", "stream=width,height,r_frame_rate:format=duration",
            "-of", "json",
            str(file_path),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
        if res.returncode != 0:
            return default
        data = json.loads(res.stdout)
        streams = data.get("streams") or []
        fmt = data.get("format") or {}
        width = int(streams[0].get("width", 1920)) if streams else 1920
        height = int(streams[0].get("height", 1080)) if streams else 1080
        duration = float(fmt.get("duration", 60.0))
        fps_raw = streams[0].get("r_frame_rate", "30/1") if streams else "30/1"
        if "/" in str(fps_raw):
            num, den = str(fps_raw).split("/", 1)
            fps = float(num) / float(den) if float(den) != 0 else 30.0
        else:
            fps = float(fps_raw)
        return {
            "duration_sec": round(duration, 3),
            "width": width,
            "height": height,
            "fps": round(fps, 3),
        }
    except Exception:
        return default


def _friendly_ytdlp_error(stderr: str) -> str:
    global _LAST_ERROR_RAW
    _LAST_ERROR_RAW = (stderr or "").strip()
    err = _LAST_ERROR_RAW.lower()
    cookie_path, _ = resolve_cookies_file()

    if "sabr" in err or "only images are available" in err or "requested format is not available" in err:
        return "YouTube SABR/format restriction — retrying alternate player client failed. Try again or upload the file directly."
    if "dpapi" in err or "could not copy chrome cookie" in err or "failed to decrypt" in err:
        return "browser cookie locked/encrypted: Chrome DPAPI blocked access. Upload a Netscape cookies.txt file instead."
    if "private" in err:
        return "Private/unavailable: This YouTube video is private."
    if "age" in err or "sign in" in err or "confirm you're not a bot" in err:
        if cookie_path is not None:
            return "cookies expired or invalid: YouTube still requested sign-in. Re-export cookies.txt and upload it."
        return "cookies.txt missing: YouTube bot check active. Upload cookies.txt or use Upload Video."
    if "drm" in err or "protected" in err:
        return "DRM-protected: This video cannot be downloaded. Try uploading the file directly."
    if "unavailable" in err:
        return "Private/unavailable: This YouTube video has been removed or is unavailable."
    if "429" in err or "too many requests" in err:
        return "YouTube rate-limit / IP flag (HTTP 429): Wait a moment, disable VPN, or use Upload Video."
    if "js runtime" in err or "ejs" in err:
        return "Format/JS runtime missing: Install Node 22+/Deno or update yt-dlp[default,curl-cffi], or upload directly."
    if "403" in err or "forbidden" in err:
        return "YouTube rate-limit / IP flag (HTTP 403): Stream blocked after client fallbacks. Upload cookies.txt or use Upload Video."
    return "Could not download this YouTube video. Check server logs or try uploading the file directly."


def _cookie_args() -> list[str]:
    cookies_path, _ = resolve_cookies_file()
    if cookies_path is not None:
        return ["--cookies", str(cookies_path)]
    cookies_browser = (os.getenv("YT_COOKIES_FROM_BROWSER") or os.getenv("YTDLP_COOKIES_FROM_BROWSER") or "").strip()
    if cookies_browser:
        return ["--cookies-from-browser", cookies_browser]
    return []


def _parse_time_to_seconds(value: str | None) -> float | None:
    if not value or not value.strip():
        return None
    parts = value.strip().split(":")
    try:
        if len(parts) == 1:
            return max(0.0, float(parts[0]))
        if len(parts) == 2:
            return max(0.0, int(parts[0]) * 60 + float(parts[1]))
        if len(parts) == 3:
            return max(0.0, int(parts[0]) * 3600 + int(parts[1]) * 60 + float(parts[2]))
    except ValueError:
        return None
    return None


def download_youtube_video(
    url: str,
    video_id: str,
    source_start: str | None = None,
    source_end: str | None = None,
) -> dict[str, Any]:
    """Download a YouTube video via yt-dlp with 429-safe subtitle handling and clean errors."""
    validate_youtube_url(url)
    output_template = str(UPLOADS_DIR / f"{video_id}.%(ext)s")

    # Step 1: Bypass SABR by trying NO cookies first on alternate player clients
    fmt_1080 = "bv*[height<=1080]+ba/b[height<=1080]/b"
    attempts: list[tuple[str | None, str, bool]] = [
        ("tv,web_safari", fmt_1080, False),
        ("mweb,android", fmt_1080, False),
        ("tv,mweb", fmt_1080, True),
    ]

    cookie_flags = _cookie_args()
    js_flags = _js_runtime_args()
    section_flags: list[str] = []
    start_s = _parse_time_to_seconds(source_start)
    end_s = _parse_time_to_seconds(source_end)
    if start_s is not None or end_s is not None:
        sec_start = start_s if start_s is not None else 0.0
        sec_end = end_s if end_s is not None else 99999.0
        if sec_end > sec_start:
            section_flags = ["--download-sections", f"*{int(sec_start)}-{int(sec_end)}"]

    last_stderr = ""
    proc = None
    final_path = UPLOADS_DIR / f"{video_id}.mp4"

    for client, fmt, use_cookies in attempts:
        cmd = [
            *YTDLP_CMD,
            "--no-playlist",
            "--force-ipv4",
            "--sleep-requests", "1",
            *js_flags,
            "-f", fmt,
            "--merge-output-format", "mp4",
            "--no-write-auto-sub",
            "--no-write-sub",
            "--print-json",
            "-o", output_template,
            *(cookie_flags if use_cookies else []),
            *section_flags,
        ]
        if client:
            cmd.extend(["--extractor-args", f"youtube:player_client={client}"])
        cmd.append(url)

        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        except FileNotFoundError:
            raise RuntimeError(
                'yt-dlp is not installed in the active venv. Run: python -m pip install -U "yt-dlp[default,curl-cffi]"'
            )

        if not final_path.exists():
            matches = [m for m in UPLOADS_DIR.glob(f"{video_id}.*") if m.suffix.lower() in ALLOWED_VIDEO_EXTENSIONS]
            final_path = matches[0] if matches else final_path

        if proc.returncode == 0 or final_path.exists():
            break

        last_stderr = proc.stderr or ""
        logger.warning("yt-dlp attempt failed (client=%s): %s", client or "default", last_stderr[-600:])

    if not final_path.exists():
        logger.error("All yt-dlp attempts failed for %s: %s", url, last_stderr[-800:])
        raise ValueError(_friendly_ytdlp_error(last_stderr))

    # Step 2: Best-effort optional single-language subtitle fetch (never fails the job)
    try:
        sub_cmd = [
            *YTDLP_CMD,
            "--no-playlist",
            "--force-ipv4",
            "--ignore-errors",
            "--sleep-subtitles", "5",
            "--sleep-requests", "1",
            "--skip-download",
            "--write-auto-sub",
            "--sub-langs", "en",
            "-o", output_template,
            *cookie_flags,
            url,
        ]
        subprocess.run(sub_cmd, capture_output=True, text=True, timeout=60)
    except Exception:
        # Silently fall back to local faster-whisper transcription
        pass

    title = f"YouTube Video {video_id}"
    try:
        json_lines = [ln for ln in proc.stdout.splitlines() if ln.strip().startswith("{")]
        if json_lines:
            meta = json.loads(json_lines[-1])
            title = meta.get("title") or title
    except Exception:
        pass

    probe = probe_video(final_path)
    return {
        "title": title,
        "file_path": str(final_path),
        **probe,
    }


def validate_upload_extension(filename: str) -> str:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_VIDEO_EXTENSIONS))
        raise ValueError(f"Unsupported file format '{ext}'. Allowed formats: {allowed}")
    return ext


def validate_upload_size(total_size: int) -> None:
    if total_size <= 0 or total_size > MAX_UPLOAD_BYTES:
        raise ValueError(f"Upload size must be between 1 byte and {MAX_UPLOAD_BYTES} bytes.")


def get_chunk_dir(upload_id: str) -> Path:
    d = CHUNKS_DIR / upload_id
    d.mkdir(parents=True, exist_ok=True)
    return d


def assemble_chunks(upload_id: str, total_chunks: int, ext: str) -> Path:
    chunk_dir = get_chunk_dir(upload_id)
    dest = UPLOADS_DIR / f"{upload_id}{ext}"
    with dest.open("wb") as out:
        for i in range(total_chunks):
            part = chunk_dir / f"chunk_{i:05d}"
            if not part.exists():
                raise ValueError(f"Missing chunk {i} of {total_chunks}")
            out.write(part.read_bytes())
    # Clean up chunks after successful assembly
    for part in chunk_dir.glob("chunk_*"):
        part.unlink(missing_ok=True)
    chunk_dir.rmdir()
    return dest
