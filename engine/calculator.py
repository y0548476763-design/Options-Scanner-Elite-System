"""
================================================
LEAPS Roll Optimizer — Roll Cost Calculator
================================================
Computes all roll metrics from raw ingestion data.
"""

import logging
from datetime import datetime

logger = logging.getLogger(__name__)

def calculate_roll_sample(raw: dict) -> dict:
    """Implement Stabilized Daily Cost Model: (CashDebit + OldGapExtrinsic) / (180 + OldGapDays)."""
    spot = raw["target_spot_price"]
    current_dte = raw["current_dte"]
    new_dte     = raw["new_dte"]
    current_mid = raw["current_mid"]
    new_mid     = raw["new_mid"]
    current_theta = abs(raw["current_theta"])
    fwd_theta = abs(raw.get("forward_theta_360", 0.012))
    
    # 1. Cash Debit (Market transaction)
    cash_debit = new_mid - current_mid
    
    # 2. True Time Cost (Extrinsic Debit)
    current_intrinsic = max(0, spot - raw["current_strike"])
    new_intrinsic = max(0, spot - raw["new_strike"])
    
    current_extrinsic = max(0, current_mid - current_intrinsic)
    new_extrinsic = max(0, new_mid - new_intrinsic)
    
    extrinsic_debit = new_extrinsic - current_extrinsic
    
    # 3. Old Gap Extrinsic (Value from Today until 360 baseline)
    days_to_360 = max(0, current_dte - 360)
    old_gap_extrinsic = days_to_360 * current_theta
    
    # 4. Stabilized Formula: Normalized to the 180-day extension window
    # Numerator: Total time value purchased (Extrinsic Debit) + bridging gap
    # Denominator: Fixed 180-day extension (for statistical stabilization)
    numerator = max(0.01, extrinsic_debit + old_gap_extrinsic)
    denominator = 180 
    
    stabilized_daily_cost = numerator / denominator
    
    # 4. Friction/Slippage Context
    spread_friction = (raw["current_ask"] - current_mid) + (raw["new_ask"] - new_mid)
    
    # 5. Relative Cost Metrics
    # How expensive is this roll relative to the size of the existing position?
    relative_cost_pct = (stabilized_daily_cost / current_mid) * 100 if current_mid > 0 else 0
    roll_cost_pct = (numerator / current_mid) * 100 if current_mid > 0 else 0
    
    # 6. Signal Logic: Relative Optimization vs Moving Average
    is_cap_ext = raw["current_delta"] > 0.90
    
    # We will let the frontend's statistical 'Hunter' logic drive the final boolean
    # But we provide a baseline here based on current bleed
    is_optimal = is_cap_ext or (stabilized_daily_cost < current_theta)
    
    score = 90 if is_cap_ext else (75 if is_optimal else 40)
    now = datetime.utcnow().isoformat() + "Z"
    
    return {
        "sessionId":            raw["sessionId"],
        "timestamp":            now,
        "ticker":               raw["ticker"],
        "sourceTicker":         raw["sourceTicker"],
        "spotPrice":            round(raw["spot_price"], 2),
        "targetSpotPrice":      round(spot, 2),
        
        "currentLeapsStrike":   raw["current_strike"],
        "currentLeapsDTE":      current_dte,
        "currentLeapsMid":      round(current_mid, 3),
        "currentLeapsDelta":    round(raw["current_delta"], 4),
        "currentLeapsTheta":    round(raw["current_theta"], 4),
        "currentLeapsIV":       round(raw["current_iv"], 2),
        
        "newLeapsStrike":       raw["new_strike"],
        "newLeapsDTE":          new_dte,
        "newLeapsMid":          round(new_mid, 3),
        "newLeapsDelta":        round(raw["new_delta"], 4),
        "actualFoundDelta":     round(raw.get("actualFoundDelta", raw["new_delta"]), 4),
        "isDeltaCalculated":    raw.get("isDeltaCalculated", False),
        
        # Economic Metrics
        "cashDebit":            round(cash_debit, 3),
        "unusedExtrinsic":      round(old_gap_extrinsic, 3),
        "extrinsicDebit":       round(extrinsic_debit, 3), 
        "economicTrueCost":     round(numerator, 3), # Total budget
        "daysGained":           denominator, # The budget period
        "ecpd":                 0.0, # Legacy compat
        "isEcpdOptimal":        False,
        
        # Friction Context
        "spreadFriction":       round(spread_friction, 3),
        "forwardTheta":         round(fwd_theta, 4),
        "thetaSavings":         round((current_theta - fwd_theta) * 30, 3),
        "isCapitalExtraction":  is_cap_ext,
        
        # Relative Cost Metrics
        "relativeCostPct":       round(relative_cost_pct, 4),
        "rollCostPctOfPosition": round(roll_cost_pct, 3),
        
        # Price Quality (from ingestion)
        "isLivePrice":          raw.get("is_live_price", False),
        "priceQuality":         raw.get("price_quality", "CALCULATED"),
        
        # Found Target Info
        "foundTargetExpiry":    raw.get("found_target_expiry"),
        "foundTargetStrike":    raw.get("found_target_strike"),
        
        # Final Normalized Metrics
        "rollCostMid":          round(numerator, 3),
        "daysAdded":            denominator,
        "costPerDay":           round(stabilized_daily_cost, 5),
        
        "iv":                   round(raw["iv"], 2),
        "vix":                  round(raw["vix"], 2),
        
        "deltaAdjustmentCost":  0.0,
        "totalRollCost":        round(numerator, 3),
        "totalCostPerDay":      round(stabilized_daily_cost, 5),
        
        "optimizationScore":    score,
    }

def should_alert(sample: dict, history_avg_cost_per_day: float, score: int, threshold: int = 75) -> bool:
    if score >= threshold: return True
    if history_avg_cost_per_day > 0 and sample["totalCostPerDay"] < history_avg_cost_per_day * 0.80: return True
    return False

def format_alert_message(sample: dict, signal: dict, session_name: str) -> str:
    score     = signal.get("score", 0)
    signal_t  = signal.get("signalType", "MONITORING")
    fair_mid  = sample.get("rollCostMid", 0)
    reasons   = signal.get("reasons", [])
    
    emoji_map = {"ROLL_NOW": "🎯🟢", "MONITORING": "👁🟡", "WAIT": "⏳🟠", "STRONG_WAIT": "🚫🔴"}
    emoji = emoji_map.get(signal_t, "📡")
    
    lines = [
        f"{emoji} *LEAPS Roll Optimizer — סשן: {session_name}*",
        f"🔄 גלגול מ־{sample['sourceTicker']} ל־{sample['ticker']}",
        "",
        f"📊 ציון אופטימיזציה: *{score}/100*",
        f"💰 מחיר אמצע הוגן: *${fair_mid:.2f}* לחוזה",
        f"⏳ עלות יומית מיוצבת: *${sample['totalCostPerDay']:.4f}*",
        f"📌 (נורמלי לתוספת של 180 יום)",
    ]
    
    # Add relative cost if available
    rel_pct = sample.get('relativeCostPct')
    roll_pct = sample.get('rollCostPctOfPosition')
    new_mid  = sample.get('newLeapsMid', 0)
    if rel_pct is not None:
        lines.append(f"📐 עלות יחסית לפוזיציה: *{rel_pct:.4f}%/יום* | גלגול שלם: {roll_pct:.2f}%")
    if new_mid:
        lines.append(f"🆕 מחיר ליפס יעד (אמצע): *${new_mid:.2f}*")
        price_quality = sample.get('priceQuality', 'CALCULATED')
        quality_emoji = '🟢' if price_quality == 'LIVE' else '🟡' if price_quality == 'ILLIQUID' else '🔴'
        lines.append(f"{quality_emoji} איכות נתון: {price_quality}")
    if sample.get('foundTargetExpiry'):
        lines.append(f"📅 ליפס יעד שנבחר: {sample['foundTargetStrike']}$ / {sample['foundTargetExpiry']}")

    lines += [
        f"🌊 IV (יעד): *{sample['iv']:.1f}%*  |  VIX: *{sample['vix']:.1f}*",
        f"📈 מחיר מניית יעד: *${sample['targetSpotPrice']:.2f}*",
        "",
    ]
    if reasons:
        lines.append("✅ *גורמים חיוביים:*")
        for r in reasons: lines.append(f"  • {r}")
        lines.append("")
    
    lines.append("⚡ *המלצה: גלגל עכשיו!*" if signal_t == "ROLL_NOW" else f"📌 המלצה: {signal_t}")
    lines.append(f"\n_עודכן: {sample['timestamp'][:16].replace('T', ' ')} UTC_")
    
    return "\n".join(lines)
