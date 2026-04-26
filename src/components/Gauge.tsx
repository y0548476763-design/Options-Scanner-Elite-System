'use client';

import React from 'react';

interface GaugeProps {
  value: number;        // 0–100
  min?: number;
  max?: number;
  label: string;
  sublabel?: string;
  unit?: string;
  colorMode?: 'score' | 'cost' | 'iv' | 'neutral';
  size?: number;
}

/**
 * Beautiful SVG arc gauge with animated needle.
 * Arc sweeps 240° (from -210° to +30°, i.e. bottom-left to bottom-right).
 */
export default function Gauge({
  value,
  min = 0,
  max = 100,
  label,
  sublabel,
  unit = '',
  colorMode = 'score',
  size = 180,
}: GaugeProps) {
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min)));

  // Arc geometry
  const cx = size / 2;
  const cy = size / 2 + 10;
  const r = size * 0.38;
  const startAngle = -210;
  const endAngle   = 30;
  const totalArc   = endAngle - startAngle; // 240°

  // Color stops based on mode
  const colorStops = getColorStops(colorMode);

  // Current color based on percentage
  const currentColor = interpolateColor(pct, colorMode);

  // Background arc path
  const bgPath = describeArc(cx, cy, r, startAngle, endAngle);

  // Filled arc path
  const fillAngle = startAngle + totalArc * pct;
  const fillPath  = pct > 0 ? describeArc(cx, cy, r, startAngle, fillAngle) : '';

  // Needle angle (degrees, 0 = right)
  const needleAngle = startAngle + totalArc * pct;
  const needleRad   = (needleAngle * Math.PI) / 180;
  const needleLen   = r * 0.82;
  const nx = cx + needleLen * Math.cos(needleRad);
  const ny = cy + needleLen * Math.sin(needleRad);

  // Tick marks
  const ticks = [0, 0.25, 0.5, 0.75, 1.0];

  const displayValue =
    typeof value === 'number'
      ? max <= 1
        ? (value * 100).toFixed(1)
        : value.toFixed(max > 10 ? 0 : 2)
      : '--';

  const strokeWidth = size * 0.075;
  const gradientId  = `gauge-grad-${label.replace(/\s/g, '-')}`;

  return (
    <div className="gauge-wrapper" style={{ width: size, textAlign: 'center' }}>
      <svg width={size} height={size * 0.85} viewBox={`0 0 ${size} ${size * 0.85}`}>
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
            {colorStops.map((s, i) => (
              <stop key={i} offset={s.offset} stopColor={s.color} />
            ))}
          </linearGradient>

          {/* Glow filter */}
          <filter id={`glow-${label}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Background arc */}
        <path
          d={bgPath}
          fill="none"
          stroke="#1e2a45"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />

        {/* Filled arc */}
        {fillPath && (
          <path
            d={fillPath}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            filter={`url(#glow-${label})`}
          />
        )}

        {/* Tick marks */}
        {ticks.map((t, i) => {
          const tickAngle = ((startAngle + totalArc * t) * Math.PI) / 180;
          const outerR = r + strokeWidth * 0.6;
          const innerR = r + strokeWidth * 1.2;
          return (
            <line
              key={i}
              x1={cx + outerR * Math.cos(tickAngle)}
              y1={cy + outerR * Math.sin(tickAngle)}
              x2={cx + innerR * Math.cos(tickAngle)}
              y2={cy + innerR * Math.sin(tickAngle)}
              stroke="#2d3f5e"
              strokeWidth={2}
            />
          );
        })}

        {/* Needle */}
        <line
          x1={cx}
          y1={cy}
          x2={nx}
          y2={ny}
          stroke={currentColor}
          strokeWidth={3}
          strokeLinecap="round"
          filter={`url(#glow-${label})`}
          style={{ transition: 'all 0.8s cubic-bezier(0.34,1.56,0.64,1)' }}
        />

        {/* Needle hub */}
        <circle cx={cx} cy={cy} r={strokeWidth * 0.4} fill={currentColor} />
        <circle cx={cx} cy={cy} r={strokeWidth * 0.2} fill="#0a0f1e" />

        {/* Value text */}
        <text
          x={cx}
          y={cy + r * 0.18}
          textAnchor="middle"
          fill={currentColor}
          fontSize={size * 0.18}
          fontWeight="700"
          fontFamily="Assistant, sans-serif"
        >
          {displayValue}{unit}
        </text>
      </svg>

      {/* Labels */}
      <div className="gauge-label">{label}</div>
      {sublabel && <div className="gauge-sublabel">{sublabel}</div>}
    </div>
  );
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const start = polarToXY(cx, cy, r, startDeg);
  const end   = polarToXY(cx, cy, r, endDeg);
  const diff  = endDeg - startDeg;
  const sweep = diff > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${sweep} 1 ${end.x} ${end.y}`;
}

function polarToXY(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function getColorStops(mode: GaugeProps['colorMode']): { offset: string; color: string }[] {
  switch (mode) {
    case 'score':   return [{ offset: '0%', color: '#ef4444' }, { offset: '50%', color: '#f59e0b' }, { offset: '100%', color: '#10b981' }];
    case 'cost':    return [{ offset: '0%', color: '#10b981' }, { offset: '50%', color: '#f59e0b' }, { offset: '100%', color: '#ef4444' }];
    case 'iv':      return [{ offset: '0%', color: '#10b981' }, { offset: '60%', color: '#f59e0b' }, { offset: '100%', color: '#ef4444' }];
    default:        return [{ offset: '0%', color: '#3b82f6' }, { offset: '100%', color: '#8b5cf6' }];
  }
}

function interpolateColor(pct: number, mode: GaugeProps['colorMode']): string {
  switch (mode) {
    case 'score':
      if (pct > 0.75) return '#10b981';
      if (pct > 0.5)  return '#f59e0b';
      return '#ef4444';
    case 'cost':
    case 'iv':
      if (pct < 0.4) return '#10b981';
      if (pct < 0.7) return '#f59e0b';
      return '#ef4444';
    default:
      return '#3b82f6';
  }
}
