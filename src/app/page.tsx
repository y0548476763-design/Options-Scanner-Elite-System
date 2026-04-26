'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DashboardData, RollSession } from '@/lib/types';

import Header        from '@/components/Header';
import SignalPanel   from '@/components/SignalPanel';
import Gauge         from '@/components/Gauge';
import MetricsGrid   from '@/components/MetricsGrid';
import RollCostChart from '@/components/RollCostChart';
import RelativeCostChart from '@/components/RelativeCostChart';

const REFRESH_MS = 30_000;

// ─── SESSION MANAGER MODAL ──────────────────────────────────────────────────
function SessionModal({
  session,
  onSave,
  onClose,
  onDelete
}: {
  session: Partial<RollSession>;
  onSave: (s: Partial<RollSession>) => Promise<void>;
  onClose: () => void;
  onDelete?: () => Promise<void>;
}) {
  const [form, setForm] = useState(session);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(form);
  };

  const field = (key: keyof RollSession, label: string, type = 'text', step?: string) => (
    <div className="settings-group">
      <label>{label}</label>
      <input
        type={type}
        step={step}
        required
        value={String(form[key] ?? '')}
        onChange={e =>
          setForm(f => ({
            ...f,
            [key]: type === 'number' ? parseFloat(e.target.value) : e.target.value,
          }))
        }
      />
    </div>
  );

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.8)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center'
    }}>
      <div className="card" style={{ width: '100%', maxWidth: 500, maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="section-title">{session.id ? 'ערוך קונפיגורציית גלגול' : 'צור קונפיגורציה חדשה'}</div>
        <form onSubmit={handleSubmit}>
          <div className="settings-grid">
            {field('name', 'שם (למשל: מניות גוגל)', 'text')}
            {field('sourceTicker', 'סימבול מקור', 'text')}
            {field('sourceStrike', 'סטרייק נוכחי', 'number', '0.5')}
            {field('sourceExpiry', 'תאריך פקיעת הליפס הנוכחי', 'date')}
            {field('sourceOriginalPrice', 'מחיר הליפס המקורי בקנייה ($)', 'number', '0.01')}
            {field('targetTicker', 'סימבול יעד (לגלגול כפול)', 'text')}
            {field('targetDelta', 'דלתא יעד', 'number', '0.01')}
            {field('targetDTE', 'DTE יעד לגלגול', 'number')}
            {field('numContracts', 'מנגנון כמויות (חוזים)', 'number')}
          </div>
          <div style={{ marginTop: 16, display: 'flex', gap: 10, justifyContent: 'space-between' }}>
             {session.id && onDelete ? (
                 <button type="button" className="btn btn-ghost" onClick={onDelete} style={{color: '#f43f5e'}}>מחק סשן</button>
             ) : <div/>}
             <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="btn btn-ghost" onClick={onClose}>ביטול</button>
                <button type="submit" className="btn btn-primary">שמור</button>
             </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── SETTINGS PANEL ────────────────────────────────────────────────────────────
function SettingsPanel({
  settings,
  onSave,
  onTestTelegram,
  isTesting,
}: {
  settings: DashboardData['settings'];
  onSave: (s: Partial<DashboardData['settings']>) => Promise<void>;
  onTestTelegram: () => Promise<void>;
  isTesting: boolean;
}) {
  const [form, setForm] = useState(settings);
  const [saved, setSaved] = useState(false);

  // Guard against missing settings
  if (!form) return null;

  const handleSave = async () => {
    await onSave(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  type FieldKey = keyof typeof form;

  const field = (key: FieldKey, label: string, type = 'text', step?: string) => (
    <div className="settings-group" key={String(key)}>
      <label>{label}</label>
      <input
        type={type}
        step={step}
        value={String(form[key] ?? '')}
        onChange={e =>
          setForm(f => ({
            ...f,
            [key]: type === 'number' ? parseFloat(e.target.value) : e.target.value,
          }))
        }
      />
    </div>
  );

  return (
    <div className="card" style={{ marginTop: 24, border: '1px solid #1e293b' }}>
      <div className="section-title">⚙️ הגדרות מערכת גלובליות</div>
      <div className="settings-grid">
        {field('sampleIntervalMinutes', 'תדירות דגימה (דק)', 'number')}
        {field('alertScoreThreshold',   'סף ציון התראה',     'number')}
        {field('costPerDayThreshold',   'סף עלות/יום ($)',   'number', '0.001')}
        {field('ivThreshold',           'סף IV (%)',           'number')}
        {field('telegramBotToken',      'Telegram Bot Token')}
        {field('telegramChatId',        'Telegram Chat ID')}
        {field('tradingHoursStart',     'שעת פתיחה (NY)')}
        {field('tradingHoursEnd',       'שעת סגירה (NY)')}
      </div>
      <div style={{ marginTop: 16, display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button 
          className="btn btn-ghost" 
          onClick={onTestTelegram} 
          disabled={isTesting}
          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
        >
          {isTesting ? '⌛ בודק...' : '🧪 בדיקת טלגרם'}
        </button>
        <button className="btn btn-primary" onClick={handleSave}>
          {saved ? '✅ נשמר!' : '💾 שמור הגדרות'}
        </button>
      </div>
    </div>
  );
}

// ─── MAIN PAGE ─────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const [data, setData]               = useState<DashboardData & { sessions?: RollSession[], activeSession?: RollSession } | null>(null);
  const [loading, setLoading]         = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [editingSession, setEditingSession] = useState<Partial<RollSession> | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchData = useCallback(async (sid?: number) => {
    try {
      // Append sessionId if specified
      const url = new URL('/api/data', window.location.origin);
      url.searchParams.set('days', '30');
      // Use parameter if provided, otherwise state, otherwise null
      const activeId = sid !== undefined ? sid : selectedSessionId;
      if (activeId) url.searchParams.set('sessionId', activeId.toString());

      const res = await fetch(url.toString());
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      
      setData(json);
      setLastRefresh(new Date());
      
      if (json.activeSession && selectedSessionId === null) {
        setSelectedSessionId(json.activeSession.id);
      }
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedSessionId]);

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => fetchData(), REFRESH_MS);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchData]);

  const handleSaveSession = async (session: Partial<RollSession>) => {
    const isNew = !session.id;
    await fetch('/api/sessions', {
      method: isNew ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...session, isActive: session.isActive ?? true }),
    });
    setEditingSession(null);
    await fetchData();
  };

  const handleSaveSettings = async (newSettings: Partial<DashboardData['settings']>) => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSettings),
    });
    await fetchData();
  };

  const handleDeleteSession = async (id: number) => {
    await fetch(`/api/sessions?id=${id}`, { method: 'DELETE' });
    setEditingSession(null);
    if (selectedSessionId === id) setSelectedSessionId(null);
    await fetchData();
  };

  // ─── Loading ─────────────────────────────────────────────────────────────────
  if (loading && !data) {
    return (
      <div className="page-loader">
        <div className="loader-spinner" />
        <div className="loader-text">טוען מנוע אופטימיזציה...</div>
      </div>
    );
  }

  const sample   = data?.latestSample  ?? null;
  const stats    = data?.statistics    ?? null;
  const signal   = data?.signal        ?? null;
  const active   = data?.activeSession ?? null;
  const sessions = data?.sessions      ?? [];

  const costPctValue  = stats?.percentileRank ?? 50;
  const costMin = stats ? (stats.avgCostPerDay7d * 0.5) : 0.04;
  const costMax = stats ? (stats.avgCostPerDay7d * 1.5) : 0.20;
  const costPerDayPct = sample && costMax > costMin
    ? Math.max(0, Math.min(100, Math.round(((sample.totalCostPerDay - costMin) / (costMax - costMin)) * 100))) : 50;
  const ivPct = sample ? Math.min(100, Math.round((sample.iv / 40) * 100)) : 0;
  const score = sample?.optimizationScore ?? 0;
  const handleTestTelegram = async () => {
    setTestingTelegram(true);
    try {
      const res = await fetch('/api/settings/test', { method: 'POST' });
      const json = await res.json();
      if (json.success) alert('✅ הודעת הבדיקה נשלחה בהצלחה בטלגרם!');
      else alert(`❌ שגיאה בשליחת הודעה: ${json.error}`);
    } catch (err) {
      alert(`❌ שגיאת תקשורת: ${err}`);
    } finally {
      setTestingTelegram(false);
    }
  };

  return (
    <main className="dashboard">
      {/* ── HEADER ─────────────────────────────────────── */}
      <Header
        data={data as any}
        isLoading={loading}
        lastRefresh={lastRefresh}
        onRefresh={() => fetchData()}
        onToggleMonitor={async () => {}} 
        onToggleSettings={() => setShowSettings(!showSettings)}
        activeTicker={active?.sourceTicker}
      />

      {/* ── SESSION SELECTOR ───────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#0f172a', padding: 16, borderRadius: 12, marginBottom: 24, border: '1px solid #1e293b' }}>
        <div style={{display:'flex', gap: 16, alignItems:'center'}}>
            <span style={{color: '#94a3b8', fontSize: 14}}>סשן פעיל:</span>
            <select 
              className="btn" 
              style={{ padding: '8px 16px', background: '#1e293b', appearance: 'auto' }}
              value={selectedSessionId || ''}
              onChange={(e) => {
                  const id = Number(e.target.value);
                  setSelectedSessionId(id);
                  fetchData(id);
              }}
            >
              {sessions.map(s => (
                <option key={s.id} value={s.id}>{s.name} ({s.sourceTicker} → {s.targetTicker})</option>
              ))}
            </select>
        </div>
        <div>
            {active && (
              <button className="btn btn-ghost" onClick={() => setEditingSession(active)} style={{marginRight: 8}}>
                ✏️ ערוך סשן נוכחי
              </button>
            )}
            <button className="btn btn-primary" onClick={() => setEditingSession({ name: 'סשן חדש', sourceTicker: 'QQQ', targetTicker: 'QQQ', targetDelta: 0.8, sourceStrike: 400, sourceExpiry: new Date().toISOString().split('T')[0], sourceOriginalPrice: 0, targetDTE: 540, numContracts: 1 })}>
              ➕ הוסף סשן אופטימיזציה
            </button>
        </div>
      </div>

      {editingSession && (
        <SessionModal 
          session={editingSession} 
          onSave={handleSaveSession} 
          onClose={() => setEditingSession(null)} 
          onDelete={editingSession.id ? () => handleDeleteSession(editingSession.id!) : undefined}
        />
      )}

      {/* ── SIGNAL + LEARNING STATUS ─────────────────── */}
      <div className="top-row">
        <SignalPanel
          signal={signal}
          fairMid={sample?.rollCostMid}
          numContracts={active?.numContracts ?? 1}
        />

        <div className="card" style={{ padding: 24 }}>
          <div className="section-title">🧠 סטטוס למידה — {active?.name}</div>
          <MetricsGrid sample={sample} statistics={stats} activeSession={active} />
        </div>
      </div>

      {/* ── GAUGES ───────────────────────────────────── */}
      <div className="section-label">📊 מחוגי מצב</div>
      <div className="gauges-section">
        <div className="card gauge-card gauge-card--score">
          <Gauge value={score} min={0} max={100} label="ציון אופטימיזציה" sublabel="גבוה = גלגול כדאי" colorMode="score" size={170} />
        </div>
        <div className="card gauge-card gauge-card--cost">
          <Gauge value={costPctValue} min={0} max={100} label="פרסנטיל עלות" sublabel="נמוך = זול היסטורית" unit="%" colorMode="cost" size={170} />
        </div>
        <div className="card gauge-card gauge-card--iv">
          <Gauge value={ivPct} min={0} max={100} label="רמת IV (יעד)" sublabel={sample ? `${sample.iv.toFixed(1)}%` : 'ממתין...'} colorMode="iv" size={170} />
        </div>
        <div className="card gauge-card gauge-card--neutral">
          <Gauge value={costPerDayPct} min={0} max={100} label="עלות/יום יחסית" sublabel={sample ? `$${sample.totalCostPerDay.toFixed(4)}` : 'ממתין...'} colorMode="cost" size={170} />
        </div>
      </div>

      <div className="section-label">📈 היסטוריה וניתוח</div>
      <RollCostChart samples={data?.recentSamples ?? []} statistics={stats} />

      <div className="section-label">📉 עלות יחסית ואיכות נתוני מחיר</div>
      <RelativeCostChart samples={data?.recentSamples ?? []} statistics={stats} />

      {/* ── SETTINGS PANEL ─────────────────────────────── */}
      {data?.settings && showSettings && (
        <SettingsPanel 
          settings={data.settings} 
          onSave={handleSaveSettings} 
          onTestTelegram={handleTestTelegram}
          isTesting={testingTelegram}
        />
      )}

      <div style={{ textAlign: 'center', padding: '16px 0', color: '#1e2a45', fontSize: 12 }}>
        LEAPS Roll Optimizer © 2026 — Multi-Session Version
      </div>
    </main>
  );
}
