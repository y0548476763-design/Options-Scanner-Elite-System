'use client';

import React from 'react';
import {
  AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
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
            {typeof p.value === 'number' ? p.value.toFixed(3) : p.value}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function RollCostChart({ samples, statistics }: Props) {
  if (!samples.length) {
    return (
      <div className="card chart-card empty-chart">
        <p className="empty-label">ממתין לנתונים... לחץ על &quot;דמו (20 דגימות)&quot; להפעלה</p>
      </div>
    );
  }

  const data = samples.map(s => ({
    time: format(new Date(s.timestamp), 'HH:mm dd/MM'),
    'עלות/יום': parseFloat(s.totalCostPerDay.toFixed(4)),
    'עלות גלגול': parseFloat(s.totalRollCost.toFixed(2)),
    IV: parseFloat(s.iv.toFixed(2)),
    ציון: s.optimizationScore,
  }));

  const avg7d = statistics?.avgCostPerDay7d;

  return (
    <div className="chart-grid">
      {/* Chart 1: Cost Per Day */}
      <div className="card chart-card">
        <h3 className="chart-title">עלות גלגול ליום ($) — היסטוריה</h3>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id="gradCostPerDay" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e2a45" />
            <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 11 }} />
            <YAxis tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v: number) => `$${v.toFixed(3)}`} />
            <Tooltip content={<CustomTooltip />} />
            {avg7d && (
              <ReferenceLine
                y={avg7d}
                stroke="#3b82f6"
                strokeDasharray="6 3"
                label={{ value: 'ממוצע 7י\'', fill: '#3b82f6', fontSize: 11 }}
              />
            )}
            <Area
              type="monotone"
              dataKey="עלות/יום"
              stroke="#f59e0b"
              strokeWidth={2}
              fill="url(#gradCostPerDay)"
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Chart 2: IV & Optimization Score */}
      <div className="card chart-card">
        <h3 className="chart-title">IV ו-ציון אופטימיזציה</h3>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e2a45" />
            <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 11 }} />
            <YAxis yAxisId="iv"    orientation="right" tick={{ fill: '#64748b', fontSize: 11 }} />
            <YAxis yAxisId="score" orientation="left"  tick={{ fill: '#64748b', fontSize: 11 }} domain={[0, 100]} />
            <Tooltip content={<CustomTooltip />} />
            <ReferenceLine yAxisId="score" y={75} stroke="#10b981" strokeDasharray="4 2"
              label={{ value: 'סף התראה', fill: '#10b981', fontSize: 10 }} />
            <Line yAxisId="score" type="monotone" dataKey="ציון" stroke="#10b981" strokeWidth={2} dot={false} />
            <Line yAxisId="iv"    type="monotone" dataKey="IV"    stroke="#8b5cf6" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Chart 3: Total Roll Cost */}
      <div className="card chart-card chart-card--full">
        <h3 className="chart-title">עלות גלגול כוללת לחוזה ($)</h3>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="gradRollCost" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor="#3b82f6" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e2a45" />
            <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 11 }} />
            <YAxis tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v: number) => `$${v}`} />
            <Tooltip content={<CustomTooltip />} />
            {statistics?.avgTotalRollCost7d && (
              <ReferenceLine
                y={statistics.avgTotalRollCost7d}
                stroke="#f59e0b"
                strokeDasharray="6 3"
                label={{ value: 'ממוצע 7י\'', fill: '#f59e0b', fontSize: 11 }}
              />
            )}
            <Area
              type="monotone"
              dataKey="עלות גלגול"
              stroke="#3b82f6"
              strokeWidth={2}
              fill="url(#gradRollCost)"
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
