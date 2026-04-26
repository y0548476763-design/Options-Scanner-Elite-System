// ================================================
// LEAPS Roll Optimizer — Core Calculations
// ================================================

import { RollSample, RollStatistics, RollSignal, SignalType } from './types';

/**
 * Calculates the composite optimization score (0–100).
 * Higher = better opportunity to roll (cheaper).
 */
export function calculateOptimizationScore(
  sample: Partial<RollSample>,
  stats: RollStatistics | null
): number {
  let score = 50; // Baseline
  const reasons: string[] = [];

  if (!stats || stats.sampleCount < 5) {
    // Not enough data yet — neutral score
    return 50;
  }

  // --- Factor 1: Relative Cost % vs 7-day average (max 35 pts) ---
  const currentRelCost = sample.relativeCostPct ?? (sample.totalCostPerDay && sample.currentLeapsMid ? (sample.totalCostPerDay / sample.currentLeapsMid) * 100 : null);
  
  if (currentRelCost && stats.avgRelativeCostPct7d > 0) {
    const costRatio = currentRelCost / stats.avgRelativeCostPct7d;
    if (costRatio < 0.75) score += 35;       // very cheap
    else if (costRatio < 0.90) score += 20;  // cheap
    else if (costRatio < 1.00) score += 10;  // slightly below average
    else if (costRatio < 1.10) score -= 10;  // slightly above average
    else if (costRatio < 1.25) score -= 20;  // expensive
    else score -= 30;                         // very expensive
  }

  // --- Factor 2: IV level vs 7-day average (max 25 pts) ---
  if (sample.iv && stats.avgIV7d > 0) {
    const ivRatio = sample.iv / stats.avgIV7d;
    if (ivRatio < 0.80) score += 25;       // IV very low → options cheap
    else if (ivRatio < 0.90) score += 15;
    else if (ivRatio < 1.00) score += 5;
    else if (ivRatio < 1.10) score -= 5;
    else if (ivRatio < 1.25) score -= 15;
    else score -= 20;                        // IV elevated → options expensive
  }

  // --- Factor 3: Roll cost vs theta decay (max 25 pts) ---
  // If roll cost < 30 days of theta it "pays for itself" quickly
  if (sample.totalRollCost && sample.currentLeapsTheta) {
    const thetaDays = Math.abs(sample.currentLeapsTheta) * 30;
    const ratio = sample.totalRollCost / thetaDays;
    if (ratio < 0.5) score += 25;
    else if (ratio < 0.75) score += 15;
    else if (ratio < 1.0) score += 5;
    else if (ratio < 1.25) score -= 5;
    else score -= 15;
  }

  // --- Factor 4: Trend (max 15 pts) ---
  if (stats.trend === 'FALLING') score += 15;
  else if (stats.trend === 'RISING') score -= 10;

  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Generate a signal/recommendation based on current sample + statistics.
 */
export function generateSignal(
  sample: RollSample | null,
  stats: RollStatistics | null,
  scoreThreshold: number = 75,
  activeSession?: any // Passed from API
): RollSignal {
  if (!sample || !stats) {
    return {
      isOptimal: false,
      score: 0,
      signalType: 'MONITORING',
      reasons: ['אוסף נתונים... המתן לדגימות נוספות'],
      warnings: [],
    };
  }

  const score = sample.optimizationScore;
  const reasons: string[] = [];
  const warnings: string[] = [];

  // Marginal Relative Daily Cost (% of position)
  const currentMdcPct = sample.relativeCostPct ?? (sample.totalCostPerDay && sample.currentLeapsMid ? (sample.totalCostPerDay / sample.currentLeapsMid) * 100 : 0);
  const avgMdc7dPct = stats.avgRelativeCostPct7d;
  const avgMdcAllPct = stats.avgRelativeCostPctAllTime;
  
  // 1. Relative Value Logic (The Hunter - Base on Relative %)
  const isHistoricallyCheap = stats.percentileRankAllTime < 20;
  const isCheapVsAverage = (avgMdc7dPct > 0 && currentMdcPct < (avgMdc7dPct * 0.92)) || 
                           (avgMdcAllPct > 0 && currentMdcPct < (avgMdcAllPct * 0.92));

  if (isCheapVsAverage) {
    const refAvg = currentMdcPct < avgMdc7dPct ? avgMdc7dPct : avgMdcAllPct;
    const savingsPct = ((1 - currentMdcPct / refAvg) * 100).toFixed(1);
    reasons.push(`הזדמנות! העלות היחסית זולה ב-${savingsPct}% מהממוצע`);
  }
  
  if (isHistoricallyCheap) {
    reasons.push(`פרסנטיל ${stats.percentileRankAllTime.toFixed(0)}% — מחיר מהזולים ביותר שנמדדו מתחילת הסשן`);
  }

  if (sample.isCapitalExtraction) {
    reasons.push("חילוץ הון: דלתא > 0.90 — מומלץ לגלגל Up & Out");
  }

  // Determine signal type based on relative performance
  let signalType: SignalType;
  if (sample.isCapitalExtraction || (isCheapVsAverage && isHistoricallyCheap)) {
    signalType = 'ROLL_NOW';
  } else if (isCheapVsAverage || isHistoricallyCheap) {
    signalType = 'MONITORING';
  } else if (currentMdcPct < avgMdc7dPct) {
    signalType = 'WAIT';
  } else {
    signalType = 'STRONG_WAIT';
  }

  return {
    isOptimal: isCheapVsAverage || isHistoricallyCheap,
    score: sample.isCapitalExtraction ? 100 : (isCheapVsAverage && isHistoricallyCheap ? 95 : score),
    signalType,
    reasons,
    warnings: currentMdcPct > avgMdc7dPct ? ["המחיר היחסי כעת יקר מהממוצע השבועי — כדאי להמתין"] : [],
    fairMidPrice: sample.rollCostMid,
  };
}

/**
 * Compute statistics over an array of samples.
 */
export function computeStatistics(samples: RollSample[]): RollStatistics | null {
  if (samples.length === 0) return null;

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const samples7d = samples.filter(s => new Date(s.timestamp) >= sevenDaysAgo);
  const samples30d = samples.filter(s => new Date(s.timestamp) >= thirtyDaysAgo);

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;

  const getMetric = (s: RollSample) => s.relativeCostPct ?? (s.totalCostPerDay / (s.currentLeapsMid || 1) * 100);

  const costs7d = samples7d.map(getMetric);
  const costs30d = samples30d.map(getMetric);
  const costsAll = samples.map(getMetric);

  // Fallbacks to actual $ cost for display averages
  const absCosts7d = samples7d.map(s => s.totalCostPerDay);
  const absCosts30d = samples30d.map(s => s.totalCostPerDay);
  const absCostsAll = samples.map(s => s.totalCostPerDay);

  // Helper for percentile rank (0=cheapest, 100=most expensive)
  const getPercentile = (arr: number[], val: number) => {
    if (arr.length === 0) return 50;
    const sorted = [...arr].sort((a, b) => a - b);
    const count = sorted.filter(c => c <= val).length;
    return (count / sorted.length) * 100;
  };

  const latestCost = getMetric(samples[samples.length - 1]);

  // Trend: compare last 5 vs previous 5 (using the relative % metric)
  let trend: 'RISING' | 'FALLING' | 'STABLE' = 'STABLE';
  if (samples.length >= 10) {
    const recent5 = avg(samples.slice(-5).map(getMetric));
    const prev5 = avg(samples.slice(-10, -5).map(getMetric));
    if (recent5 > prev5 * 1.03) trend = 'RISING';
    else if (recent5 < prev5 * 0.97) trend = 'FALLING';
  }

  return {
    avgCostPerDay7d: absCosts7d.length > 0 ? avg(absCosts7d) : 0, 
    avgRelativeCostPct7d: costs7d.length > 0 ? avg(costs7d) : 0,
    avgCostPerDay30d: absCosts30d.length > 0 ? avg(absCosts30d) : 0,
    avgCostPerDayAllTime: absCostsAll.length > 0 ? avg(absCostsAll) : 0,
    avgRelativeCostPctAllTime: costsAll.length > 0 ? avg(costsAll) : 0,
    avgIV7d: samples7d.length > 0 ? avg(samples7d.map(s => s.iv)) : 0,
    avgTotalRollCost7d: samples7d.length > 0 ? avg(samples7d.map(s => s.totalRollCost)) : 0,
    sampleCount: samples.length,
    lastSampleTime: samples[samples.length - 1].timestamp,
    percentileRank: getPercentile(costs30d, latestCost),
    percentileRankAllTime: getPercentile(costsAll, latestCost),
    trend,
  };
}
