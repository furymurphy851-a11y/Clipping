"""Dead-air & silence trimmer with FFmpeg silencedetect and timestamp remapping."""

from dataclasses import dataclass
from pathlib import Path
import re
import subprocess
from typing import Any, Sequence


@dataclass(frozen=True)
class TimeSegment:
    start: float
    end: float

    @property
    def duration(self) -> float:
        return max(0.0, round(self.end - self.start, 3))


def parse_silencedetect_output(stderr_text: str, total_duration: float) -> list[TimeSegment]:
    """Parse ffmpeg silencedetect stderr lines into silence TimeSegments."""
    starts = [float(x) for x in re.findall(r"silence_start:\s*([0-9.]+)", stderr_text)]
    ends = [float(x) for x in re.findall(r"silence_end:\s*([0-9.]+)", stderr_text)]
    segments: list[TimeSegment] = []
    for idx, s in enumerate(starts):
        e = ends[idx] if idx < len(ends) else total_duration
        s_clamped = max(0.0, min(s, total_duration))
        e_clamped = max(s_clamped, min(e, total_duration))
        if e_clamped > s_clamped:
            segments.append(TimeSegment(round(s_clamped, 3), round(e_clamped, 3)))
    return segments


def detect_silence_intervals(
    file_path: Path,
    total_duration: float,
    threshold_db: float = -35.0,
    min_pause_sec: float = 0.4,
) -> list[TimeSegment]:
    """Run ffmpeg silencedetect on a media file and return detected silence intervals."""
    cmd = [
        "ffmpeg",
        "-i", str(file_path),
        "-af", f"silencedetect=noise={threshold_db}dB:d={min_pause_sec}",
        "-f", "null",
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    return parse_silencedetect_output(proc.stderr or "", total_duration)


def silences_to_keep_segments(
    silences: Sequence[TimeSegment],
    total_duration: float,
    padding_sec: float = 0.10,
    min_keep_sec: float = 0.12,
) -> list[TimeSegment]:
    """Invert silence intervals into speech keep-segments with ease padding."""
    if total_duration <= 0:
        return []
    if not silences:
        return [TimeSegment(0.0, round(total_duration, 3))]

    sorted_sil = sorted(silences, key=lambda seg: seg.start)
    keeps: list[TimeSegment] = []
    cursor = 0.0

    for sil in sorted_sil:
        # Leave padding_sec after the previous speech and before the next speech
        keep_end = min(total_duration, sil.start + padding_sec)
        if keep_end - cursor >= min_keep_sec:
            keeps.append(TimeSegment(round(cursor, 3), round(keep_end, 3)))
        cursor = max(cursor, min(total_duration, sil.end - padding_sec))

    if total_duration - cursor >= min_keep_sec:
        keeps.append(TimeSegment(round(cursor, 3), round(total_duration, 3)))

    # Merge overlapping keep segments
    merged: list[TimeSegment] = []
    for seg in keeps:
        if merged and seg.start <= merged[-1].end:
            merged[-1] = TimeSegment(merged[-1].start, max(merged[-1].end, seg.end))
        else:
            merged.append(seg)
    return merged


def remap_timestamp(t: float, keep_segments: Sequence[TimeSegment]) -> float | None:
    """Map an original timestamp to the trimmed timeline. Returns None if inside a cut."""
    offset = 0.0
    for seg in keep_segments:
        if t < seg.start:
            return None
        if seg.start <= t <= seg.end:
            return round(offset + (t - seg.start), 3)
        offset += seg.duration
    return None


def remap_words_to_trimmed_timeline(
    words: Sequence[dict[str, Any]],
    keep_segments: Sequence[TimeSegment],
) -> list[dict[str, Any]]:
    """Remap faster-whisper word timestamps so captions stay 100% locked after dead-air cuts."""
    remapped: list[dict[str, Any]] = []
    for w in words:
        s = float(w.get("start", 0.0))
        e = float(w.get("end", s))
        new_s = remap_timestamp(s, keep_segments)
        new_e = remap_timestamp(e, keep_segments)
        if new_s is None and new_e is None:
            continue
        final_s = new_s if new_s is not None else max(0.0, (new_e or 0.1) - 0.1)
        final_e = new_e if new_e is not None else final_s + max(0.1, e - s)
        remapped.append(
            {
                **w,
                "start": round(final_s, 3),
                "end": round(max(final_s + 0.05, final_e), 3),
            }
        )
    return remapped


def remap_keyframes_to_trimmed_timeline(
    keyframes: Sequence[dict[str, Any]],
    keep_segments: Sequence[TimeSegment],
) -> list[dict[str, Any]]:
    """Remap focus-tracking crop keyframes to match the trimmed timeline."""
    remapped: list[dict[str, Any]] = []
    for kf in keyframes:
        t = float(kf.get("time_sec", 0.0))
        new_t = remap_timestamp(t, keep_segments)
        if new_t is not None:
            remapped.append({**kf, "time_sec": new_t})
    return remapped


def build_trim_concat_filter(keep_segments: Sequence[TimeSegment]) -> str:
    """Build an FFmpeg filter_complex snippet that trims and concatenates keep-segments."""
    if not keep_segments:
        return ""
    parts: list[str] = []
    concat_inputs: list[str] = []
    for i, seg in enumerate(keep_segments):
        parts.append(f"[0:v]trim=start={seg.start}:end={seg.end},setpts=PTS-STARTPTS[v{i}]")
        parts.append(
            f"[0:a]atrim=start={seg.start}:end={seg.end},asetpts=PTS-STARTPTS,"
            f"afade=t=in:st=0:d=0.02,afade=t=out:st={max(0.0, seg.duration - 0.02):.3f}:d=0.02[a{i}]"
        )
        concat_inputs.append(f"[v{i}][a{i}]")
    parts.append(f"{''.join(concat_inputs)}concat=n={len(keep_segments)}:v=1:a=1[v_trim][a_trim]")
    return ";".join(parts)
