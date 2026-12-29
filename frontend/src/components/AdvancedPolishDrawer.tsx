"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";

export interface AdvancedPolishSettings {
  fillerWordCut: boolean;
  audioLoudnorm: boolean;
  noiseReduction: boolean;
  autoThumbnail: boolean;
}

interface Props {
  value: AdvancedPolishSettings;
  onChange: (next: AdvancedPolishSettings) => void;
}

export function AdvancedPolishDrawer({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-[#1F2430] bg-[#090A0D]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-semibold text-[#F8FAFC]"
      >
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" />
          Advanced Polish
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-[#94A3B8]" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[#94A3B8]" />
        )}
      </button>

      {open && (
        <div className="space-y-2 border-t border-[#1F2430] p-3 text-xs text-[#94A3B8]">
          <label className="flex items-center justify-between">
            <span>Filler-Word Cut (&quot;um&quot;, &quot;uh&quot;, &quot;like&quot;)</span>
            <input
              type="checkbox"
              checked={value.fillerWordCut}
              onChange={(e) => onChange({ ...value, fillerWordCut: e.target.checked })}
              className="accent-[#38BDF8]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Audio Polish (-14 LUFS loudnorm)</span>
            <input
              type="checkbox"
              checked={value.audioLoudnorm}
              onChange={(e) => onChange({ ...value, audioLoudnorm: e.target.checked })}
              className="accent-[#38BDF8]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Light Noise Reduction (afftdn)</span>
            <input
              type="checkbox"
              checked={value.noiseReduction}
              onChange={(e) => onChange({ ...value, noiseReduction: e.target.checked })}
              className="accent-[#38BDF8]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Auto-Thumbnail / Hook Frame PNG</span>
            <input
              type="checkbox"
              checked={value.autoThumbnail}
              onChange={(e) => onChange({ ...value, autoThumbnail: e.target.checked })}
              className="accent-[#38BDF8]"
            />
          </label>
        </div>
      )}
    </div>
  );
}
