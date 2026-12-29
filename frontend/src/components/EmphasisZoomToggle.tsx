"use client";

export type ZoomStrength = 1.08 | 1.14 | 1.2;
export type ZoomTriggerMode = "auto" | "keyword";

export interface EmphasisZoomSettings {
  enabled: boolean;
  strength: ZoomStrength;
  triggerMode: ZoomTriggerMode;
}

interface Props {
  value: EmphasisZoomSettings;
  onChange: (next: EmphasisZoomSettings) => void;
}

export function EmphasisZoomToggle({ value, onChange }: Props) {
  return (
    <div className="rounded-xl border border-[#1F2430] bg-[#090A0D] p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-[#F8FAFC]">Dynamic Zoom on Key Moments</p>
          <p className="text-[11px] text-[#94A3B8]">Subtle punch-ins centered on the speaker</p>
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
        <div className="space-y-2.5 border-t border-[#1F2430] pt-3">
          <div className="flex gap-1.5">
            {([1.08, 1.14, 1.2] as ZoomStrength[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChange({ ...value, strength: s })}
                className={`flex-1 rounded-lg border py-1 text-[11px] font-medium transition ${
                  value.strength === s
                    ? "border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]"
                    : "border-[#1F2430] bg-[#111318] text-[#94A3B8]"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          <select
            value={value.triggerMode}
            onChange={(e) => onChange({ ...value, triggerMode: e.target.value as ZoomTriggerMode })}
            className="w-full rounded-lg border border-[#1F2430] bg-[#111318] px-2.5 py-1.5 text-xs text-[#F8FAFC] outline-none focus:border-[#38BDF8]"
          >
            <option value="auto">Auto (Energy Spikes + Jump Cuts)</option>
            <option value="keyword">Beat / Keyword Emphasis</option>
          </select>
        </div>
      )}
    </div>
  );
}
