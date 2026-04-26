'use client';

import React from 'react';
import { DashboardData } from '@/lib/types';

const MARKET_STATUS: Record<string, { label: string; color: string; dot: string }> = {
  OPEN:        { label: '🟢 שוק פתוח',       color: '#10b981', dot: 'dot-green' },
  PRE_MARKET:  { label: '🟡 טרום-מסחר',      color: '#f59e0b', dot: 'dot-yellow' },
  AFTER_HOURS: { label: '🟠 לאחר הסגירה',    color: '#f97316', dot: 'dot-orange' },
  CLOSED:      { label: '🔴 שוק סגור',        color: '#ef4444', dot: 'dot-red' },
};

const TREND_MAP: Record<string, string> = {
  RISING:  '📈 עולה',
  FALLING: '📉 יורד',
  STABLE:  '➡️ יציב',
};

interface Props {
  data: DashboardData | null;
  isLoading: boolean;
  lastRefresh: Date | null;
  onRefresh: () => void;
  onToggleMonitor: () => void;
  onToggleSettings: () => void;
  activeTicker?: string;
}

export default function Header({
  data, isLoading, lastRefresh, onRefresh, onToggleMonitor, onToggleSettings, activeTicker,
}: Props) {
  const ms = data ? MARKET_STATUS[data.marketStatus] ?? MARKET_STATUS.CLOSED : MARKET_STATUS.CLOSED;
  const ticker = activeTicker || data?.settings?.ticker || 'QQQ';
  const sampleCount = data?.statistics?.sampleCount ?? 0;
  const trend = data?.statistics?.trend ?? 'STABLE';
  const isMonitoring = data?.settings?.isMonitoring ?? false;

  return (
    <header className="dashboard-header">
      {/* Top bar */}
      <div className="header-top">
        <div className="header-brand">
          <div className="brand-icon">🔭</div>
          <div>
            <h1 className="brand-title">LEAPS Roll Optimizer</h1>
            <p className="brand-subtitle">מנוע אופטימיזציה לגלגול ליפסים — PMCC</p>
          </div>
        </div>

        <div className="header-stats">
          <div className="header-stat">
            <span className="stat-label">טיקר</span>
            <span className="stat-value ticker-badge">{ticker}</span>
          </div>
          <div className="header-stat">
            <span className="stat-label">דגימות</span>
            <span className="stat-value">{sampleCount.toLocaleString()}</span>
          </div>
          <div className="header-stat">
            <span className="stat-label">מגמה</span>
            <span className="stat-value">{TREND_MAP[trend]}</span>
          </div>
          <div className="header-stat">
            <span className="stat-label">שוק</span>
            <span className="stat-value" style={{ color: ms.color }}>{ms.label}</span>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="header-controls">
        <button
          className={`btn btn-monitor ${isMonitoring ? 'btn-monitor--active' : ''}`}
          onClick={onToggleMonitor}
        >
          {isMonitoring ? '⏹ עצור ניטור' : '▶ הפעל ניטור'}
        </button>

        <button
          className="btn btn-ghost"
          onClick={onToggleSettings}
          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
        >
          ⚙️ הגדרות
        </button>

        <button
          className="btn btn-primary"
          onClick={onRefresh}
          disabled={isLoading}
        >
          {isLoading ? '⟳ טוען...' : '🔄 רענן'}
        </button>

        {lastRefresh && (
          <span className="last-refresh">
            עודכן: {lastRefresh.toLocaleTimeString('he-IL')}
          </span>
        )}
      </div>
    </header>
  );
}
