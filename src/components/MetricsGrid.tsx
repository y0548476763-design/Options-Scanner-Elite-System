'use client';

import React from 'react';
import { RollSample, RollStatistics } from '@/lib/types';

interface MetricCardProps {
  label: string;
  value: string;
  sub?: React.ReactNode;
  color?: string;
  icon: string;
  trend?: 'up' | 'down' | 'neutral';
  trendGood?: 'up' | 'down'; // which direction is positive
}

function MetricCard({ label, value, sub, color, icon, trend, trendGood }: MetricCardProps) {
  const isPositive = trend && trendGood && trend === trendGood;
  const isNegative = trend && trendGood && trend !== trendGood && trend !== 'neutral';
  const trendColor = isPositive ? '#10b981' : isNegative ? '#ef4444' : '#64748b';
  const trendArrow = trend === 'up' ? '↑' : trend === 'down' ? '↓' : '→';

  return (
    <div className="metric-card" style={{ borderTopColor: color ?? '#3b82f6' }}>
      <div className="metric-header">
        <span className="metric-icon">{icon}</span>
        {trend && (
          <span className="metric-trend" style={{ color: trendColor }}>
            {trendArrow}
          </span>
        )}
      </div>
      <div className="metric-value" style={{ color: color ?? '#f0f4ff' }}>{value}</div>
      <div className="metric-label">{label}</div>
      {sub && <div className="metric-sub">{sub}</div>}
    </div>
  );
}

interface Props {
  sample: RollSample | null;
  statistics: RollStatistics | null;
  activeSession?: any;
}

export default function MetricsGrid({ sample, statistics, activeSession }: Props) {
  const na = '—';

  const pctVsAvg = sample && statistics?.avgCostPerDay7d
    ? ((sample.totalCostPerDay / statistics.avgCostPerDay7d - 1) * 100)
    : null;

  const trendDir = statistics?.trend === 'RISING' ? 'up'
    : statistics?.trend === 'FALLING' ? 'down'
    : 'neutral';
    
  let rollCostDisplay = na;
  let rollCostSub = undefined;
  
  if (sample) {
    const contracts = activeSession?.numContracts ?? 1;
    const totalExtrinsic = sample.economicTrueCost ?? sample.totalRollCost;
    const cashDebit = sample.cashDebit ?? 0;
    
    rollCostDisplay = `$${(cashDebit * 100 * contracts).toLocaleString()} נטו`;
    rollCostSub = `לחוזה: $${cashDebit.toFixed(2)}`;
  }

  return (
    <div className="metrics-grid">
      {/* 1. Pure Extrinsic Budget */}
      <MetricCard
        icon="⏳"
        label="תקציב זמן פוזיציה (Extrinsic)"
        value={sample ? `$${(sample.economicTrueCost ?? sample.totalRollCost).toFixed(2)}` : na}
        sub={sample ? (
          <div>
            <div>ערך חיצוני חדש: ${sample.extrinsicDebit?.toFixed(2)}</div>
            <div style={{ color: '#94a3b8', fontSize: '0.85em', marginTop: 2 }}>
              + שווי זמן אבוד (Gap): ${sample.unusedExtrinsic?.toFixed(2)}
            </div>
          </div>
        ) : undefined}
        color="#10b981"
        trend={trendDir}
        trendGood="down"
      />

      {/* 2. Avg Cost Per Day */}
      <MetricCard
        icon="⚖️"
        label="עלות יומית מיוצבת (נורמלית)"
        value={sample ? `$${sample.totalCostPerDay.toFixed(5)}` : na}
        sub={sample ? `בסיס זמן: 180 ימים (מיוצב לתוספת)` : undefined}
        color="#f87171"
        trend={trendDir}
        trendGood="down"
      />

      {/* 3. Cash Requirements */}
      <MetricCard
        icon="💸"
        label="עלות עסקה (Cash Out)"
        value={rollCostDisplay}
        sub={rollCostSub}
        color="#fbbf24"
        trend={trendDir}
        trendGood="down"
      />

      {/* 4. IV */}
      <MetricCard
        icon="🌊"
        label="Implied Volatility"
        value={sample ? `${sample.iv.toFixed(1)}%` : na}
        sub={statistics ? `ממוצע 7י': ${statistics.avgIV7d.toFixed(1)}%` : undefined}
        color={sample && statistics
          ? (sample.iv < statistics.avgIV7d * 0.9 ? '#10b981' : sample.iv > statistics.avgIV7d * 1.1 ? '#ef4444' : '#f59e0b')
          : '#8b5cf6'}
        trend={sample && statistics
          ? (sample.iv < statistics.avgIV7d ? 'down' : 'up')
          : 'neutral'}
        trendGood="down"
      />

      {/* 5. Strikes & Delta */}
      <MetricCard
        icon="🎯"
        label="סטרייק מבוקש לקנייה (Target)"
        value={sample ? `$${sample.newLeapsStrike.toFixed(2)}` : na}
        sub={sample ? (
          <div>
            <div>דלתא מטרה: {sample.newLeapsDelta.toFixed(2)}</div>
            <div style={{ color: sample.isDeltaCalculated ? '#f59e0b' : '#10b981', fontSize: '0.85em', marginTop: 4 }}>
              דלתא {sample.isDeltaCalculated ? 'מחושבת' : 'שוק'}: {sample.actualFoundDelta?.toFixed(3) ?? na}
            </div>
          </div>
        ) : undefined}
        color="#8b5cf6"
      />

      {/* 6. Spot Price */}
      <MetricCard
        icon="📈"
        label="מחיר מניית יעד"
        value={sample ? `$${sample.targetSpotPrice.toFixed(2)}` : na}
        sub={sample && sample.sourceTicker !== sample.ticker ? `מקור (${sample.sourceTicker}): $${sample.spotPrice.toFixed(2)}` : undefined}
        color="#3b82f6"
      />

      {/* 6. VIX */}
      <MetricCard
        icon="🌡"
        label="VIX"
        value={sample ? sample.vix.toFixed(2) : na}
        sub={sample ? (sample.vix < 18 ? 'שוק רגוע' : sample.vix > 25 ? 'לחץ גבוה' : 'מתון') : undefined}
        color={sample ? (sample.vix < 18 ? '#10b981' : sample.vix > 25 ? '#ef4444' : '#f59e0b') : '#64748b'}
      />

      {/* 7. DTE */}
      <MetricCard
        icon="📆"
        label="זמן לפקיעת הליפס הקיים"
        value={sample ? `${sample.currentLeapsDTE} ימים` : na}
        sub={sample ? `תוספת זמן (Gained): ${sample.daysGained ?? sample.daysAdded} ימים` : undefined}
        color="#f97316"
      />

      {/* 8. Percentile rank */}
      <MetricCard
        icon="🎯"
        label="פרסנטיל עלות (7י')"
        value={statistics ? `${statistics.percentileRank.toFixed(0)}%` : na}
        sub={statistics ? (statistics.percentileRank < 25 ? 'זול היסטורית! ✅' : statistics.percentileRank > 75 ? 'יקר היסטורית ❌' : 'ממוצע') : undefined}
        color={statistics
          ? (statistics.percentileRank < 25 ? '#10b981' : statistics.percentileRank > 75 ? '#ef4444' : '#f59e0b')
          : '#64748b'}
      />

      {/* 9. Relative Cost % — NEW */}
      <MetricCard
        icon="📐"
        label="עלות יחסית לפוזיציה (%/יום)"
        value={sample?.relativeCostPct != null ? `${sample.relativeCostPct.toFixed(4)}%` : na}
        sub={sample ? (
          <div>
            <div>גלגול שלם: {sample.rollCostPctOfPosition?.toFixed(2)}% מהפוזיציה</div>
            <div style={{ color: '#94a3b8', fontSize: '0.85em', marginTop: 2 }}>
              ≈ ליפס קיים: ${sample.currentLeapsMid?.toFixed(2)}
            </div>
          </div>
        ) : undefined}
        color="#06b6d4"
        trend={trendDir}
        trendGood="down"
      />

      {/* 10. Price Quality + Found Target — NEW */}
      <MetricCard
        icon={sample?.priceQuality === 'LIVE' ? '🟢' : sample?.priceQuality === 'ILLIQUID' ? '🟡' : '🔴'}
        label="איכות נתוני מחיר (ליפס ישן)"
        value={sample?.priceQuality ?? na}
        sub={sample ? (
          <div>
            <div style={{ color: sample.priceQuality === 'LIVE' ? '#10b981' : sample.priceQuality === 'ILLIQUID' ? '#f59e0b' : '#ef4444', fontSize: '0.85em' }}>
              {sample.priceQuality === 'LIVE' ? '✅ מחיר שוק אמיתי' :
               sample.priceQuality === 'ILLIQUID' ? '⚠️ נזילות נמוכה' :
               '⚠️ מחושב (BSM) — פחות מדויק'}
            </div>
            {sample.foundTargetExpiry && (
              <div style={{ color: '#94a3b8', fontSize: '0.82em', marginTop: 2 }}>
                ליפס יעד: {sample.foundTargetStrike}$ / {sample.foundTargetExpiry}
              </div>
            )}
          </div>
        ) : undefined}
        color={sample?.priceQuality === 'LIVE' ? '#10b981' : sample?.priceQuality === 'ILLIQUID' ? '#f59e0b' : '#ef4444'}
      />
    </div>
  );
}
