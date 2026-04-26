import { NextRequest, NextResponse } from 'next/server';
import { getLatestSample, getRecentSamples, getSettings, insertSample, getSessions } from '@/lib/database';
import { computeStatistics, generateSignal, calculateOptimizationScore } from '@/lib/calculations';
import { DashboardData, RollSample } from '@/lib/types';

// ─── GET /api/data ────────────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionIdParam = searchParams.get('sessionId');
    const days = parseInt(searchParams.get('days') ?? '30');

    const sessions = getSessions();
    if (sessions.length === 0) {
      return NextResponse.json({ error: 'No active sessions' }, { status: 404 });
    }

    const activeSession = sessionIdParam
      ? sessions.find(s => s.id === parseInt(sessionIdParam, 10))
      : sessions[0];

    if (!activeSession) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    const sessionId = activeSession.id!;
    const settings = getSettings();
    const latestSample = getLatestSample(sessionId);
    const recentSamples = getRecentSamples(sessionId, days);
    
    // We add statistics only if enough samples exist, or just partial calculations
    const statistics = computeStatistics(recentSamples);
    
    // The previous generateSignal was generic, we update it to use activeSession context
    const signal = generateSignal(latestSample, statistics, settings.alertScoreThreshold, activeSession);

    // Determine market status (US Eastern time)
    const now = new Date();
    const nyTime = new Date(now.toLocaleString('en-US', { timeZone: 'America/New_York' }));
    const hours = nyTime.getHours();
    const minutes = nyTime.getMinutes();
    const day = nyTime.getDay();
    const totalMinutes = hours * 60 + minutes;

    let marketStatus: DashboardData['marketStatus'] = 'CLOSED';
    if (day >= 1 && day <= 5) {
      if (totalMinutes >= 9 * 60 + 30 && totalMinutes < 16 * 60) marketStatus = 'OPEN';
      else if (totalMinutes >= 4 * 60 && totalMinutes < 9 * 60 + 30) marketStatus = 'PRE_MARKET';
      else if (totalMinutes >= 16 * 60 && totalMinutes < 20 * 60) marketStatus = 'AFTER_HOURS';
    }

    const data: DashboardData & { activeSession: any; sessions: any[] } = {
      latestSample,
      recentSamples,
      statistics,
      signal,
      settings: settings as any,
      marketStatus,
      lastUpdated: new Date().toISOString(),
      activeSession,
      sessions,
    };

    return NextResponse.json(data);
  } catch (err) {
    console.error('[GET /api/data]', err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

// ─── POST /api/data ───────────────────────────────────────────────────────────
// Called by the Python engine to save a new sample
export async function POST(req: NextRequest) {
  try {
    const body: Omit<RollSample, 'id' | 'optimizationScore'> = await req.json();

    if (!body.sessionId) {
      return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
    }

    // Compute statistics so far for scoring
    const recentSamples = getRecentSamples(body.sessionId, 30);
    const statistics = computeStatistics(recentSamples);
    const score = calculateOptimizationScore(body, statistics);

    const sample: Omit<RollSample, 'id'> = { ...body, optimizationScore: score };
    const id = insertSample(sample);

    return NextResponse.json({ id, optimizationScore: score });
  } catch (err) {
    console.error('[POST /api/data]', err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
