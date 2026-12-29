"use client";

import type { AspectRatio, FocusMode } from "@/types/clip";

interface RatioFocusTogglesProps {
  aspectRatio: AspectRatio;
  onAspectRatioChange: (ratio: AspectRatio) => void;
  focusMode: FocusMode;
  onFocusModeChange: (mode: FocusMode) => void;
}

const FOCUS_OPTIONS: { value: FocusMode; label: string }[] = [
  { value: "auto_speaker", label: "Auto Speaker" },
  { value: "screen_focus", label: "Screen Focus" },
  { value: "manual_override", label: "Manual Crop" },
];

export function RatioFocusToggles({
  aspectRatio,
  onAspectRatioChange,
  focusMode,
  onFocusModeChange,
}: RatioFocusTogglesProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Aspect Ratio Toggle Pills */}
      <div className="inline-flex items-center rounded-full border border-[#1F2430] bg-[#090A0D] p-0.5">
        {(["9:16", "1:1"] as AspectRatio[]).map((ratio) => {
          const active = aspectRatio === ratio;
          return (
            <button
              key={ratio}
              type="button"
              onClick={() => onAspectRatioChange(ratio)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                active
                  ? "bg-[#38BDF8] text-[#090A0D] shadow-sm shadow-[#38BDF8]/30"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              {ratio}
            </button>
          );
        })}
      </div>

      {/* Focus Mode Selector */}
      <select
        value={focusMode}
        onChange={(e) => onFocusModeChange(e.target.value as FocusMode)}
        aria-label="Focus mode"
        className="rounded-full border border-[#1F2430] bg-[#090A0D] px-3 py-1.5 text-xs font-medium text-[#F8FAFC] outline-none transition hover:border-[#38BDF8]/50 focus:border-[#38BDF8]"
      >
        {FOCUS_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-[#111318]">
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
