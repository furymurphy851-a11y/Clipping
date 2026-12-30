"use client";

import { useState } from "react";
import { X, ArrowRight, Loader2, Clock } from "lucide-react";
import type { AspectRatio, FocusMode } from "@/types/clip";
import type { SourceMetadata } from "@/lib/api";
import { CaptionStylePicker, type CaptionSettings } from "./CaptionStylePicker";
import { DeadAirControls, type DeadAirSettings } from "./DeadAirControls";
import { EmphasisZoomToggle, type EmphasisZoomSettings } from "./EmphasisZoomToggle";

export interface ClipSetupDraft {
  rangeStartSec: number;
  rangeEndSec: number;
  aspectRatio: AspectRatio;
  focusMode: FocusMode;
  targetDuration: 10 | 15 | 30 | 60;
  numClips: number;
  captions: CaptionSettings;
  deadAir: DeadAirSettings;
  emphasisZoom: EmphasisZoomSettings;
}

interface ClipSetupModalProps {
  source: SourceMetadata;
  initialAspectRatio: AspectRatio;
  initialFocusMode: FocusMode;
  submitting: boolean;
  onCancel: () => void;
  onConfirmExtract: (draft: ClipSetupDraft) => Promise<void>;
}

function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function parseMMSS(val: string, fallback: number): number {
  const parts = val.trim().split(":");
  if (parts.length === 2) {
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    if (!Number.isNaN(m) && !Number.isNaN(s)) return Math.max(0, m * 60 + s);
  }
  const n = Number(val);
  return Number.isNaN(n) ? fallback : Math.max(0, n);
}

const DURATIONS: (10 | 15 | 30 | 60)[] = [10, 15, 30, 60];

export function ClipSetupModal({
  source,
  initialAspectRatio,
  initialFocusMode,
  submitting,
  onCancel,
  onConfirmExtract,
}: ClipSetupModalProps) {
  const hasKnownDuration = Boolean(source.duration_sec && source.duration_sec > 0);
  const totalDuration = hasKnownDuration ? Math.max(10, Math.round(source.duration_sec)) : 0;

  const [startSec, setStartSec] = useState(0);
  const [startInput, setStartInput] = useState("00:00");
  const [endSec, setEndSec] = useState(hasKnownDuration ? totalDuration : 0);
  const [endInput, setEndInput] = useState(hasKnownDuration ? formatMMSS(totalDuration) : "End");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(initialAspectRatio);
  const [focusMode, setFocusMode] = useState<FocusMode>(initialFocusMode);
  const [targetDuration, setTargetDuration] = useState<10 | 15 | 30 | 60>(30);
  const [numClips, setNumClips] = useState(3);
  const [numClipsInput, setNumClipsInput] = useState("3");
  const [clipsApplied, setClipsApplied] = useState(true);

  // Optional modules strictly OFF by default
  const [captions, setCaptions] = useState<CaptionSettings>({
    enabled: false,
    preset: "brown_bold",
    placement: "bottom",
    scale: 1.0,
    hookTitle: false,
    exportSrt: false,
  });
  const [deadAir, setDeadAir] = useState<DeadAirSettings>({
    enabled: false,
    thresholdDb: -35,
    minPauseSec: 0.4,
    paddingSec: 0.1,
  });
  const [emphasisZoom, setEmphasisZoom] = useState<EmphasisZoomSettings>({
    enabled: false,
    strength: 1.14,
    triggerMode: "auto",
  });

  function updateStart(next: number) {
    const clamped = Math.max(0, Math.min(next, endSec - 1));
    setStartSec(Math.round(clamped));
  }

  function updateEnd(next: number) {
    const maxCap = hasKnownDuration ? totalDuration : Math.max(startSec + 1, next);
    const clamped = Math.max(startSec + 1, Math.min(next, maxCap));
    const rounded = Math.round(clamped);
    setEndSec(rounded);
    setEndInput(formatMMSS(rounded));
  }

  const startPct = hasKnownDuration ? (startSec / totalDuration) * 100 : 0;
  const endPct = hasKnownDuration ? (endSec / totalDuration) * 100 : 100;
  const windowSec = hasKnownDuration ? Math.max(0, endSec - startSec) : Math.max(0, endSec - startSec);

  async function handleConfirm() {
    const parsed = parseInt(numClipsInput, 10);
    const effectiveNumClips = Number.isNaN(parsed) ? numClips : Math.max(1, Math.min(20, parsed));
    setNumClips(effectiveNumClips);
    setNumClipsInput(String(effectiveNumClips));
    setClipsApplied(true);

    await onConfirmExtract({
      rangeStartSec: startSec,
      rangeEndSec: endSec,
      aspectRatio,
      focusMode,
      targetDuration,
      numClips: effectiveNumClips,
      captions,
      deadAir,
      emphasisZoom,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#1F2430] bg-[#111318] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1F2430] px-5 py-3.5">
          <div className="min-w-0 pr-4">
            <h2 className="truncate text-sm font-semibold text-[#F8FAFC]">{source.title}</h2>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#94A3B8]">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#1F2430] px-2 py-0.5 text-[#38BDF8]">
                <Clock className="h-3 w-3" /> {hasKnownDuration ? formatMMSS(totalDuration) : "Full Video"}
              </span>
              <span>Configure extraction before starting</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-lg p-1.5 text-[#94A3B8] transition hover:bg-[#1F2430] hover:text-[#F8FAFC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Preview Player */}
          <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#1F2430] bg-[#090A0D]">
            {source.local_preview_url ? (
              <video
                src={source.local_preview_url}
                controls
                className="h-full w-full object-contain"
              />
            ) : source.youtube_id ? (
              <iframe
                src={`https://www.youtube.com/embed/${source.youtube_id}`}
                title={source.title}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : source.thumbnail_url ? (
              <img src={source.thumbnail_url} alt={source.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#94A3B8]">
                Preview unavailable
              </div>
            )}
          </div>

          {/* Adjustable Dual-Thumb Time Range */}
          <div className="rounded-xl border border-[#1F2430] bg-[#090A0D] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#F8FAFC]">Source Time Range</span>
              <span className="rounded-full bg-[#38BDF8]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#38BDF8]">
                Window: {hasKnownDuration || endSec > 0 ? formatMMSS(windowSec) : "Full Video"}
              </span>
            </div>

            {/* Dual-thumb slider (only interactive when total duration is known) */}
            {hasKnownDuration && (
              <div className="relative h-6 flex items-center">
                <div className="h-1.5 w-full rounded-full bg-[#1F2430]" />
                <div
                  className="absolute h-1.5 rounded-full bg-[#38BDF8]"
                  style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={totalDuration}
                  value={startSec}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    updateStart(v);
                    setStartInput(formatMMSS(Math.round(Math.max(0, Math.min(v, endSec - 1)))));
                  }}
                  className="pointer-events-none absolute inset-0 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#38BDF8] [&::-webkit-slider-thumb]:ring-2 [&::-webkit-slider-thumb]:ring-[#090A0D]"
                />
                <input
                  type="range"
                  min={0}
                  max={totalDuration}
                  value={endSec}
                  onChange={(e) => updateEnd(Number(e.target.value))}
                  className="pointer-events-none absolute inset-0 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#7DD3FC] [&::-webkit-slider-thumb]:ring-2 [&::-webkit-slider-thumb]:ring-[#090A0D]"
                />
              </div>
            )}

            {/* Editable MM:SS inputs (always editable even when duration is unknown) */}
            <div className="flex items-center justify-between gap-4 text-xs">
              <label className="flex items-center gap-2 text-[#94A3B8]">
                Start
                <input
                  type="text"
                  value={startInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStartInput(val);
                    const parsed = parseMMSS(val, startSec);
                    if (!Number.isNaN(parsed) && parsed >= 0) {
                      setStartSec(Math.round(parsed));
                    }
                  }}
                  placeholder="00:00"
                  className="w-20 rounded-lg border border-[#1F2430] bg-[#111318] px-2.5 py-1 text-center font-mono text-[#F8FAFC] outline-none focus:border-[#38BDF8]"
                />
              </label>
              <label className="flex items-center gap-2 text-[#94A3B8]">
                End
                <input
                  type="text"
                  value={endInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEndInput(val);
                    if (val.trim().toLowerCase() === "end" || !val.trim()) {
                      setEndSec(hasKnownDuration ? totalDuration : 0);
                    } else {
                      const parsed = parseMMSS(val, endSec);
                      if (parsed > startSec) setEndSec(parsed);
                    }
                  }}
                  className="w-20 rounded-lg border border-[#1F2430] bg-[#111318] px-2.5 py-1 text-center font-mono text-[#F8FAFC] outline-none focus:border-[#38BDF8]"
                />
              </label>
            </div>
          </div>

          {/* Framing & Clipping Controls */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#1F2430] bg-[#090A0D] p-3 space-y-2">
              <span className="text-[11px] font-medium text-[#94A3B8]">Aspect Ratio</span>
              <div className="flex gap-1.5">
                {(["9:16", "1:1"] as AspectRatio[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`flex-1 rounded-full py-1 text-xs font-semibold transition ${
                      aspectRatio === r
                        ? "bg-[#38BDF8] text-[#090A0D]"
                        : "bg-[#111318] text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#1F2430] bg-[#090A0D] p-3 space-y-2">
              <span className="text-[11px] font-medium text-[#94A3B8]">Focus Mode</span>
              <select
                value={focusMode}
                onChange={(e) => setFocusMode(e.target.value as FocusMode)}
                className="w-full rounded-lg border border-[#1F2430] bg-[#111318] px-2 py-1 text-xs text-[#F8FAFC] outline-none focus:border-[#38BDF8]"
              >
                <option value="auto_speaker">Auto Speaker</option>
                <option value="screen_focus">Screen Focus</option>
                <option value="manual_override">Manual Crop</option>
              </select>
            </div>

            <div className="rounded-xl border border-[#1F2430] bg-[#090A0D] p-3 space-y-2">
              <span className="text-[11px] font-medium text-[#94A3B8]">Target Length</span>
              <div className="grid grid-cols-4 gap-1">
                {DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setTargetDuration(d)}
                    className={`rounded-md py-1 text-[10px] font-semibold transition ${
                      targetDuration === d
                        ? "bg-[#38BDF8] text-[#090A0D]"
                        : "bg-[#111318] text-[#94A3B8]"
                    }`}
                  >
                    ~{d}s
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#1F2430] bg-[#090A0D] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#94A3B8]">Number of Clips</span>
                <span className="text-[10px] font-semibold text-[#38BDF8]">
                  {clipsApplied ? `Set: ${numClips}` : "Unapplied"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={numClipsInput}
                  onChange={(e) => {
                    setNumClipsInput(e.target.value);
                    setClipsApplied(false);
                  }}
                  aria-label="Number of clips (1 to 20)"
                  className="w-full rounded-lg border border-[#1F2430] bg-[#111318] px-2.5 py-1 text-xs text-[#F8FAFC] outline-none focus:border-[#38BDF8]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseInt(numClipsInput, 10);
                    const clamped = Number.isNaN(parsed) ? 1 : Math.max(1, Math.min(20, parsed));
                    setNumClips(clamped);
                    setNumClipsInput(String(clamped));
                    setClipsApplied(true);
                  }}
                  className="shrink-0 rounded-lg bg-[#38BDF8] px-2.5 py-1 text-[11px] font-semibold text-[#090A0D] transition hover:bg-[#7DD3FC]"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>

          {/* Optional Caption Style Picker & Polish Toggles (all OFF by default) */}
          <div className="space-y-3">
            <CaptionStylePicker value={captions} onChange={setCaptions} />
            <div className="grid gap-3 sm:grid-cols-2">
              <DeadAirControls value={deadAir} onChange={setDeadAir} />
              <EmphasisZoomToggle value={emphasisZoom} onChange={setEmphasisZoom} />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-[#1F2430] bg-[#111318] px-5 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-full border border-[#1F2430] bg-[#090A0D] px-5 py-2 text-xs font-medium text-[#94A3B8] transition hover:text-[#F8FAFC]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-full bg-[#38BDF8] px-5 py-2 text-xs font-semibold text-[#090A0D] shadow-lg shadow-[#38BDF8]/20 transition hover:bg-[#7DD3FC] disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Extracting...
              </>
            ) : (
              <>
                Extract Clips <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
