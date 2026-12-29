"""Caption renderer with 6 preset styles aligned to the 'Captions style' folder (pycaps/ASS)."""

from pathlib import Path
from typing import Any, Literal, Sequence

CaptionPreset = Literal["bold", "bubble", "slanted", "outline", "typewriter", "glow"]
CaptionPlacement = Literal["top", "center", "bottom"]

FILLER_WORDS = {"um", "uh", "erm", "ah", "like"}

# Paths inside the user's "Captions style" folder for optional pycaps CSS rendering
CAPTIONS_STYLE_DIR = Path(__file__).resolve().parents[3] / "Captions style"
PYCAPS_DIR = CAPTIONS_STYLE_DIR / "pycaps-main"

# ASS style definitions for FFmpeg libass fallback/rendering
ASS_PRESETS: dict[CaptionPreset, dict[str, Any]] = {
    "bold": {
        "font": "Arial Black",
        "size": 24,
        "primary": "&H00FFFFFF",
        "outline_color": "&H00000000",
        "outline": 3,
        "shadow": 2,
        "italic": 0,
        "back_color": "&H00000000",
        "border_style": 1,
    },
    "bubble": {
        "font": "Arial",
        "size": 22,
        "primary": "&H00FFFFFF",
        "outline_color": "&H00F8BD38",  # #38BDF8 in BGR
        "outline": 4,
        "shadow": 0,
        "italic": 0,
        "back_color": "&H80181311",
        "border_style": 3,
    },
    "slanted": {
        "font": "Arial Black",
        "size": 23,
        "primary": "&H00FFFFFF",
        "outline_color": "&H00F8BD38",
        "outline": 2,
        "shadow": 1,
        "italic": -1,
        "back_color": "&H00000000",
        "border_style": 1,
    },
    "outline": {
        "font": "Arial",
        "size": 23,
        "primary": "&H00FFFFFF",
        "outline_color": "&H00000000",
        "outline": 4,
        "shadow": 0,
        "italic": 0,
        "back_color": "&H00000000",
        "border_style": 1,
    },
    "typewriter": {
        "font": "Consolas",
        "size": 21,
        "primary": "&H00FFFFFF",
        "outline_color": "&H00000000",
        "outline": 2,
        "shadow": 1,
        "italic": 0,
        "back_color": "&H99090A0D",
        "border_style": 3,
    },
    "glow": {
        "font": "Arial Black",
        "size": 23,
        "primary": "&H00FFFFFF",
        "outline_color": "&H00F8BD38",
        "outline": 3,
        "shadow": 3,
        "italic": 0,
        "back_color": "&H00F8BD38",
        "border_style": 1,
    },
}

PLACEMENT_ALIGNMENT: dict[CaptionPlacement, tuple[int, int]] = {
    "top": (8, 120),
    "center": (5, 0),
    "bottom": (2, 160),
}


def strip_filler_words(words: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    """Remove common filler words ('um', 'uh', 'like', etc.) from word-level transcripts."""
    cleaned: list[dict[str, Any]] = []
    for w in words:
        token = str(w.get("word", "")).strip().lower().strip(".,!?")
        if token in FILLER_WORDS:
            continue
        cleaned.append(dict(w))
    return cleaned


def _ass_time(seconds: float) -> str:
    cs_total = max(0, int(round(seconds * 100)))
    h = cs_total // 360000
    m = (cs_total % 360000) // 6000
    s = (cs_total % 6000) // 100
    cs = cs_total % 100
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def build_ass_subtitles(
    words: Sequence[dict[str, Any]],
    preset: CaptionPreset = "bold",
    placement: CaptionPlacement = "bottom",
    hook_title: str | None = None,
    width: int = 1080,
    height: int = 1920,
) -> str:
    """Generate an ASS subtitle file string for any of the 6 visual presets."""
    cfg = ASS_PRESETS.get(preset, ASS_PRESETS["bold"])
    align, margin_v = PLACEMENT_ALIGNMENT.get(placement, (2, 160))

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{cfg['font']},{cfg['size']},{cfg['primary']},&H00F8BD38,{cfg['outline_color']},{cfg['back_color']},-1,{cfg['italic']},0,0,100,100,0,0,{cfg['border_style']},{cfg['outline']},{cfg['shadow']},{align},40,40,{margin_v},1
Style: Hook,Arial Black,28,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,1,0,1,3,2,8,40,40,80,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    if hook_title:
        lines.append(f"Dialogue: 1,0:00:00.00,0:00:03.50,Hook,,0,0,0,,{hook_title.upper()}")

    chunk_size = 1 if preset == "typewriter" else 4
    for i in range(0, len(words), chunk_size):
        chunk = words[i:i + chunk_size]
        if not chunk:
            continue
        start = float(chunk[0].get("start", 0.0))
        end = max(start + 0.15, float(chunk[-1].get("end", start + 0.5)))
        text = " ".join(str(w.get("word", "")).strip() for w in chunk).strip()
        if preset == "bold":
            text = text.upper()
        if text:
            lines.append(f"Dialogue: 0,{_ass_time(start)},{_ass_time(end)},Default,,0,0,0,,{text}")

    return "\n".join(lines) + "\n"


def is_pycaps_available() -> bool:
    """Return True if the bundled pycaps repository is present in 'Captions style'."""
    return PYCAPS_DIR.exists()
