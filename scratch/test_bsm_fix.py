import math
from engine.ingestion import calculate_bsm_price, norm_cdf

def test_bsm_fallback():
    # GOOGL price in April 2026 ~ 327
    S = 327.0
    K = 260.0
    vol = 0.45 
    T_days = 429
    r = 0.045
    
    price = calculate_bsm_price(S, K, vol, T_days, r)
    print(f"BSM Price for ITM Call (S={S}, K={K}, IV={vol*100}%): ${price:.2f}")
    
    # OTM Case
    S_otm = 177.0
    price_otm = calculate_bsm_price(S_otm, K, vol, T_days, r)
    print(f"BSM Price for OTM Call (S={S_otm}, K={K}, IV={vol*100}%): ${price_otm:.2f}")

    # The issue leg: what if IV was 0?
    price_zero_iv = calculate_bsm_price(S, K, 0.0, T_days, r)
    print(f"BSM Price with 0% IV (Intrinsic only): ${price_zero_iv:.2f}")

if __name__ == "__main__":
    test_bsm_fallback()
