"use client";

import { Mic, MonitorPlay, Square, Crop } from "lucide-react";
import type { AspectRatio, FocusMode } from "@/types/clip";

interface Preset {
  id: string;
  title: string;
  subtitle: string;
  ratio: AspectRatio;
  focusMode: FocusMode;
  icon: typeof Mic;
}

const PRESETS: Preset[] = [
  {
    id: "podcast",
    title: "Podcast / Talking Head",
    subtitle: "9:16 + Auto Speaker",
    ratio: "9:16",
    focusMode: "auto_speaker",
    icon: Mic,
  },
  {
    id: "gameplay",
    title: "Gameplay / Screen Share",
    subtitle: "9:16 + Screen Focus",
    ratio: "9:16",
    focusMode: "screen_focus",
    icon: MonitorPlay,
  },
  {
    id: "square",
    title: "Square Feed Clip",
    subtitle: "1:1 + Auto Speaker",
    ratio: "1:1",
    focusMode: "auto_speaker",
    icon: Square,
  },
  {
    id: "manual",
    title: "Custom Manual Frame",
    subtitle: "9:16 + Manual Crop",
    ratio: "9:16",
    focusMode: "manual_override",
    icon: Crop,
  },
];

interface PresetCardsProps {
  activeRatio: AspectRatio;
  activeFocus: FocusMode;
  onSelectPreset: (ratio: AspectRatio, focusMode: FocusMode) => void;
}

export function PresetCards({ activeRatio, activeFocus, onSelectPreset }: PresetCardsProps) {
  return (
    <div className="mx-auto grid w-full max-w-4xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {PRESETS.map(({ id, title, subtitle, ratio, focusMode, icon: Icon }) => {
        const selected = activeRatio === ratio && activeFocus === focusMode;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectPreset(ratio, focusMode)}
            className={`group flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
              selected
                ? "border-[#38BDF8] bg-[#38BDF8]/10"
                : "border-[#1F2430] bg-[#111318] hover:border-[#38BDF8]/50 hover:bg-[#151820]"
            }`}
          >
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                selected
                  ? "bg-[#38BDF8] text-[#090A0D]"
                  : "bg-[#1F2430] text-[#38BDF8] group-hover:bg-[#38BDF8]/20"
              }`}
            >
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#F8FAFC]">{title}</p>
              <p className="truncate text-[11px] text-[#94A3B8]">{subtitle}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
