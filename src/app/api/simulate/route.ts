import { NextRequest, NextResponse } from 'next/server';
import { getLatestSample, getRecentSamples, insertSample, getSessions } from '@/lib/database';
import { computeStatistics, calculateOptimizationScore } from '@/lib/calculations';
import { RollSample, RollSession } from '@/lib/types';

function generateMockSample(session: RollSession, prevSample?: RollSample | null): Omit<RollSample, 'id'> {
  const now = new Date();

  const baseSpot = prevSample?.spotPrice ?? (session.sourceStrike * 1.5); // Just a rough realistic baseline
  const spotChange = (Math.random() - 0.5) * (baseSpot * 0.01);
  const spotPrice = baseSpot + spotChange;
  
  // They could be same or different tickers
  const isSameTicker = session.sourceTicker === session.targetTicker;
  const targetSpotPrice = isSameTicker ? spotPrice : (prevSample?.targetSpotPrice ?? (session.sourceStrike * 1.5)) + (Math.random() - 0.5) * 2;

  const baseVIX = prevSample ? (prevSample.vix + (Math.random() - 0.5) * 1.5) : 18;
  const vix = Math.max(12, Math.min(35, baseVIX));
  const iv = vix * 0.9 + (Math.random() - 0.5) * 2;

  const sourceDTE = Math.max(0, Math.floor((new Date(session.sourceExpiry).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)));
  
  const currentLeapsDTE = prevSample
    ? Math.max(0, prevSample.currentLeapsDTE - Math.floor(Math.random() * 2))
    : sourceDTE;
    
  const currentLeapsStrike = session.sourceStrike;
  const currentLeapsMid = tickerBaseMid(iv, currentLeapsDTE, spotPrice, currentLeapsStrike);
  const currentLeapsDelta = 0.78 + Math.random() * 0.05; // mock
  const currentLeapsTheta = -(currentLeapsMid * 0.0015);
  const currentLeapsIV = iv + (Math.random() - 0.5) * 2;

  const newLeapsDTE = session.targetDTE;
  const newLeapsStrike = Math.round(targetSpotPrice * 0.97 / 5) * 5;
  const newLeapsMid = tickerBaseMid(iv, newLeapsDTE, targetSpotPrice, newLeapsStrike);
  const newLeapsDelta = session.targetDelta + (Math.random() - 0.5) * 0.02;

  const rollCostMid = newLeapsMid - currentLeapsMid;
  const daysAdded = Math.max(1, newLeapsDTE - currentLeapsDTE);
  const costPerDay = rollCostMid / daysAdded;

  // Delta gap logic for target setup
  const deltaGap = Math.abs(currentLeapsDelta - session.targetDelta);
  const deltaAdjustmentCost = deltaGap > 0.05 ? deltaGap * spotPrice * 0.5 : 0;
  
  const totalRollCost = rollCostMid + deltaAdjustmentCost;
  const totalCostPerDay = totalRollCost / daysAdded;

  return {
    sessionId: session.id!,
    timestamp: now.toISOString(),
    ticker: session.targetTicker,
    sourceTicker: session.sourceTicker,
    spotPrice,
    targetSpotPrice,
    currentLeapsStrike,
    currentLeapsDTE,
    currentLeapsMid,
    currentLeapsDelta,
    currentLeapsTheta,
    currentLeapsIV,
    newLeapsStrike,
    newLeapsDTE,
    newLeapsMid,
    newLeapsDelta,
    rollCostMid,
    daysAdded,
    costPerDay,
    iv,
    vix,
    deltaAdjustmentCost,
    totalRollCost,
    totalCostPerDay,
    optimizationScore: 50,
  };
}

function tickerBaseMid(iv: number, dte: number, spot: number, strike: number): number {
  const years = Math.max(0.01, dte / 365);
  const intrinsic = Math.max(0, spot - strike);
  const timeValue = spot * (iv / 100) * Math.sqrt(years) * 0.4;
  return Math.max(0.05, intrinsic + timeValue + (Math.random() - 0.5) * 1.5);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { count = 1 } = body as { count?: number };
    const sessions = getSessions().filter(s => s.isActive);
    const results = [];

    if (sessions.length === 0) {
       return NextResponse.json({ error: 'No active sessions to simulate.' }, { status: 400 });
    }

    for (const session of sessions) {
      let prevSample = getLatestSample(session.id!);

      for (let i = 0; i < Math.min(count, 50); i++) {
        const sample = generateMockSample(session, prevSample);

        const recentSamples = getRecentSamples(session.id!, 30);
        const statistics = computeStatistics(recentSamples);
        const score = calculateOptimizationScore(sample, statistics);
        
        const full = { ...sample, optimizationScore: score };
        const id = insertSample(full);

        results.push({ id, sessionId: session.id, optimizationScore: score });
        prevSample = { ...full, id };
      }
    }

    return NextResponse.json({ ok: true, generated: results.length, sessionsProcessed: sessions.length });
  } catch (err) {
    console.error('[POST /api/simulate]', err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
