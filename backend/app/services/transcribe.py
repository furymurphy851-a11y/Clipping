"""Word-level transcription (faster-whisper) and energy-spike/silence detection."""

from pathlib import Path
from typing import Any
import subprocess
import re

from ..config import WHISPER_MODEL


def transcribe_with_word_timestamps(file_path: Path) -> list[dict[str, Any]]:
    """Use faster-whisper for real word-level timestamps; raise a clear error if unavailable."""
    try:
        from faster_whisper import WhisperModel  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "faster-whisper is not installed. Run: pip install faster-whisper"
        ) from exc

    model = WhisperModel(WHISPER_MODEL, device="auto", compute_type="int8")
    segments, _ = model.transcribe(
        str(file_path),
        word_timestamps=True,
        condition_on_previous_text=False,
    )
    words: list[dict[str, Any]] = []
    for seg in segments:
        for w in seg.words or []:
            text = w.word.strip()
            if not text:
                continue
            words.append(
                {
                    "word": text,
                    "start": round(float(w.start), 3),
                    "end": round(float(w.end), 3),
                    "probability": round(float(getattr(w, "probability", 1.0)), 3),
                }
            )
    return words


def detect_silence_gaps(file_path: Path, noise_db: str = "-35dB", min_duration: float = 0.6) -> list[dict[str, float]]:
    """Detect silence ranges via ffmpeg silencedetect filter."""
    cmd = [
        "ffmpeg",
        "-i", str(file_path),
        "-af", f"silencedetect=noise={noise_db}:d={min_duration}",
        "-f", "null",
        "-",
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        output = proc.stderr or ""
        starts = [float(x) for x in re.findall(r"silence_start:\s*([0-9.]+)", output)]
        ends = [float(x) for x in re.findall(r"silence_end:\s*([0-9.]+)", output)]
        gaps = []
        for s, e in zip(starts, ends):
            gaps.append({"start": round(s, 3), "end": round(e, 3)})
        return gaps
    except Exception:
        return []
