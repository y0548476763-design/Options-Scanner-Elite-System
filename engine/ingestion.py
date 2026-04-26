"""
================================================
LEAPS Roll Optimizer — Yahoo Finance Data Ingestion
================================================
Fetches real-time options data for LEAPS roll cost calculation.
Now supports multi-session / cross-ticker rolling.
"""

import logging
import math
from datetime import date, datetime, timedelta
from typing import Optional, Dict, Any

import yfinance as yf

logger = logging.getLogger(__name__)

def norm_cdf(x: float) -> float:
    """Normal cumulative distribution function approximation (Abramowitz & Stegun)"""
    t = 1 / (1 + 0.2316419 * abs(x))
    poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
    cdf = 1 - (1 / math.sqrt(2 * math.pi)) * math.exp(-x**2 / 2) * poly
    return cdf if x >= 0 else 1 - cdf

def calculate_bsm_price(S: float, K: float, vol: float, T_days: float, r: float = 0.045) -> float:
    """Calculates call price using Black-Scholes-Merton model"""
    try:
        T = max(0.01, T_days / 365.0) if isinstance(T_days, int) else max(0.01, T_days)
        sigma = max(0.05, vol)
        d1 = (math.log(S / K) + (r + 0.5 * sigma**2) * T) / (sigma * math.sqrt(T))
        d2 = d1 - sigma * math.sqrt(T)
        price = S * norm_cdf(d1) - K * math.exp(-r * T) * norm_cdf(d2)
        return max(0.01, float(price))
    except (ValueError, ZeroDivisionError, OverflowError):
        return max(0.01, S - K) if S > K else 0.01

def calculate_bsm_delta(S: float, K: float, vol: float, T_days: int, r: float = 0.045) -> float:
    """Calculates call delta using Black-Scholes-Merton model"""
    try:
        T = max(0.01, T_days / 365.0)
        sigma = max(0.05, vol)
        d1 = (math.log(S / K) + (r + 0.5 * sigma**2) * T) / (sigma * math.sqrt(T))
        return float(norm_cdf(d1))
    except (ValueError, ZeroDivisionError, OverflowError):
        return 0.5 # Neutral fallback

def get_spot_price(ticker: str) -> float:
    try:
        tk = yf.Ticker(ticker)
        info = tk.fast_info
        price = info.last_price
        if price and price > 0:
            return float(price)
        hist = tk.history(period="1d", interval="1m")
        if not hist.empty:
            return float(hist["Close"].iloc[-1])
        raise ValueError(f"Could not get price for {ticker}")
    except Exception as e:
        logger.error(f"Error getting spot price for {ticker}: {e}")
        return 0.0

def get_vix() -> float:
    try:
        vix = yf.Ticker("^VIX")
        info = vix.fast_info
        val = info.last_price
        if val and val > 0: return float(val)
        hist = vix.history(period="1d", interval="1m")
        if not hist.empty: return float(hist["Close"].iloc[-1])
        return 18.0
    except:
        return 18.0

def find_nearest_expiry(expirations: list[str], target_dte: int) -> Optional[str]:
    today = date.today()
    target_date = today + timedelta(days=target_dte)
    best_exp = None
    best_diff = float("inf")
    
    for exp_str in expirations:
        try:
            exp_date = datetime.strptime(exp_str, "%Y-%m-%d").date()
            diff = abs((exp_date - target_date).days)
            if diff < best_diff:
                best_diff = diff
                best_exp = exp_str
        except ValueError:
            continue
    return best_exp

def find_exact_strike(option_chain, target_strike: float, spot_price: float = 0, actual_dte: int = 0) -> Optional[dict]:
    """Finds exact strike for the current holding, with BSM fallback for pricing/IV."""
    df = option_chain.calls
    if df is None or df.empty: return None
    
    # Needs exact match or closes
    df["strike_diff"] = (df["strike"] - target_strike).abs()
    row = df.loc[df["strike_diff"].idxmin()]
    
    iv_val = float(row.get("impliedVolatility", 0.0))
    if math.isnan(iv_val) or iv_val < 0.02:
        try:
            median_iv = float(df["impliedVolatility"].median())
            iv_val = median_iv if median_iv > 0.05 else 0.30
        except:
            iv_val = 0.30
            
    delta_val = float(row.get("delta", 0.8))
    if math.isnan(delta_val): delta_val = 0.8
    
    bid_val  = float(row["bid"])
    ask_val  = float(row["ask"])
    mid_val  = (bid_val + ask_val) / 2

    # Robust Fallback: If no real bid/ask, use Black-Scholes for the mid price
    # ALSO: Handle the "Negative Extrinsic" case where mid < intrinsic due to stale quotes.
    # This prevents cost spikes/drops in deeply ITM LEAPS.
    intrinsic = max(0, spot_price - float(row["strike"]))
    is_live = bid_val > 0.10 and ask_val > 0.10 and (ask_val - bid_val) < ask_val * 0.5
    
    # If price is below intrinsic or missing/bad bid-ask, use BSM
    is_impossible_price = mid_val < intrinsic - 0.05
    
    if (not is_live or is_impossible_price) and (bid_val <= 0 or ask_val <= 0 or is_impossible_price) and spot_price > 0:
        # Calculate BSM price
        T = max(0.01, actual_dte / 365.0)
        r = 0.045
        try:
            mid_val = calculate_bsm_price(spot_price, float(row["strike"]), iv_val, T, r)
            quality = "CALCULATED" if not is_impossible_price else "CALCULATED (STALE_DATA)"
        except:
            mid_val = float(row.get("lastPrice", mid_val))
            quality = "STALE_LAST"
    else:
        quality = "LIVE" if is_live else "ILLIQUID"

    return {
        "strike": float(row["strike"]),
        "bid": bid_val,
        "ask": ask_val,
        "mid": mid_val,
        "delta": delta_val,
        "theta": float(row.get("theta", -0.015)),
        "impliedVolatility": iv_val * 100,
        "isLivePrice": is_live,
        "priceQuality": quality,
    }

def find_target_strike(option_chain, spot_price: float, target_delta: float, target_actual_dte: int) -> Optional[dict]:
    """Finds target by delta, prioritizing Yahoo's native delta if available."""
    df = option_chain.calls
    if df is None or df.empty: return None
    
    # 1. Try using Yahoo provided delta first
    if "delta" in df.columns and df["delta"].notna().any():
        df_valid = df[df["delta"].notna()].copy()
        df_valid["delta_diff"] = (df_valid["delta"] - target_delta).abs()
        row = df_valid.loc[df_valid["delta_diff"].idxmin()]
        bid_val = float(row["bid"])
        ask_val = float(row["ask"])
        mid_val = (bid_val + ask_val) / 2
        iv_val = float(row.get("impliedVolatility", 0.0))
        intrinsic = max(0, spot_price - float(row["strike"]))
        
        is_live = bid_val > 0.10 and ask_val > 0.10 and (ask_val - bid_val) < ask_val * 0.5
        is_impossible_price = mid_val < intrinsic - 0.05
        quality = "LIVE" if is_live else ("ILLIQUID" if (bid_val > 0 or ask_val > 0) else "CALCULATED")

        if (not is_live or is_impossible_price) and (bid_val <= 0 or ask_val <= 0 or is_impossible_price) and spot_price > 0:
            try:
                mid_val = calculate_bsm_price(spot_price, float(row["strike"]), iv_val, target_actual_dte / 365.0, 0.045)
                quality = "CALCULATED" if not is_impossible_price else "CALCULATED (STALE_DATA)"
            except:
                mid_val = float(row.get("lastPrice", mid_val))
                quality = "STALE_LAST"

        return {
            "strike": float(row["strike"]),
            "bid": bid_val,
            "ask": ask_val,
            "mid": mid_val,
            "delta": float(row["delta"]),
            "actual_found_delta": float(row["delta"]),
            "is_delta_calculated": False,
            "theta": float(row.get("theta", -0.015)),
            "impliedVolatility": iv_val * 100,
            "isLivePrice": is_live,
            "priceQuality": quality,
        }
    
    # 2. BSM Fallback with IV Smoothing
    # Use median IV of the chain to avoid "stray" noisy data on individual strikes
    sigma_baseline = float(df["impliedVolatility"].median()) if "impliedVolatility" in df else 0.4
    if sigma_baseline < 0.05: sigma_baseline = 0.4 # Minimum floor for stability

    best_delta = 0
    best_diff = 100
    best_row = None
    
    T = max(0.01, target_actual_dte / 365.0)
    r = 0.045
    
    for _, row in df.iterrows():
        K = float(row["strike"])
        # Use smoothed IV for ITM evaluation
        vol = sigma_baseline 
        
        try:
            d1 = (math.log(spot_price / K) + (r + 0.5 * vol**2) * T) / (vol * math.sqrt(T))
            calc_delta = float(norm_cdf(d1))
            diff = abs(calc_delta - target_delta)
            if diff < best_diff:
                best_diff = diff
                best_delta = calc_delta
                best_row = row
        except:
            continue

    if best_row is None: return None

    bid_val = float(best_row["bid"])
    ask_val = float(best_row["ask"])
    mid_val = (bid_val + ask_val) / 2
    iv_val = float(best_row.get("impliedVolatility", sigma_baseline))
    intrinsic = max(0, spot_price - float(best_row["strike"]))
    
    is_live = bid_val > 0.10 and ask_val > 0.10 and (ask_val - bid_val) < ask_val * 0.5
    is_impossible_price = mid_val < intrinsic - 0.05
    quality = "LIVE" if is_live else ("ILLIQUID" if (bid_val > 0 or ask_val > 0) else "CALCULATED")

    if (not is_live or is_impossible_price) and (bid_val <= 0 or ask_val <= 0 or is_impossible_price) and spot_price > 0:
        try:
            mid_val = calculate_bsm_price(spot_price, float(best_row["strike"]), iv_val, target_actual_dte / 365.0, 0.045)
            quality = "CALCULATED" if not is_impossible_price else "CALCULATED (STALE_DATA)"
        except:
            mid_val = float(best_row.get("lastPrice", mid_val))
            quality = "STALE_LAST"

    return {
        "strike": float(best_row["strike"]),
        "bid": bid_val,
        "ask": ask_val,
        "mid": mid_val,
        "delta": float(target_delta), # The goal
        "actual_found_delta": float(best_delta),
        "is_delta_calculated": True,
        "theta": float(best_row.get("theta", -0.015)),
        "impliedVolatility": iv_val * 100,
        "isLivePrice": is_live,
        "priceQuality": quality,
    }

def fetch_session_data(session: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    Fetch data for a specific rolling session.
    """
    logger.info(f"Fetching data for Session [{session['name']}]: {session['sourceTicker']} -> {session['targetTicker']}")
    
    try:
        source_spot = get_spot_price(session["sourceTicker"])
        target_spot = get_spot_price(session["targetTicker"]) if session["sourceTicker"] != session["targetTicker"] else source_spot
        vix = get_vix()

        today = date.today()
        # NEW: Dynamic DTE based on expiration date
        source_expiry_date = datetime.strptime(session["sourceExpiry"], "%Y-%m-%d").date()
        src_actual_dte = (source_expiry_date - today).days

        # Fetch Source Options
        src_tk = yf.Ticker(session["sourceTicker"])
        src_exps = src_tk.options
        if not src_exps:
            logger.error(f"No source options for {session['sourceTicker']}")
            return None
            
        # Match EXACT expiry if possible
        src_exp = session["sourceExpiry"] if session["sourceExpiry"] in src_exps else find_nearest_expiry(list(src_exps), src_actual_dte)
        
        if not src_exp: return None
        
        # Real-world DTE recalculation based on actual found expiry
        real_src_date = datetime.strptime(src_exp, "%Y-%m-%d").date()
        src_actual_dte = (real_src_date - today).days
        
        src_chain = src_tk.option_chain(src_exp)
        src_data = find_exact_strike(src_chain, session["sourceStrike"], source_spot, src_actual_dte)
        if not src_data: return None

        # Fetch Target Options
        tgt_tk = yf.Ticker(session["targetTicker"])
        tgt_exps = tgt_tk.options
        if not tgt_exps:
            logger.error(f"No target options for {session['targetTicker']}")
            return None
            
        # Target Expirations: 540 for target, 360 for reference point
        tgt_exp_540 = find_nearest_expiry(list(tgt_exps), 540)
        tgt_exp_360 = find_nearest_expiry(list(tgt_exps), 360)
        
        if not tgt_exp_540 or not tgt_exp_360:
            logger.error(f"Could not find target expirations for {session['targetTicker']}")
            return None
            
        tgt_actual_dte_540 = (datetime.strptime(tgt_exp_540, "%Y-%m-%d").date() - today).days
        tgt_actual_dte_360 = (datetime.strptime(tgt_exp_360, "%Y-%m-%d").date() - today).days

        # 1. Find Strike K at 540 DTE for Delta ~0.8
        tgt_chain_540 = tgt_tk.option_chain(tgt_exp_540)
        tgt_data_540 = find_target_strike(tgt_chain_540, target_spot, session["targetDelta"], tgt_actual_dte_540)
        if not tgt_data_540: return None
        
        target_strike_K = tgt_data_540["strike"]

        # 2. Get price of SAME strike K at the 360 DTE reference point
        tgt_chain_360 = tgt_tk.option_chain(tgt_exp_360)
        tgt_data_360 = find_exact_strike(tgt_chain_360, target_strike_K, target_spot, tgt_actual_dte_360)
        if not tgt_data_360:
             # Fallback to nearest if exact strike missing
             tgt_data_360 = find_target_strike(tgt_chain_360, target_spot, session["targetDelta"], tgt_actual_dte_360)
        
        if not tgt_data_360: return None

        # Estimate source delta if missing
        ds = src_data["delta"]
        if ds == 0.8:  # default placeholder meant we didn't have it
           try:
               src_data["delta"] = calculate_bsm_delta(
                   source_spot, 
                   src_data["strike"], 
                   src_data["impliedVolatility"]/100, 
                   src_actual_dte
               )
           except:
               src_data["delta"] = 0.8

        return {
            "sessionId": session["id"],
            "sourceTicker": session["sourceTicker"],
            "ticker": session["targetTicker"], 
            "spot_price": source_spot,
            "target_spot_price": target_spot,
            "vix": vix,
            "iv": tgt_data_540["impliedVolatility"],
            "current_dte": src_actual_dte,
            "current_strike": src_data["strike"],
            "current_mid": src_data["mid"],
            "current_ask": src_data.get("ask", src_data["mid"]),
            "current_delta": src_data["delta"],
            "current_theta": src_data["theta"],
            "current_iv": src_data["impliedVolatility"],
            # --- Price Quality of SOURCE LEAPS (user's real holding) ---
            "is_live_price": src_data.get("isLivePrice", False),
            "price_quality": src_data.get("priceQuality", "CALCULATED"),
            "new_dte": tgt_actual_dte_540,
            "new_strike": tgt_data_540["strike"],
            "new_mid": tgt_data_540["mid"],
            "new_ask": tgt_data_540.get("ask", tgt_data_540["mid"]),
            "new_delta": tgt_data_540["delta"],
            "actualFoundDelta": tgt_data_540.get("actual_found_delta", tgt_data_540["delta"]),
            "isDeltaCalculated": tgt_data_540.get("is_delta_calculated", False),
            # --- Target LEAPS info (which contract was actually evaluated) ---
            "found_target_expiry": tgt_exp_540,
            "found_target_strike": tgt_data_540["strike"],
            "forward_mid_360": tgt_data_360["mid"],
            "forward_theta_360": tgt_data_360.get("theta", -0.012),
        }
    except Exception as e:
        logger.error(f"Ingestion error for session {session['id']}: {e}")
        return None
