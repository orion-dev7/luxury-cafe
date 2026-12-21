"use client";

interface ColorPickerProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

const PALETTES: { name: string; colors: string[] }[] = [
  {
    name: "Ethiopian",
    colors: ["#078930", "#FCDD09", "#DA121A", "#1E3A8A"],
  },
  {
    name: "Coffee",
    colors: ["#6F4E37", "#A67B5B", "#C8A27A", "#4E342E"],
  },
  {
    name: "Nature",
    colors: ["#0F766E", "#16A34A", "#65A30D", "#14532D"],
  },
  {
    name: "Vibrant",
    colors: ["#E11D48", "#F97316", "#7C3AED", "#0891B2"],
  },
];

export function ColorPicker({ label, value, onChange }: ColorPickerProps) {
  const isDark =
    value.length === 7 &&
    parseInt(value.slice(1, 3), 16) * 0.299 +
      parseInt(value.slice(3, 5), 16) * 0.587 +
      parseInt(value.slice(5, 7), 16) * 0.114 <
      128;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block font-semibold text-on-surface-muted">{label}</label>
        <span className="font-mono text-[11px] text-on-surface-muted uppercase bg-surface-container-high px-2 py-0.5 rounded">
          {value}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {PALETTES.flatMap((p) => p.colors).map((color, i) => (
          <button
            key={`${color}-${i}`}
            type="button"
            onClick={() => onChange(color)}
            style={{ backgroundColor: color }}
            className={`w-9 h-9 rounded-lg border-2 transition-transform hover:scale-105 cursor-pointer ${
              value.toLowerCase() === color
                ? "border-primary scale-105"
                : "border-white shadow-sm"
            }`}
            aria-label={`Select color ${color}`}
          />
        ))}
      </div>

      <div className="flex items-center gap-2">
        <div
          className="w-11 h-9 rounded-lg border border-outline-variant/50 shrink-0"
          style={{ backgroundColor: value }}
        />
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-9 h-9 p-0.5 border border-outline-variant/50 rounded-lg cursor-pointer bg-surface-container-lowest"
        />
        <div
          className="flex items-center justify-center h-9 px-3 rounded-lg text-[11px] font-bold shrink-0"
          style={{
            backgroundColor: value,
            color: isDark ? "#ffffff" : "#111827",
          }}
        >
          Preview
        </div>
      </div>
    </div>
  );
}