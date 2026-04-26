'use client';

import React from 'react';
import { RollSignal, SignalType } from '@/lib/types';

const SIGNAL_CONFIG: Record<SignalType, {
  bg: string; border: string; icon: string; label: string; pulse: boolean;
}> = {
  ROLL_NOW:    { bg: 'signal-roll',   border: '#10b981', icon: '🎯', label: 'גלגל עכשיו!', pulse: true },
  MONITORING:  { bg: 'signal-watch',  border: '#f59e0b', icon: '👁', label: 'מעקב פעיל',   pulse: false },
  WAIT:        { bg: 'signal-wait',   border: '#f97316', icon: '⏳', label: 'המתן',         pulse: false },
  STRONG_WAIT: { bg: 'signal-stop',   border: '#ef4444', icon: '🚫', label: 'המתן — יקר',  pulse: false },
};

interface Props {
  signal: RollSignal | null;
  fairMid?: number;
  numContracts?: number;
}

export default function SignalPanel({ signal, fairMid, numContracts = 9 }: Props) {
  if (!signal) {
    return (
      <div className="card signal-card signal-idle">
        <div className="signal-icon">📡</div>
        <div className="signal-title">מאסף נתונים...</div>
        <div className="signal-desc">המערכת לומדת את השוק — יידרשו לפחות 5 דגימות</div>
      </div>
    );
  }

  const cfg = SIGNAL_CONFIG[signal.signalType];
  const totalCost = fairMid ? fairMid * numContracts * 100 : undefined;

  return (
    <div className={`card signal-card ${cfg.bg} ${cfg.pulse ? 'signal-pulse' : ''}`}
      style={{ borderColor: cfg.border }}>

      {/* Animated glow ring on ROLL_NOW */}
      {cfg.pulse && <div className="signal-glow" style={{ borderColor: cfg.border }} />}

      <div className="signal-header">
        <span className="signal-icon">{cfg.icon}</span>
        <div>
          <div className="signal-label">{cfg.label}</div>
          <div className="signal-score-line">
            ציון: <span className="signal-score" style={{ color: cfg.border }}>{signal.score}</span>/100
          </div>
        </div>
      </div>

      {/* Score bar */}
      <div className="score-bar-bg">
        <div
          className="score-bar-fill"
          style={{ width: `${signal.score}%`, background: cfg.border }}
        />
      </div>

      {/* Fair mid price */}
      {fairMid && (
        <div className="fair-price-box">
          <span className="fair-price-label">מחיר אמצע הוגן:</span>
          <span className="fair-price-value">${fairMid.toFixed(2)}</span>
          {totalCost && (
            <span className="fair-price-total">
              ({numContracts} חוזים = ${(totalCost).toFixed(0)})
            </span>
          )}
        </div>
      )}

      {/* Reasons */}
      {signal.reasons.length > 0 && (
        <div className="signal-reasons">
          <div className="reasons-title success-color">✅ גורמים חיוביים:</div>
          {signal.reasons.map((r, i) => (
            <div key={i} className="reason-row success-color">• {r}</div>
          ))}
        </div>
      )}

      {/* Warnings */}
      {signal.warnings.length > 0 && (
        <div className="signal-reasons mt-8">
          <div className="reasons-title warning-color">⚠️ אזהרות:</div>
          {signal.warnings.map((w, i) => (
            <div key={i} className="reason-row warning-color">• {w}</div>
          ))}
        </div>
      )}

      {/* Estimated savings */}
      {signal.estimatedSavings !== undefined && signal.estimatedSavings > 0 && (
        <div className="savings-box">
          💰 חיסכון מוערך לעומת ממוצע: ${signal.estimatedSavings.toFixed(0)}
        </div>
      )}
    </div>
  );
}
