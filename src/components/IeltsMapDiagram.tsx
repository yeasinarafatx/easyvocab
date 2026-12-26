"use client";

import type { IeltsMapDiagramData } from "@/lib/ieltsMock";
import type { CdiContrast } from "@/components/IeltsCdiModals";

type Props = {
  diagram: IeltsMapDiagramData;
  contrast?: CdiContrast;
};

/**
 * Authentic Cambridge / IDP Computer-Delivered IELTS Vector Map & Floor Plan Renderer.
 * Crisp at any zoom level, zero external image latency, and supports all 3 official CDI contrast modes.
 */
export default function IeltsMapDiagram({ diagram, contrast = "light" }: Props) {
  const isDark = contrast === "dark";
  const isYellow = contrast === "yellow";

  const bg = isYellow ? "#0a0a0a" : isDark ? "#18181b" : "#f8fafc";
  const borderStroke = isYellow ? "#fde047" : isDark ? "#71717a" : "#334155";
  const labelText = isYellow ? "#fde047" : isDark ? "#f4f4f5" : "#0f172a";

  const getFeatureColors = (style?: string) => {
    if (isYellow) {
      if (style === "road") return { fill: "#27272a", stroke: "#fde047", text: "#fde047" };
      if (style === "water") return { fill: "#1e293b", stroke: "#fde047", text: "#fde047" };
      if (style === "entrance") return { fill: "#fde047", stroke: "#fde047", text: "#000000" };
      return { fill: "#141414", stroke: "#fde047", text: "#fde047" };
    }
    if (isDark) {
      if (style === "road") return { fill: "#3f3f46", stroke: "#71717a", text: "#e4e4e7" };
      if (style === "water") return { fill: "#1e3a5f", stroke: "#60a5fa", text: "#dbeafe" };
      if (style === "park") return { fill: "#14532d", stroke: "#4ade80", text: "#dcfce7" };
      if (style === "entrance") return { fill: "#2563eb", stroke: "#93c5fd", text: "#ffffff" };
      return { fill: "#27272a", stroke: "#a1a1aa", text: "#f4f4f5" };
    }
    // Official Cambridge Clinical Paper Map Colors
    if (style === "road") return { fill: "#e2e8f0", stroke: "#94a3b8", text: "#334155" };
    if (style === "water") return { fill: "#dbeafe", stroke: "#60a5fa", text: "#1e3a8a" };
    if (style === "park") return { fill: "#dcfce7", stroke: "#4ade80", text: "#14532d" };
    if (style === "entrance") return { fill: "#1e293b", stroke: "#0f172a", text: "#ffffff" };
    return { fill: "#ffffff", stroke: "#475569", text: "#0f172a" };
  };

  return (
    <div
      className={`my-3 overflow-hidden rounded-md border p-2.5 sm:p-3.5 ${
        isYellow
          ? "border-[#fde047]/60 bg-black"
          : isDark
            ? "border-zinc-700 bg-zinc-900"
            : "border-slate-400 bg-white"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide sm:text-[13px]" style={{ color: labelText }}>
          🗺️ {diagram.title}
        </p>
        <span
          className="rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase"
          style={{ borderColor: borderStroke, color: labelText }}
        >
          {diagram.kind === "plan" ? "Floor Plan" : diagram.kind === "diagram" ? "Diagram" : "Map"}
        </span>
      </div>

      <svg
        viewBox="0 0 600 340"
        role="img"
        aria-label={diagram.title}
        className="h-auto w-full rounded border"
        style={{ backgroundColor: bg, borderColor: borderStroke }}
      >
        {/* Subtle blueprint grid */}
        <defs>
          <pattern id="ielts-map-grid" width="30" height="30" patternUnits="userSpaceOnUse">
            <path
              d="M 30 0 L 0 0 0 30"
              fill="none"
              stroke={isYellow ? "#27272a" : isDark ? "#27272a" : "#e2e8f0"}
              strokeWidth="0.7"
            />
          </pattern>
        </defs>
        <rect width="600" height="340" fill="url(#ielts-map-grid)" />

        {/* Map Features (roads, rivers, parks, buildings, entrance) */}
        {diagram.features.map((f, idx) => {
          const c = getFeatureColors(f.style);
          const cx = f.x + f.w / 2;
          const cy = f.y + f.h / 2;
          return (
            <g key={idx}>
              <rect
                x={f.x}
                y={f.y}
                width={f.w}
                height={f.h}
                rx={f.style === "road" || f.style === "water" ? 2 : 5}
                fill={c.fill}
                stroke={c.stroke}
                strokeWidth={f.style === "building" || f.style === "entrance" ? 1.8 : 1.2}
                strokeDasharray={f.style === "park" ? "4 3" : undefined}
              />
              {f.label ? (
                <text
                  x={cx}
                  y={cy + 4}
                  textAnchor="middle"
                  fontSize={f.w < 75 ? 9.5 : 11}
                  fontWeight="700"
                  fontFamily="Arial, Helvetica, sans-serif"
                  fill={c.text}
                >
                  {f.label}
                </text>
              ) : null}
            </g>
          );
        })}

        {/* Labeled Target Pins (A, B, C, D, E, F, G, H) */}
        {diagram.pins.map((pin) => (
          <g key={pin.letter}>
            <circle
              cx={pin.x}
              cy={pin.y}
              r={15}
              fill={isYellow ? "#fde047" : isDark ? "#2563eb" : "#1d4ed8"}
              stroke={isYellow ? "#000000" : "#ffffff"}
              strokeWidth="2.2"
            />
            <text
              x={pin.x}
              y={pin.y + 4.5}
              textAnchor="middle"
              fontSize="13"
              fontWeight="800"
              fontFamily="Arial, Helvetica, sans-serif"
              fill={isYellow ? "#000000" : "#ffffff"}
            >
              {pin.letter}
            </text>
          </g>
        ))}

        {/* Official Cambridge Compass Rose (Top Right) */}
        {diagram.compass !== false ? (
          <g transform="translate(556, 38)">
            <circle
              cx="0"
              cy="0"
              r="22"
              fill={bg}
              stroke={borderStroke}
              strokeWidth="1.4"
            />
            <polygon points="0,-16 4,-4 -4,-4" fill={isYellow ? "#fde047" : "#dc2626"} />
            <polygon points="0,16 4,4 -4,4" fill={borderStroke} />
            <text
              x="0"
              y="-6"
              textAnchor="middle"
              fontSize="9"
              fontWeight="800"
              fill={labelText}
            >
              N
            </text>
            <text x="13" y="3" textAnchor="middle" fontSize="8" fontWeight="700" fill={labelText}>
              E
            </text>
            <text x="-13" y="3" textAnchor="middle" fontSize="8" fontWeight="700" fill={labelText}>
              W
            </text>
            <text x="0" y="15" textAnchor="middle" fontSize="8" fontWeight="700" fill={labelText}>
              S
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}
