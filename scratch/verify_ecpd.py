import sys
import os

# Adjust path to import from engine folder
current_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.dirname(current_dir)
sys.path.append(os.path.join(project_root, 'engine'))

import ingestion
from calculator import calculate_roll_sample
import logging

logging.basicConfig(level=logging.INFO)

# Test Data (Mocking a real scenario)
# Spot: 320
# Old: Strike 250, Mid 75, DTE 365, Theta -0.05
# New: Strike 250, Mid 100, DTE 545, Theta -0.03
test_raw = {
    "sessionId": 1,
    "ticker": "GOOGL",
    "sourceTicker": "GOOGL",
    "spot_price": 320.0,
    "target_spot_price": 320.0,
    "vix": 18.0,
    "iv": 25.0,
    
    "current_strike": 250.0,
    "current_dte": 365,
    "current_mid": 75.0, # (Intrinsic 70 + Extrinsic 5)
    "current_delta": 0.8,
    "current_theta": -0.05, # Daily bleed $0.05
    "current_iv": 22.0,
    
    "new_strike": 250.0,
    "new_dte": 545, # Days Gained = 545 - 365 = 180
    "new_mid": 86.0, # (Intrinsic 70 + Extrinsic 16)
    "new_delta": 0.8,
}

print("Testing E-CPD Protocol Math...")
# Extrinsic Old: 75 - (320-250) = 5
# Extrinsic New: 86 - (320-250) = 16
# Debit: 11
# Gained: 180
# E-CPD: 11 / 180 = 0.0611
# Theta: 0.05
# Signal: 0.061 > 0.05 -> False (WAIT)

sample = calculate_roll_sample(test_raw)
print(f"\nExtrinsic Debit: ${sample['extrinsicDebit']}")
print(f"Days Gained: {sample['daysGained']}")
print(f"E-CPD: ${sample['ecpd']}")
print(f"Current Theta: {test_raw['current_theta']}")
print(f"Is Optimal: {sample['isEcpdOptimal']}")
print(f"Score: {sample['optimizationScore']}")

# Now try a "cheap" scenario
test_raw["new_mid"] = 80.0 
# New Extrinsic: 80 - 70 = 10
# Debit: 10 - 5 = 5
# E-CPD: 5 / 180 = 0.0277
# 0.027 < 0.05 -> True (ROLL NOW)

sample2 = calculate_roll_sample(test_raw)
print(f"\nScenario 2 (Cheap):")
print(f"E-CPD: ${sample2['ecpd']}")
print(f"Is Optimal: {sample2['isEcpdOptimal']}")
print(f"Score: {sample2['optimizationScore']}")
