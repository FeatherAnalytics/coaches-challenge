"use client";

interface SeasonPickerProps {
  seasons: number[];
  selected: number;
  onChange: (season: number) => void;
}

export default function SeasonPicker({
  seasons,
  selected,
  onChange,
}: SeasonPickerProps) {
  return (
    <select
      value={selected}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
    >
      {seasons.map((s) => (
        <option key={s} value={s}>
          {s} Season
        </option>
      ))}
    </select>
  );
}
