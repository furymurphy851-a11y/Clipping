"use client";

export interface CaptionStylePreset {
  id: string;
  label: string;
  fontHint: string;
  render: () => React.ReactNode;
}

export const CAPTION_STYLE_CARDS: CaptionStylePreset[] = [
  {
    id: "viral_impact",
    label: "Viral Impact",
    fontHint: "Anton",
    render: () => (
      <span className="text-sm font-black uppercase tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
        VIRAL <span className="text-[#38BDF8]">HOOK</span>
      </span>
    ),
  },
  {
    id: "pop_display",
    label: "Pop Display",
    fontHint: "Bangers",
    render: () => (
      <span className="text-sm font-black uppercase tracking-wide text-white [text-shadow:-2px_-2px_0_#000,2px_-2px_0_#000,-2px_2px_0_#000,2px_2px_0_#000]">
        BIG <span className="text-yellow-300">WIN</span>
      </span>
    ),
  },
  {
    id: "clean_podcast",
    label: "Clean Podcast",
    fontHint: "Inter Bold",
    render: () => (
      <span className="text-xs font-bold text-[#F8FAFC] drop-shadow">
        Clean &amp; readable
      </span>
    ),
  },
  {
    id: "editorial_serif",
    label: "Editorial Serif",
    fontHint: "Playfair Italic",
    render: () => (
      <span className="font-serif text-sm font-bold italic text-white drop-shadow">
        Story <span className="text-yellow-300">accent</span>
      </span>
    ),
  },
  {
    id: "typewriter_tech",
    label: "Typewriter / Tech",
    fontHint: "JetBrains Mono",
    render: () => (
      <span className="rounded bg-black/80 px-2 py-0.5 font-mono text-[11px] font-bold text-[#7DD3FC]">
        fact_01|
      </span>
    ),
  },
];

interface CaptionStyleGridProps {
  selectedId: string;
  onSelect: (id: string) => void;
  placement: "top" | "center" | "bottom";
  onPlacementChange: (p: "top" | "center" | "bottom") => void;
}

export function CaptionStyleGrid({
  selectedId,
  onSelect,
  placement,
  onPlacementChange,
}: CaptionStyleGridProps) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {CAPTION_STYLE_CARDS.map((card) => {
          const active = selectedId === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelect(card.id)}
              className={`flex h-20 flex-col items-center justify-center rounded-xl border p-2 transition ${
                active
                  ? "border-[#38BDF8] bg-[#38BDF8]/10 ring-1 ring-[#38BDF8]/40"
                  : "border-[#1F2430] bg-[#111318] hover:border-[#38BDF8]/50"
              }`}
            >
              <div className="flex flex-1 items-center justify-center">{card.render()}</div>
              <span className="text-[10px] font-medium text-[#F8FAFC]">{card.label}</span>
              <span className="text-[9px] text-[#94A3B8]">{card.fontHint}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
        <span>Vertical Position</span>
        <div className="inline-flex rounded-full border border-[#1F2430] bg-[#090A0D] p-0.5">
          {(["top", "center", "bottom"] as const).map((pos) => (
            <button
              key={pos}
              type="button"
              onClick={() => onPlacementChange(pos)}
              className={`rounded-full px-3 py-0.5 capitalize transition ${
                placement === pos ? "bg-[#38BDF8] font-semibold text-[#090A0D]" : "text-[#94A3B8]"
              }`}
            >
              {pos}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
