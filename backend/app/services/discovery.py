"""Pluggable LLM viral clip discovery and ranking pass."""

import json
from typing import Any
import httpx

from ..config import LLM_API_BASE, LLM_API_KEY, LLM_MODEL
from .tracking import clamp_timestamps


def _heuristic_clips(
    duration_sec: float,
    title: str,
    target_duration: int = 30,
    num_clips: int = 3,
) -> list[dict[str, Any]]:
    """Fallback heuristic clip extractor returning non-overlapping clips near target_duration."""
    count = max(1, min(num_clips, 20))
    window = min(float(target_duration), max(5.0, duration_sec / count))
    stride = duration_sec / count if count > 1 else duration_sec

    labels = [
        ("The Hook", "Strongest opening hook and high early retention.", 92),
        ("Core Insight", "Mid-video insight spike with clear punchline.", 87),
        ("Key Takeaway", "High-energy moment and shareable takeaway.", 83),
        ("Standout Moment", "Clear pacing and strong quotable line.", 79),
        ("Closing Punch", "Clean wrap-up suited for short-form replay.", 76),
    ]

    results = []
    for i in range(count):
        s = i * stride
        e = min(duration_sec, s + window)
        label, rationale, score = labels[i % len(labels)]
        cs, ce = clamp_timestamps(s, e, duration_sec, min_clip_sec=5.0, max_clip_sec=max(10.0, target_duration * 1.2))
        results.append(
            {
                "title": f"{title} — {label}",
                "opening_hook": "",
                "rationale": rationale,
                "hook_score": score,
                "start_sec": cs,
                "end_sec": ce,
            }
        )
    return results


def discover_viral_clips(
    transcript_words: list[dict[str, Any]],
    duration_sec: float,
    title: str,
    target_duration: int = 30,
    num_clips: int = 3,
) -> list[dict[str, Any]]:
    """Call OpenAI-compatible LLM endpoint if configured, otherwise use heuristic discovery."""
    count = max(1, min(num_clips, 20))
    min_dur = max(5.0, target_duration * 0.8)
    max_dur = min(90.0, target_duration * 1.2)

    if not (LLM_API_BASE and LLM_API_KEY):
        return _heuristic_clips(duration_sec, title, target_duration=target_duration, num_clips=count)

    transcript_text = " ".join(w.get("word", "") for w in transcript_words)[:6000]
    prompt = (
        f"You are a viral short-form video editor. Given this transcript and video duration "
        f"({duration_sec:.1f}s), return a JSON array of exactly {count} non-overlapping candidate clips. "
        f"Aim for a soft target length of ~{target_duration}s ({min_dur:.0f}-{max_dur:.0f}s) so each clip ends cleanly on a complete sentence. "
        "Each object must have: title, opening_hook, rationale, hook_score (0-100 int), "
        "start_sec (float), end_sec (float).\n\n"
        f"Transcript:\n{transcript_text}"
    )
    try:
        with httpx.Client(timeout=45.0) as client:
            resp = client.post(
                f"{LLM_API_BASE.rstrip('/')}/chat/completions",
                headers={"Authorization": f"Bearer {LLM_API_KEY}"},
                json={
                    "model": LLM_MODEL,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.4,
                },
            )
            resp.raise_for_status()
            content = resp.json()["choices"][0]["message"]["content"]
            raw_clips = json.loads(content)
            cleaned = []
            for item in raw_clips[:count]:
                cs, ce = clamp_timestamps(
                    float(item["start_sec"]),
                    float(item["end_sec"]),
                    duration_sec,
                    min_clip_sec=5.0,
                    max_clip_sec=max_dur,
                )
                cleaned.append(
                    {
                        "title": str(item.get("title", "Viral Clip"))[:160],
                        "opening_hook": str(item.get("opening_hook", ""))[:240],
                        "rationale": str(item.get("rationale", ""))[:400],
                        "hook_score": max(0, min(100, int(item.get("hook_score", 75)))),
                        "start_sec": cs,
                        "end_sec": ce,
                    }
                )
            return cleaned or _heuristic_clips(duration_sec, title, target_duration=target_duration, num_clips=count)
    except Exception:
        return _heuristic_clips(duration_sec, title, target_duration=target_duration, num_clips=count)
