"use client";

export type CaptionPreset =
  | "brown_bold"
  | "lazy_yellow"
  | "quick_violet"
  | "the_quick_accent"
  | "brown_lower_heavy"
  | "brown_fox_clean"
  | "brown_lower_tight"
  | "brown_fox_caps"
  | "stacked_editorial"
  | "podcast_pop_lower"
  | "podcast_pop_wide";

export type CaptionPlacement = "top" | "center" | "bottom";

export interface CaptionSettings {
  enabled: boolean;
  preset: CaptionPreset;
  placement: CaptionPlacement;
  scale: number;
  hookTitle: boolean;
  exportSrt: boolean;
}

const PRESETS: { id: CaptionPreset; label: string; previewClass: string; sample: string }[] = [
  {
    id: "brown_bold",
    label: "Bold",
    previewClass: "font-black uppercase text-white [text-shadow:-2px_-2px_0_#000,2px_-2px_0_#000,-2px_2px_0_#000,2px_2px_0_#000]",
    sample: "BROWN",
  },
  {
    id: "lazy_yellow",
    label: "Yellow",
    previewClass: "font-black uppercase text-yellow-300 [text-shadow:-1px_-1px_0_#000,2px_2px_0_#000]",
    sample: "LAZY",
  },
  {
    id: "quick_violet",
    label: "Violet",
    previewClass: "-skew-x-6 font-black italic uppercase text-white drop-shadow-[2px_2px_0_#9333EA]",
    sample: "QUICK",
  },
  {
    id: "the_quick_accent",
    label: "Red Accent",
    previewClass: "font-black uppercase text-red-500 [text-shadow:-1px_-1px_0_#000,1px_1px_0_#000]",
    sample: "THE QUICK",
  },
  {
    id: "brown_lower_heavy",
    label: "Heavy Lower",
    previewClass: "font-black lowercase text-white [text-shadow:-2px_-2px_0_#000,2px_2px_0_#000]",
    sample: "brown",
  },
  {
    id: "brown_fox_clean",
    label: "Clean Caps",
    previewClass: "text-[10px] font-bold uppercase text-white drop-shadow",
    sample: "BROWN FOX",
  },
  {
    id: "brown_lower_tight",
    label: "Tight Lower",
    previewClass: "font-bold lowercase tracking-tight text-white [text-shadow:-1px_-1px_0_#000,1px_1px_0_#000]",
    sample: "brown",
  },
  {
    id: "brown_fox_caps",
    label: "Caps Tracked",
    previewClass: "text-[10px] font-semibold uppercase tracking-wider text-zinc-100",
    sample: "BROWN FOX",
  },
  {
    id: "stacked_editorial",
    label: "Editorial",
    previewClass: "font-serif italic text-yellow-300 drop-shadow",
    sample: "brown",
  },
  {
    id: "podcast_pop_lower",
    label: "Pop Lower",
    previewClass: "rounded bg-black/80 px-1.5 py-0.5 font-black lowercase text-white",
    sample: "brown",
  },
  {
    id: "podcast_pop_wide",
    label: "Pop Wide",
    previewClass: "font-black lowercase tracking-widest text-white [text-shadow:-1px_-1px_0_#000,1px_1px_0_#000]",
    sample: "brown",
  },
];

const SCALE_PILLS = [
  { label: "75%", value: 0.75 },
  { label: "100%", value: 1.0 },
  { label: "125%", value: 1.25 },
  { label: "150%", value: 1.5 },
];

interface Props {
  value: CaptionSettings;
  onChange: (next: CaptionSettings) => void;
}

export function CaptionStylePicker({ value, onChange }: Props) {
  return (
    <div className="rounded-xl border border-[#1F2430] bg-[#090A0D] p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-[#F8FAFC]">Add Captions</p>
          <p className="text-[11px] text-[#94A3B8]">11 presets powered by backend/fonts + ASS</p>
        </div>
        <button
          type="button"
          onClick={() => onChange({ ...value, enabled: !value.enabled })}
          className={`h-5 w-9 rounded-full p-0.5 transition ${
            value.enabled ? "bg-[#38BDF8]" : "bg-[#1F2430]"
          }`}
          aria-pressed={value.enabled}
        >
          <span
            className={`block h-4 w-4 rounded-full bg-[#090A0D] transition-transform ${
              value.enabled ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {value.enabled && (
        <div className="space-y-3 border-t border-[#1F2430] pt-3">
          <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-3">
            {PRESETS.map((p) => {
              const active = value.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChange({ ...value, preset: p.id })}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border p-2 transition ${
                    active
                      ? "border-[#38BDF8] bg-[#38BDF8]/10"
                      : "border-[#1F2430] bg-[#111318] hover:border-[#38BDF8]/40"
                  }`}
                >
                  <span className={`text-[11px] ${p.previewClass}`}>{p.sample}</span>
                  <span className="text-[9px] text-[#94A3B8]">{p.label}</span>
                </button>
              );
            })}
          </div>

          {/* Caption Scale Slider + Quick Pills */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-[#94A3B8]">
              <span>Caption Scale</span>
              <span className="text-[#38BDF8]">{Math.round((value.scale ?? 1.0) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={value.scale ?? 1.0}
              onChange={(e) => onChange({ ...value, scale: Number(e.target.value) })}
              className="w-full accent-[#38BDF8]"
            />
            <div className="flex gap-1">
              {SCALE_PILLS.map((pill) => (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => onChange({ ...value, scale: pill.value })}
                  className={`flex-1 rounded-md border py-0.5 text-[10px] font-medium transition ${
                    Math.abs((value.scale ?? 1.0) - pill.value) < 0.02
                      ? "border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]"
                      : "border-[#1F2430] bg-[#111318] text-[#94A3B8]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 text-xs text-[#94A3B8]">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={value.exportSrt}
                onChange={(e) => onChange({ ...value, exportSrt: e.target.checked })}
                className="accent-[#38BDF8]"
              />
              Export .srt separately
            </label>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#94A3B8]">
              <span>Vertical Placement</span>
              <span className="capitalize text-[#38BDF8]">{value.placement}</span>
            </div>
            <div className="flex gap-1.5">
              {(["top", "center", "bottom"] as CaptionPlacement[]).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => onChange({ ...value, placement: pos })}
                  className={`flex-1 rounded-lg border py-1 text-[11px] capitalize transition ${
                    value.placement === pos
                      ? "border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]"
                      : "border-[#1F2430] bg-[#111318] text-[#94A3B8]"
                  }`}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
