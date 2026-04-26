// ================================================
// LEAPS Roll Optimizer — TypeScript Type Definitions
// ================================================

export interface RollSession {
  id?: number;
  name: string;
  sourceTicker: string;
  sourceStrike: number;
  sourceExpiry: string; // ISO date string (YYYY-MM-DD)
  sourceOriginalPrice?: number; // The price they originally bought the LEAPS for
  targetTicker: string;
  targetDelta: number;
  targetDTE: number;
  isActive: boolean;
  numContracts: number;
}

export interface RollSample {
  id?: number;
  sessionId: number;  // NEW: explicitly tie samples to sessions
  timestamp: string;
  ticker: string;     // Represents targetTicker context, keeping for charts compatibility
  sourceTicker: string; // The original ticker rolled FROM
  spotPrice: number;
  targetSpotPrice: number;

  // Current (old) LEAPS - user's defined hold
  currentLeapsStrike: number;
  currentLeapsDTE: number;
  currentLeapsMid: number;
  currentLeapsDelta: number;
  currentLeapsTheta: number;
  currentLeapsIV: number;

  // New LEAPS (target delta 0.8, 540 DTE)
  newLeapsStrike: number;
  newLeapsDTE: number;
  newLeapsMid: number;
  newLeapsDelta: number;
  actualFoundDelta?: number;   // NEW: The actual delta found in the market/calculated
  isDeltaCalculated?: boolean; // NEW: Whether we had to calculate it manually

  // Roll Calculations (E-CPD Protocol)
  rollCostMid: number;       // Keep for legacy compatibility
  daysAdded: number;         // Keep for legacy compatibility
  costPerDay: number;        // Keep for legacy compatibility
  
  extrinsicDebit?: number;   // NEW: (New Extrinsic - Old Extrinsic)
  daysGained?: number;       // NEW: (New Expiry - Old Expiry)
  ecpd?: number;             // NEW: extrinsicDebit / daysGained
  isEcpdOptimal?: boolean;   // NEW: ecpd < abs(theta)

  // Market Context
  iv: number;                // ATM IV %
  vix: number;               // VIX

  // Delta Adjustment
  deltaAdjustmentCost: number;  // Extra cost to reach delta 0.8
  totalRollCost: number;        // rollCostMid + deltaAdjustmentCost
  totalCostPerDay: number;      // totalRollCost / daysAdded

  // Forward-Friction Model Metrics
  forwardTheta?: number;      // Theta at the 360 DTE reference point
  spreadFriction?: number;    // Total Ask-Mid cost for both legs
  thetaSavings?: number;      // (CurrentTheta - ForwardTheta) * DaysTo360
  isCapitalExtraction?: boolean; // True if delta > 0.90

  // Economic True Cost Model
  cashDebit?: number;         // New Mid - Old Mid (Market cost)
  unusedExtrinsic?: number;   // max(0, DTE - 360) * |Theta|
  economicTrueCost?: number;  // cashDebit + unusedExtrinsic

  // Relative Cost Metrics (new)
  relativeCostPct?: number;        // costPerDay / currentLeapsMid * 100 — עלות ביחס לפוזיציה
  rollCostPctOfPosition?: number;  // economicTrueCost / currentLeapsMid * 100

  // Price Quality Indicators (new)
  isLivePrice?: boolean;           // True = real bid/ask from Yahoo, False = illiquid/calculated
  priceQuality?: 'LIVE' | 'ILLIQUID' | 'CALCULATED'; // Quality of source LEAPS pricing

  // Found Target Info (new) — which contract was actually evaluated
  foundTargetExpiry?: string;      // Actual expiry date used for new LEAPS
  foundTargetStrike?: number;      // Actual strike found (may differ from newLeapsStrike)

  // Optimization
  optimizationScore: number;   // 0–100
}

export interface RollStatistics {
  avgCostPerDay7d: number;
  avgRelativeCostPct7d: number;  // NEW: to anchor optimization score
  avgCostPerDay30d: number;
  avgCostPerDayAllTime: number;
  avgRelativeCostPctAllTime: number; // NEW
  avgIV7d: number;
  avgTotalRollCost7d: number;
  sampleCount: number;
  lastSampleTime: string;
  percentileRank: number; // vs 30d history (based on relative cost)
  percentileRankAllTime: number; // vs entire session history
  trend: 'RISING' | 'FALLING' | 'STABLE';
}

export type SignalType = 'ROLL_NOW' | 'WAIT' | 'STRONG_WAIT' | 'MONITORING';

export interface RollSignal {
  isOptimal: boolean;
  score: number;
  signalType: SignalType;
  reasons: string[];
  warnings: string[];
  estimatedSavings?: number;
  fairMidPrice?: number;
}

export interface SystemSettings {
  ticker: string;
  numContracts: number;
  targetDelta: number;       // 0.8
  targetDTE: number;         // 540
  rollTriggerDTE: number;    // 360
  sampleIntervalMinutes: number;
  telegramBotToken: string;
  telegramChatId: string;
  alertScoreThreshold: number;  // default 75
  costPerDayThreshold: number;
  ivThreshold: number;
  isMonitoring: boolean;
  tradingHoursStart: string;   // "09:30"
  tradingHoursEnd: string;     // "16:00"
}

export interface DashboardData {
  latestSample: RollSample | null;
  recentSamples: RollSample[];
  statistics: RollStatistics | null;
  signal: RollSignal | null;
  settings: SystemSettings;
  marketStatus: 'OPEN' | 'CLOSED' | 'PRE_MARKET' | 'AFTER_HOURS';
  lastUpdated: string;
}
