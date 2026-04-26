'use client';

import React from 'react';
import {
  ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, Legend, Scatter,
} from 'recharts';
import { RollSample, RollStatistics } from '@/lib/types';
import { format } from 'date-fns';

interface Props {
  samples: RollSample[];
  statistics: RollStatistics | null;
}

interface TooltipPayloadEntry {
  color: string;
  name: string;
  value: number | string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}

const CustomTooltip = ({ active, payload, label }: CustomTooltipProps) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="tooltip-time">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="tooltip-row" style={{ color: p.color }}>
          <span>{p.name}:</span>
          <span style={{ marginRight: 8, fontWeight: 700 }}>
            {typeof p.value === 'number'
              ? p.name.includes('%') ? `${p.value.toFixed(3)}%` : `$${p.value.toFixed(4)}`
              : p.value}
          </span>
        </div>
      ))}
    </div>
  );
};

// Color a dot red if price is not live
const QualityDot = (props: any) => {
  const { cx, cy, payload } = props;
  if (!cx || !cy) return null;
  const color = payload.priceQuality === 'LIVE' ? '#10b981'
    : payload.priceQuality === 'ILLIQUID' ? '#f59e0b'
    : '#ef4444';
  return <circle cx={cx} cy={cy} r={5} fill={color} stroke="#0f172a" strokeWidth={1.5} />;
};

export default function RelativeCostChart({ samples, statistics }: Props) {
  if (!samples.length) {
    return (
      <div className="card chart-card empty-chart">
        <p className="empty-label">ממתין לנתונים לגרף עלות יחסית...</p>
      </div>
    );
  }

  const data = samples
    .filter(s => s.relativeCostPct != null)
    .map(s => ({
      time: format(new Date(s.timestamp), 'HH:mm dd/MM'),
      'עלות%/יום': parseFloat((s.relativeCostPct ?? 0).toFixed(4)),
      'עלות$/יום': parseFloat(s.totalCostPerDay.toFixed(5)),
      'ליפס מקור ($)': parseFloat((s.currentLeapsMid ?? 0).toFixed(2)),
      priceQuality: s.priceQuality ?? 'CALCULATED',
      foundStrike: s.foundTargetStrike,
      foundExpiry: s.foundTargetExpiry,
    }));

  // Avg relative cost (7d) for reference line
  const recent7 = samples.filter(s => {
    const diff = (Date.now() - new Date(s.timestamp).getTime()) / 86400000;
    return diff <= 7 && s.relativeCostPct != null;
  });
  const avgRelPct = recent7.length
    ? recent7.reduce((s, r) => s + (r.relativeCostPct ?? 0), 0) / recent7.length
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Chart 1: Relative % vs Absolute $ */}
      <div className="card chart-card chart-card--full">
        <h3 className="chart-title">עלות גלגול יחסית (% מהליפס הקיים) vs עלות מוחלטת ($)</h3>

        {/* Legend */}
        <div style={{ display: 'flex', gap: 16, marginBottom: 8, fontSize: 12, color: '#94a3b8', justifyContent: 'flex-end' }}>
          <span>🟢 מחיר LIVE</span>
          <span>🟡 נזילות נמוכה</span>
          <span>🔴 מחושב (BSM)</span>
        </div>

        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={data} margin={{ top: 10, right: 40, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="gradRelPct" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="#10b981" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e2a45" />
            <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 11 }} />
            {/* Left axis = % */}
            <YAxis
              yAxisId="pct"
              orientation="left"
              tick={{ fill: '#10b981', fontSize: 11 }}
              tickFormatter={(v: number) => `${v.toFixed(3)}%`}
            />
            {/* Right axis = $ */}
            <YAxis
              yAxisId="abs"
              orientation="right"
              tick={{ fill: '#f59e0b', fontSize: 11 }}
              tickFormatter={(v: number) => `$${v.toFixed(4)}`}
            />
            <Tooltip content={<CustomTooltip />} />
            {avgRelPct && (
              <ReferenceLine
                yAxisId="pct"
                y={avgRelPct}
                stroke="#10b981"
                strokeDasharray="6 3"
                label={{ value: `ממוצע 7י' ${avgRelPct.toFixed(3)}%`, fill: '#10b981', fontSize: 10 }}
              />
            )}
            {/* Area for relative % */}
            <Area
              yAxisId="pct"
              type="monotone"
              dataKey="עלות%/יום"
              stroke="#10b981"
              strokeWidth={2}
              fill="url(#gradRelPct)"
              dot={<QualityDot />}
            />
            {/* Line for absolute $ */}
            <Line
              yAxisId="abs"
              type="monotone"
              dataKey="עלות$/יום"
              stroke="#f59e0b"
              strokeWidth={1.5}
              dot={false}
              strokeDasharray="4 2"
            />
            <Legend
              wrapperStyle={{ fontSize: 12, color: '#94a3b8', paddingTop: 8 }}
              formatter={(value) => value === 'עלות%/יום' ? '% מהליפס (ציר שמאל)' : '$ מוחלט (ציר ימין)'}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Chart 2: Source LEAPS mid price over time */}
      {samples.some(s => s.currentLeapsMid) && (
        <div className="card chart-card chart-card--full">
          <h3 className="chart-title">מחיר הליפס הקיים ($) לאורך זמן — מקור הנתון לחישוב</h3>
          <ResponsiveContainer width="100%" height={180}>
            <ComposedChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e2a45" />
              <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 11 }} />
              <YAxis tick={{ fill: '#8b5cf6', fontSize: 11 }} tickFormatter={(v: number) => `$${v}`} />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="ליפס מקור ($)"
                stroke="#8b5cf6"
                strokeWidth={2}
                fill="#8b5cf610"
                dot={<QualityDot />}
              />
            </ComposedChart>
          </ResponsiveContainer>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, textAlign: 'center' }}>
            כל נקודה צבועה: 🟢 מחיר שוק אמיתי | 🟡 נזיל חלקית | 🔴 חישוב BSM (מחיר לא אמיתי)
          </div>
        </div>
      )}
    </div>
  );
}
