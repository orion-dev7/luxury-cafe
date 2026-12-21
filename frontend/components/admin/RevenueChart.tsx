"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";

interface DataPoint {
  label: string;
  revenue: number;
  orders: number;
}

interface RevenueChartProps {
  data: DataPoint[];
  className?: string;
}

const CHART_WIDTH = 800;
const CHART_HEIGHT = 300;
const PADDING = { top: 20, right: 20, bottom: 40, left: 70 };
const PRIMARY_COLOR = "#1e3a8a";
const PRIMARY_LIGHT = "#3b5db6";
const ACCENT_COLOR = "#d97706";
const ACCENT_LIGHT = "#f59e0b";
const GRID_LABELS = 5;

function formatETB(value: number) {
  return `ETB ${Math.round(value).toLocaleString("en-US")}`;
}

export default function RevenueChart({ data, className }: RevenueChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const maxRevenue = useMemo(
    () => Math.max(...data.map((d) => d.revenue), 1),
    [data]
  );

  const plotWidth = CHART_WIDTH - PADDING.left - PADDING.right;
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom;

  const highestIndex = useMemo(() => {
    let hi = -1;
    let max = -1;
    data.forEach((d, i) => {
      if (d.revenue > max) {
        max = d.revenue;
        hi = i;
      }
    });
    return hi;
  }, [data]);

  const barMetrics = useMemo(() => {
    if (data.length === 0) return { width: 0, gap: 0 };
    const gapRatio = 0.38;
    const width = (plotWidth / data.length) * (1 - gapRatio);
    const gap = (plotWidth / data.length) * gapRatio;
    return { width, gap };
  }, [data.length, plotWidth]);

  const yLabels = useMemo(() => {
    return Array.from({ length: GRID_LABELS + 1 }, (_, i) => ({
      y: PADDING.top + plotHeight - (plotHeight / GRID_LABELS) * i,
      value: (maxRevenue / GRID_LABELS) * i,
    }));
  }, [maxRevenue, plotHeight]);

  if (data.length === 0) {
    return (
      <div className={`relative min-h-[240px] ${className ?? ""}`}>
        <div className="flex items-center justify-center h-60 text-on-surface-faint text-sm font-medium">
          No revenue data available.
        </div>
      </div>
    );
  }

  return (
    <div className={`relative min-h-[240px] ${className ?? ""}`}>
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="w-full h-auto"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Hourly revenue bar chart"
      >
        <defs>
          <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={PRIMARY_LIGHT} />
            <stop offset="100%" stopColor={PRIMARY_COLOR} />
          </linearGradient>
          <linearGradient id="barGradPeak" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ACCENT_LIGHT} />
            <stop offset="100%" stopColor={ACCENT_COLOR} />
          </linearGradient>
          <filter id="barShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="2"
              floodColor={PRIMARY_COLOR}
              floodOpacity="0.18"
            />
          </filter>
        </defs>

        {yLabels.map(({ y, value }, i) => (
          <text
            key={i}
            x={PADDING.left - 12}
            y={y + 4}
            textAnchor="end"
            className="fill-on-surface-faint text-[10px] font-medium"
            fontFamily="var(--font-plus-jakarta), system-ui, sans-serif"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {value >= 1000
              ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`
              : Math.round(value)}
          </text>
        ))}

        <line
          x1={PADDING.left}
          y1={PADDING.top + plotHeight}
          x2={CHART_WIDTH - PADDING.right}
          y2={PADDING.top + plotHeight}
          stroke="#d7c2b9"
          strokeOpacity={0.5}
          strokeWidth={1}
        />

        {data.map((d, i) => {
          const barHeight = (d.revenue / maxRevenue) * plotHeight;
          const barX =
            PADDING.left +
            i * (plotWidth / data.length) +
            barMetrics.gap / 2;
          const barY = PADDING.top + plotHeight - barHeight;
          const isPeak = i === highestIndex;
          const isHovered = hoveredIndex === i;
          const fill = isPeak ? "url(#barGradPeak)" : "url(#barGrad)";

          return (
            <g key={i}>
              <motion.rect
                x={barX}
                width={barMetrics.width}
                rx={6}
                fill={fill}
                filter={isHovered ? "url(#barShadow)" : undefined}
                opacity={hoveredIndex !== null && !isHovered ? 0.45 : 1}
                initial={{ y: PADDING.top + plotHeight, height: 0 }}
                animate={{ y: barY, height: barHeight }}
                transition={{
                  duration: 0.5,
                  delay: i * 0.08,
                  ease: "easeOut",
                }}
                onMouseEnter={() => setHoveredIndex(i)}
                onMouseLeave={() => setHoveredIndex(null)}
                style={{ cursor: "pointer" }}
              />

              <motion.text
                x={barX + barMetrics.width / 2}
                textAnchor="middle"
                className="fill-on-surface-faint text-[10px] font-medium"
                fontFamily="var(--font-plus-jakarta), system-ui, sans-serif"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3, delay: i * 0.08 + 0.4 }}
              >
                <tspan y={PADDING.top + plotHeight + 18}>{d.label}</tspan>
              </motion.text>
            </g>
          );
        })}
      </svg>

      {hoveredIndex !== null && (
        <Tooltip
          data={data[hoveredIndex]}
          dataLength={data.length}
          index={hoveredIndex}
          barMetrics={barMetrics}
          plotWidth={plotWidth}
          plotHeight={plotHeight}
          maxRevenue={maxRevenue}
        />
      )}
    </div>
  );
}

function Tooltip({
  data,
  dataLength,
  index,
  barMetrics,
  plotWidth,
  plotHeight,
  maxRevenue,
}: {
  data: DataPoint;
  dataLength: number;
  index: number;
  barMetrics: { width: number; gap: number };
  plotWidth: number;
  plotHeight: number;
  maxRevenue: number;
}) {
  const barX =
    PADDING.left + index * (plotWidth / dataLength) + barMetrics.gap / 2;
  const pctX = ((barX + barMetrics.width / 2) / CHART_WIDTH) * 100;
  const barHeight =
    (data.revenue / maxRevenue) * plotHeight;
  const pctY =
    ((PADDING.top + plotHeight - barHeight) / CHART_HEIGHT) * 100;

  return (
    <div
      className="absolute pointer-events-none z-10 px-3.5 py-2.5 rounded-xl bg-[#1c1b1b] text-white text-xs shadow-xl whitespace-nowrap"
      style={{
        left: `${pctX}%`,
        top: `${pctY - 4}%`,
        transform: "translate(-50%, -100%)",
      }}
    >
      <div className="font-bold text-white/85">{data.label}</div>
      <div className="font-extrabold mt-0.5" style={{ fontVariantNumeric: "tabular-nums" }}>
        {formatETB(data.revenue)}
      </div>
      <div className="text-white/60 mt-0.5">
        {data.orders} {data.orders === 1 ? "order" : "orders"}
      </div>
    </div>
  );
}