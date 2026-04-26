import math
from datetime import datetime

def black_scholes_extrinsic(s, k, t, v, r=0.045):
    """
    Simplified extrinsic calculation for deep ITM LEAPS.
    For deep ITM, Mid approx = (S - K) + Extrinsic
    Extrinsic is basically the time value.
    We'll use a simplified square root of time model for extrinsic to simulate reality.
    Extrinsic proportional to IV * sqrt(T)
    """
    # In reality, extrinsic is Vol * S * sqrt(T) * constant
    # We'll use a constant that gives reasonable LEAPS extrinsic (e.g. $10-20 for 1 year)
    return v * s * math.sqrt(t) * 0.4

def simulate_stabilized_model():
    spot = 200
    strike = 160 # Deep ITM
    iv = 0.30
    extension_days = 180
    
    # Baseline 360 DTE
    ext_360 = black_scholes_extrinsic(spot, strike, 360/365, iv)
    # Target 540 DTE
    ext_540 = black_scholes_extrinsic(spot, strike, 540/365, iv)
    
    print(f"--- Simulation: Spot ${spot}, Strike ${strike}, IV {iv*100}% ---")
    print(f"Extrinsic(360): ${ext_360:.2f}, Extrinsic(540): ${ext_540:.2f}")
    print(f"{'DaysTo360':>10} | {'Cash Debit':>12} | {'Gap Ext.':>12} | {'Total Bridge':>12} | {'Daily Cost':>12}")
    print("-" * 75)
    
    results = []
    
    for days_to_360 in [60, 45, 30, 15, 5, 0]:
        current_dte = 360 + days_to_360
        ext_current = black_scholes_extrinsic(spot, strike, current_dte/365, iv)
        
        # Theta at point (derivative of extrinsic)
        # d/dt(v*s*sqrt(t)*c) = v*s*c * 0.5 / sqrt(t)
        theta_per_year = (iv * spot * 0.4 * 0.5) / math.sqrt(current_dte/365)
        theta_per_day = theta_per_year / 365
        
        cash_debit = ext_540 - ext_current
        gap_extrinsic = days_to_360 * theta_per_day
        
        numerator = cash_debit + gap_extrinsic
        denominator = 180 
        
        stabilized_cost = numerator / denominator
        
        print(f"{days_to_360:10d} | {cash_debit:12.3f} | {gap_extrinsic:12.3f} | {numerator:12.3f} | {stabilized_cost:12.6f}")
        results.append(stabilized_cost)

    # Check stability
    max_diff = max(results) - min(results)
    avg = sum(results) / len(results)
    variance = max_diff / avg
    
    print("-" * 75)
    print(f"Metric Stability: {variance:.2%}")
    if variance < 0.05:
        print("✅ SUCCESS: The stabilized model is mathematically consistent across the rolling window.")
    else:
        print("⚠️ WARNING: The model shows drift over time.")

if __name__ == "__main__":
    simulate_stabilized_model()
