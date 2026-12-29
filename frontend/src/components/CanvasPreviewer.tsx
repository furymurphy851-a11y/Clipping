"use client";

import { useState } from "react";
import { Shield, Sparkles, Save, Play } from "lucide-react";
import type { AspectRatio, Clip, FocusMode } from "@/types/clip";

interface Props {
  clip: Clip;
  onSave: (patch: Partial<Clip>) => Promise<void>;
  onRender: (clipId: string) => Promise<void>;
}

const FOCUS_MODES: { value: FocusMode; label: string }[] = [
  { value: "auto_speaker", label: "Auto Speaker" },
  { value: "screen_focus", label: "Screen Focus" },
  { value: "split_stack", label: "Split Stack (9:16)" },
  { value: "manual_override", label: "Manual Override" },
];

export function CanvasPreviewer({ clip, onSave, onRender }: Props) {
  const [ratio, setRatio] = useState<AspectRatio>(clip.aspect_ratio);
  const [focusMode, setFocusMode] = useState<FocusMode>(clip.focus_mode);
  const [startSec, setStartSec] = useState(clip.start_sec);
  const [endSec, setEndSec] = useState(clip.end_sec);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [captions, setCaptions] = useState(clip.captions_enabled);
  const [wordHighlight, setWordHighlight] = useState(clip.word_highlight);
  const [trimSilence, setTrimSilence] = useState(clip.trim_silence);
  const [punchZoom, setPunchZoom] = useState(clip.punch_zoom);
  const [loudnorm, setLoudnorm] = useState(clip.loudnorm_enabled);
  const [cropX, setCropX] = useState(clip.crop_keyframes?.[0]?.x ?? 0.5);
  const [dragging, setDragging] = useState(false);

  const cropWidthPct = ratio === "9:16" ? 31.6 : 56.25;

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || focusMode !== "manual_override") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = Math.max(0.15, Math.min(0.85, (e.clientX - rect.left) / rect.width));
    setCropX(Number(normX.toFixed(3)));
  }

  async function handleSave() {
    await onSave({
      aspect_ratio: ratio,
      focus_mode: focusMode,
      start_sec: startSec,
      end_sec: endSec,
      captions_enabled: captions,
      word_highlight: wordHighlight,
      trim_silence: trimSilence,
      punch_zoom: punchZoom,
      loudnorm_enabled: loudnorm,
      crop_keyframes: [{ time_sec: 0, x: cropX, y: 0.5, zoom: 1.0 }],
    });
  }

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">{clip.title}</h3>
          <p className="text-xs text-zinc-400">{clip.opening_hook}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSafeZone((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs ${
              showSafeZone
                ? "border-amber-500/60 bg-amber-500/10 text-amber-300"
                : "border-zinc-700 text-zinc-400"
            }`}
          >
            <Shield className="h-3.5 w-3.5" /> Safe Zones
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-100 hover:bg-zinc-700"
          >
            <Save className="h-3.5 w-3.5" /> Save
          </button>
          <button
            type="button"
            onClick={async () => {
              await handleSave();
              await onRender(clip.id);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            <Play className="h-3.5 w-3.5" /> Render
          </button>
        </div>
      </div>

      {/* Interactive 16:9 Source Canvas with Draggable Crop Box */}
      <div
        className="relative aspect-video w-full select-none overflow-hidden rounded-lg border border-zinc-800 bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-800"
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDragging(false)}
        onPointerLeave={() => setDragging(false)}
      >
        <div className="absolute inset-0 flex items-center justify-center text-xs text-zinc-600">
          16:9 Source Canvas Preview ({ratio} · {focusMode})
        </div>

        <div
          onPointerDown={() => setDragging(true)}
          style={{
            width: `${cropWidthPct}%`,
            left: `calc(${cropX * 100}% - ${cropWidthPct / 2}%)`,
          }}
          className={`absolute inset-y-0 border-2 ${
            focusMode === "manual_override" ? "cursor-ew-resize border-indigo-400" : "border-emerald-400"
          } bg-indigo-500/10`}
        >
          {showSafeZone && (
            <>
              <div className="absolute inset-x-0 top-0 h-[12%] border-b border-dashed border-amber-400/60 bg-amber-400/5" />
              <div className="absolute inset-x-0 bottom-0 h-[20%] border-t border-dashed border-amber-400/60 bg-amber-400/5" />
              <div className="absolute bottom-[20%] right-0 top-[12%] w-[16%] border-l border-dashed border-amber-400/60" />
            </>
          )}
          {captions && (
            <div className="absolute inset-x-2 bottom-[22%] text-center">
              <span className="inline-block rounded bg-black/60 px-2 py-0.5 text-xs font-extrabold text-white shadow">
                {wordHighlight ? (
                  <>
                    WATCH <span className="text-yellow-300">THIS</span> HOOK
                  </>
                ) : (
                  "WATCH THIS HOOK"
                )}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <label className="text-[11px] font-medium uppercase text-zinc-400">Aspect Ratio</label>
          <div className="flex gap-1.5">
            {(["9:16", "1:1"] as AspectRatio[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRatio(r)}
                className={`flex-1 rounded-md border py-1.5 text-xs font-medium ${
                  ratio === r
                    ? "border-indigo-500 bg-indigo-500/20 text-indigo-200"
                    : "border-zinc-700 bg-zinc-950 text-zinc-400"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium uppercase text-zinc-400">Focus Mode</label>
          <select
            value={focusMode}
            onChange={(e) => setFocusMode(e.target.value as FocusMode)}
            className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
          >
            {FOCUS_MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium uppercase text-zinc-400">Start (sec)</label>
          <input
            type="number"
            step="0.5"
            min="0"
            value={startSec}
            onChange={(e) => setStartSec(Number(e.target.value))}
            className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-medium uppercase text-zinc-400">End (sec)</label>
          <input
            type="number"
            step="0.5"
            min="1"
            value={endSec}
            onChange={(e) => setEndSec(Number(e.target.value))}
            className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
          />
        </div>
      </div>

      {/* Polish Toggles */}
      <div className="flex flex-wrap gap-3 text-xs text-zinc-300">
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />
          Burned-in Captions
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={wordHighlight} onChange={(e) => setWordHighlight(e.target.checked)} />
          Word Highlight
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={trimSilence} onChange={(e) => setTrimSilence(e.target.checked)} />
          Trim Dead Air
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={punchZoom} onChange={(e) => setPunchZoom(e.target.checked)} />
          <Sparkles className="h-3 w-3 text-indigo-400" /> Punch Zoom
        </label>
        <label className="inline-flex items-center gap-1.5">
          <input type="checkbox" checked={loudnorm} onChange={(e) => setLoudnorm(e.target.checked)} />
          LUFS Normalize
        </label>
      </div>
    </div>
  );
}
