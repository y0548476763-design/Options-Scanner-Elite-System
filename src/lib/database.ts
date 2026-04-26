// ================================================
// LEAPS Roll Optimizer — SQLite Database Layer
// Server-side only (Next.js API routes)
// ================================================

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { RollSample, SystemSettings, RollSession } from './types';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DB_DIR, 'leaps_optimizer.db');

let _db: Database.Database | null = null;

function getDb(): Database.Database {
  if (_db) return _db;

  // Ensure data directory exists
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = DELETE'); // Changed from WAL for GCS FUSE stability
  _db.pragma('foreign_keys = ON');

  console.log('[VERSION-FIX-ALPHA] Database initialized with DELETE mode');
  initSchema(_db);
  return _db;
}

function initSchema(db: Database.Database) {
  // NEW: Multi-session support. If we are updating an old DB without these, we need to alter or drop.
  // We'll use IF NOT EXISTS, but we'll also check if session_id exists in roll_samples.
  
  db.exec(`
    CREATE TABLE IF NOT EXISTS roll_sessions (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      name            TEXT NOT NULL,
      source_ticker   TEXT NOT NULL,
      source_strike   REAL NOT NULL,
      source_dte      INTEGER NOT NULL DEFAULT 0,
      source_expiry   TEXT NOT NULL DEFAULT '2026-06-19',
      source_original_price REAL NOT NULL DEFAULT 0,
      target_ticker   TEXT NOT NULL,
      target_delta    REAL NOT NULL,
      target_dte      INTEGER NOT NULL,
      num_contracts   INTEGER NOT NULL DEFAULT 1,
      is_active       INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alerts_log (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp    TEXT NOT NULL,
      channel      TEXT NOT NULL,
      message      TEXT NOT NULL,
      score        INTEGER,
      success      INTEGER NOT NULL DEFAULT 1
    );
  `);

  // Handle migration of roll_samples
  const tryQuery = db.prepare("SELECT count(*) FROM pragma_table_info('roll_samples') WHERE name='session_id'").get() as { 'count(*)': number };
  if (tryQuery['count(*)'] === 0) {
    db.exec(`DROP TABLE IF EXISTS roll_samples`); // Drop old monolithic table to avoid messy migrations
  }
  
  // Safe Alter for source_original_price
  const priceQuery = db.prepare("SELECT count(*) FROM pragma_table_info('roll_sessions') WHERE name='source_original_price'").get() as { 'count(*)': number };
  if (priceQuery['count(*)'] === 0) {
    db.exec(`ALTER TABLE roll_sessions ADD COLUMN source_original_price REAL NOT NULL DEFAULT 0`);
  }

  const expiryQuery = db.prepare("SELECT count(*) FROM pragma_table_info('roll_sessions') WHERE name='source_expiry'").get() as { 'count(*)': number };
  if (expiryQuery['count(*)'] === 0) {
    db.exec(`ALTER TABLE roll_sessions ADD COLUMN source_expiry TEXT NOT NULL DEFAULT '2026-06-19'`);
  }

  // FORCE MIGRATION: Ensure source_dte has a default and is NOT NULL
  const dteQuery = db.prepare("SELECT count(*) FROM pragma_table_info('roll_sessions') WHERE name='source_dte'").get() as { 'count(*)': number };
  if (dteQuery['count(*)'] === 0) {
    db.exec(`ALTER TABLE roll_sessions ADD COLUMN source_dte INTEGER NOT NULL DEFAULT 0`);
  } else {
    // Column exists. We need to check if it's the old version without a default value that causes errors.
    // SQLite doesn't let us easily check the default value string via SQL, 
    // but we can just use the try-catch block for the insertion later.
    // However, to be extra safe, we'll ensure any existing record has a value.
    db.exec(`UPDATE roll_sessions SET source_dte = 0 WHERE source_dte IS NULL`);
  }

  // Graceful migration for new fields in roll_samples
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN cash_debit REAL`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN extrinsic_debit REAL`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN unused_extrinsic REAL`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN economic_true_cost REAL`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN is_capital_extraction INTEGER DEFAULT 0`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN forward_theta REAL`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN spread_friction REAL`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN theta_savings REAL`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN relative_cost_pct REAL`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN roll_cost_pct_of_position REAL`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN is_live_price INTEGER DEFAULT 0`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN price_quality TEXT DEFAULT 'CALCULATED'`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN found_target_expiry TEXT`) } catch (e) {}
  try { db.exec(`ALTER TABLE roll_samples ADD COLUMN found_target_strike REAL`) } catch (e) {}

  db.exec(`
    CREATE TABLE IF NOT EXISTS roll_samples (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id            INTEGER NOT NULL,
      timestamp             TEXT NOT NULL,
      ticker                TEXT NOT NULL,
      source_ticker         TEXT NOT NULL,
      spot_price            REAL NOT NULL,
      target_spot_price     REAL NOT NULL,
      current_leaps_strike  REAL NOT NULL,
      current_leaps_dte     INTEGER NOT NULL,
      current_leaps_mid     REAL NOT NULL,
      current_leaps_delta   REAL NOT NULL,
      current_leaps_theta   REAL NOT NULL,
      current_leaps_iv      REAL NOT NULL,
      new_leaps_strike      REAL NOT NULL,
      new_leaps_dte         INTEGER NOT NULL,
      new_leaps_mid         REAL NOT NULL,
      new_leaps_delta       REAL NOT NULL,
      actual_found_delta    REAL,
      is_delta_calculated   INTEGER DEFAULT 0,
      extrinsic_debit       REAL,
      days_gained           INTEGER,
      ecpd                  REAL,
      is_ecpd_optimal       INTEGER DEFAULT 0,
      forward_theta         REAL,
      spread_friction       REAL,
      theta_savings         REAL,
      is_capital_extraction INTEGER DEFAULT 0,
      cash_debit            REAL,
      unused_extrinsic      REAL,
      economic_true_cost    REAL,
      roll_cost_mid         REAL NOT NULL,
      days_added            INTEGER NOT NULL,
      cost_per_day          REAL NOT NULL,
      iv                    REAL NOT NULL,
      vix                   REAL NOT NULL,
      delta_adjustment_cost REAL NOT NULL DEFAULT 0,
      total_roll_cost       REAL NOT NULL,
      total_cost_per_day    REAL NOT NULL,
      optimization_score    INTEGER NOT NULL DEFAULT 50,
      FOREIGN KEY(session_id) REFERENCES roll_sessions(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_samples_timestamp ON roll_samples(timestamp);
    CREATE INDEX IF NOT EXISTS idx_samples_session   ON roll_samples(session_id);
  `);

  // Seed default settings if not present
  const existingSet = db.prepare('SELECT key FROM settings WHERE key = ?').get('alertScoreThreshold');
  if (!existingSet) {
    const defaults = {
      telegramBotToken: '',
      telegramChatId: '',
      alertScoreThreshold: '75',
      costPerDayThreshold: '0.10',
      ivThreshold: '25',
      isMonitoring: 'false',
      tradingHoursStart: '09:30',
      tradingHoursEnd: '16:00',
    };
    const insert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(defaults)) {
      insert.run(k, v);
    }
  }

  // Ensure at least one default session exists if there are none
  const existingSession = db.prepare('SELECT count(*) as c FROM roll_sessions').get() as { c: number };
  if (existingSession.c === 0) {
    insertSession({
      name: "QQQ 540 DTE Roll",
      sourceTicker: "QQQ",
      sourceStrike: 350,
      sourceExpiry: "2026-06-19",
      sourceOriginalPrice: 0,
      targetTicker: "QQQ",
      targetDelta: 0.8,
      targetDTE: 540,
      isActive: true,
      numContracts: 9
    });
  }
}

// ─── SESSIONS ────────────────────────────────────────────────────────────────

export function insertSession(s: Omit<RollSession, 'id'>): number {
  try {
    const db = getDb();
    const res = db.prepare(`
      INSERT INTO roll_sessions (
        name, source_ticker, source_strike, source_expiry, source_original_price, source_dte,
        target_ticker, target_delta, target_dte, is_active, num_contracts
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
    `).run(s.name, s.sourceTicker, s.sourceStrike, s.sourceExpiry, s.sourceOriginalPrice || 0, s.targetTicker, s.targetDelta, s.targetDTE, s.isActive ? 1 : 0, s.numContracts);
    console.log(`Successfully created session ${res.lastInsertRowid}: ${s.name}`);
    return res.lastInsertRowid as number;
  } catch (error) {
    console.error('Critical Database Error (insertSession):', error);
    throw error;
  }
}

export function updateSession(s: RollSession): void {
  try {
    const db = getDb();
    db.prepare(`
      UPDATE roll_sessions SET 
        name=?, source_ticker=?, source_strike=?, source_expiry=?, source_original_price=?, source_dte=0,
        target_ticker=?, target_delta=?, target_dte=?, is_active=?, num_contracts=?
      WHERE id=?
    `).run(s.name, s.sourceTicker, s.sourceStrike, s.sourceExpiry, s.sourceOriginalPrice || 0, s.targetTicker, s.targetDelta, s.targetDTE, s.isActive ? 1 : 0, s.numContracts, s.id);
    console.log(`Successfully updated session ${s.id}: ${s.name}`);
  } catch (error) {
    console.error('Critical Database Error (updateSession):', error);
    throw error;
  }
}

export function deleteSession(id: number): void {
  const db = getDb();
  db.prepare('DELETE FROM roll_sessions WHERE id=?').run(id);
}

export function getSessions(): RollSession[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM roll_sessions').all() as any[];
  return rows.map(r => ({
    id: r.id,
    name: r.name,
    sourceTicker: r.source_ticker,
    sourceStrike: r.source_strike,
    sourceExpiry: r.source_expiry,
    sourceOriginalPrice: r.source_original_price,
    targetTicker: r.target_ticker,
    targetDelta: r.target_delta,
    targetDTE: r.target_dte,
    numContracts: r.num_contracts,
    isActive: r.is_active === 1
  }));
}

// ─── SAMPLES ─────────────────────────────────────────────────────────────────

export function insertSample(s: Omit<RollSample, 'id'>): number {
  const db = getDb();
  const result = db.prepare(`
    INSERT INTO roll_samples (
      session_id, timestamp, ticker, source_ticker, spot_price, target_spot_price,
      current_leaps_strike, current_leaps_dte, current_leaps_mid, current_leaps_delta, current_leaps_theta, current_leaps_iv,
      new_leaps_strike, new_leaps_dte, new_leaps_mid, new_leaps_delta,
      actual_found_delta, is_delta_calculated,
      extrinsic_debit, days_gained, ecpd, is_ecpd_optimal,
      cash_debit, unused_extrinsic, economic_true_cost,
      forward_theta, spread_friction, theta_savings, is_capital_extraction,
      roll_cost_mid, days_added, cost_per_day,
      iv, vix, delta_adjustment_cost, total_roll_cost, total_cost_per_day, optimization_score,
      relative_cost_pct, roll_cost_pct_of_position,
      is_live_price, price_quality,
      found_target_expiry, found_target_strike
    ) VALUES (
      @sessionId, @timestamp, @ticker, @sourceTicker, @spotPrice, @targetSpotPrice,
      @currentLeapsStrike, @currentLeapsDTE, @currentLeapsMid, @currentLeapsDelta, @currentLeapsTheta, @currentLeapsIV,
      @newLeapsStrike, @newLeapsDTE, @newLeapsMid, @newLeapsDelta,
      @actualFoundDelta, @isDeltaCalculated,
      @extrinsicDebit, @daysGained, @ecpd, @isEcpdOptimal,
      @cashDebit, @unusedExtrinsic, @economicTrueCost,
      @forwardTheta, @spreadFriction, @thetaSavings, @isCapitalExtraction,
      @rollCostMid, @daysAdded, @costPerDay,
      @iv, @vix, @deltaAdjustmentCost, @totalRollCost, @totalCostPerDay, @optimizationScore,
      @relativeCostPct, @rollCostPctOfPosition,
      @isLivePrice, @priceQuality,
      @foundTargetExpiry, @foundTargetStrike
    )
  `).run({
    ...s,
    isDeltaCalculated: s.isDeltaCalculated ? 1 : 0,
    isEcpdOptimal: s.isEcpdOptimal ? 1 : 0,
    isCapitalExtraction: s.isCapitalExtraction ? 1 : 0,
    isLivePrice: s.isLivePrice ? 1 : 0,
    relativeCostPct: s.relativeCostPct ?? null,
    rollCostPctOfPosition: s.rollCostPctOfPosition ?? null,
    priceQuality: s.priceQuality ?? 'CALCULATED',
    foundTargetExpiry: s.foundTargetExpiry ?? null,
    foundTargetStrike: s.foundTargetStrike ?? null,
  });
  return result.lastInsertRowid as number;
}

export function getRecentSamples(sessionId: number, limitDays: number = 30): RollSample[] {
  const db = getDb();
  const since = new Date(Date.now() - limitDays * 24 * 60 * 60 * 1000).toISOString();
  const rows = db.prepare(`
    SELECT * FROM roll_samples
    WHERE session_id = ? AND timestamp >= ?
    ORDER BY timestamp ASC
  `).all(sessionId, since) as Record<string, unknown>[];
  return rows.map(mapRow);
}

export function getLatestSample(sessionId: number): RollSample | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT * FROM roll_samples WHERE session_id = ? ORDER BY timestamp DESC LIMIT 1
  `).get(sessionId) as Record<string, unknown> | undefined;
  return row ? mapRow(row) : null;
}

function mapRow(row: Record<string, unknown>): RollSample {
  return {
    id: row.id as number,
    sessionId: row.session_id as number,
    timestamp: row.timestamp as string,
    ticker: row.ticker as string,
    sourceTicker: row.source_ticker as string,
    spotPrice: row.spot_price as number,
    targetSpotPrice: row.target_spot_price as number,
    currentLeapsStrike: row.current_leaps_strike as number,
    currentLeapsDTE: row.current_leaps_dte as number,
    currentLeapsMid: row.current_leaps_mid as number,
    currentLeapsDelta: row.current_leaps_delta as number,
    currentLeapsTheta: row.current_leaps_theta as number,
    currentLeapsIV: row.current_leaps_iv as number,
    newLeapsStrike: row.new_leaps_strike as number,
    newLeapsDTE: row.new_leaps_dte as number,
    newLeapsMid: row.new_leaps_mid as number,
    newLeapsDelta: row.new_leaps_delta as number,
    actualFoundDelta: row.actual_found_delta as number,
    isDeltaCalculated: row.is_delta_calculated === 1,
    extrinsicDebit: row.extrinsic_debit as number,
    daysGained: row.days_gained as number,
    ecpd: row.ecpd as number,
    isEcpdOptimal: row.is_ecpd_optimal === 1,
    forwardTheta: row.forward_theta as number,
    spreadFriction: row.spread_friction as number,
    thetaSavings: row.theta_savings as number,
    isCapitalExtraction: row.is_capital_extraction === 1,
    cashDebit: row.cash_debit as number,
    unusedExtrinsic: row.unused_extrinsic as number,
    economicTrueCost: row.economic_true_cost as number,
    rollCostMid: row.roll_cost_mid as number,
    daysAdded: row.days_added as number,
    costPerDay: row.cost_per_day as number,
    iv: row.iv as number,
    vix: row.vix as number,
    deltaAdjustmentCost: row.delta_adjustment_cost as number,
    totalRollCost: row.total_roll_cost as number,
    totalCostPerDay: row.total_cost_per_day as number,
    optimizationScore: row.optimization_score as number,
    relativeCostPct: row.relative_cost_pct != null
      ? row.relative_cost_pct as number
      : (row.current_leaps_mid as number) > 0
        ? ((row.total_cost_per_day as number) / (row.current_leaps_mid as number)) * 100
        : undefined,
    rollCostPctOfPosition: row.roll_cost_pct_of_position != null
      ? row.roll_cost_pct_of_position as number
      : (row.current_leaps_mid as number) > 0
        ? ((row.economic_true_cost as number ?? row.total_roll_cost as number) / (row.current_leaps_mid as number)) * 100
        : undefined,
    isLivePrice: row.is_live_price === 1,
    priceQuality: (row.price_quality as 'LIVE' | 'ILLIQUID' | 'CALCULATED') ?? 'CALCULATED',
    foundTargetExpiry: row.found_target_expiry as string | undefined,
    foundTargetStrike: row.found_target_strike as number | undefined,
  };
}

// ─── SETTINGS ────────────────────────────────────────────────────────────────

export function getSettings(): Omit<SystemSettings, "ticker"|"numContracts"|"targetDelta"|"targetDTE"|"rollTriggerDTE"> {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;

  return {
    sampleIntervalMinutes: parseInt(map.sampleIntervalMinutes ?? '15'),
    telegramBotToken: map.telegramBotToken ?? '',
    telegramChatId: map.telegramChatId ?? '',
    alertScoreThreshold: parseInt(map.alertScoreThreshold ?? '75'),
    costPerDayThreshold: parseFloat(map.costPerDayThreshold ?? '0.10'),
    ivThreshold: parseFloat(map.ivThreshold ?? '25'),
    isMonitoring: map.isMonitoring === 'true',
    tradingHoursStart: map.tradingHoursStart ?? '09:30',
    tradingHoursEnd: map.tradingHoursEnd ?? '16:00',
  } as any;
}

export function saveSettings(settings: any): void {
  const db = getDb();
  const insert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  const txn = db.transaction(() => {
    for (const [k, v] of Object.entries(settings)) {
      insert.run(k, String(v));
    }
  });
  txn();
}

export function logAlert(channel: string, message: string, score?: number, success = true): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO alerts_log (timestamp, channel, message, score, success)
    VALUES (?, ?, ?, ?, ?)
  `).run(new Date().toISOString(), channel, message, score ?? null, success ? 1 : 0);
}
