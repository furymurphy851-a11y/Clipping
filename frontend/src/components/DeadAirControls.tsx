"use client";

export interface DeadAirSettings {
  enabled: boolean;
  thresholdDb: number;
  minPauseSec: number;
  paddingSec: number;
}

interface Props {
  value: DeadAirSettings;
  onChange: (next: DeadAirSettings) => void;
}

export function DeadAirControls({ value, onChange }: Props) {
  return (
    <div className="rounded-xl border border-[#1F2430] bg-[#090A0D] p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-[#F8FAFC]">Trim Dead Air</p>
          <p className="text-[11px] text-[#94A3B8]">FFmpeg silencedetect + synced caption remap</p>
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
        <div className="space-y-2.5 border-t border-[#1F2430] pt-3 text-[11px] text-[#94A3B8]">
          <div>
            <div className="flex justify-between">
              <span>Silence Threshold</span>
              <span className="text-[#38BDF8]">{value.thresholdDb} dB</span>
            </div>
            <input
              type="range"
              min={-50}
              max={-20}
              step={1}
              value={value.thresholdDb}
              onChange={(e) => onChange({ ...value, thresholdDb: Number(e.target.value) })}
              className="w-full accent-[#38BDF8]"
            />
          </div>
          <div>
            <div className="flex justify-between">
              <span>Min Pause Length</span>
              <span className="text-[#38BDF8]">{value.minPauseSec.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.5}
              step={0.1}
              value={value.minPauseSec}
              onChange={(e) => onChange({ ...value, minPauseSec: Number(e.target.value) })}
              className="w-full accent-[#38BDF8]"
            />
          </div>
          <div>
            <div className="flex justify-between">
              <span>Cut Padding (Ease)</span>
              <span className="text-[#38BDF8]">{value.paddingSec.toFixed(2)}s</span>
            </div>
            <input
              type="range"
              min={0.08}
              max={0.15}
              step={0.01}
              value={value.paddingSec}
              onChange={(e) => onChange({ ...value, paddingSec: Number(e.target.value) })}
              className="w-full accent-[#38BDF8]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
