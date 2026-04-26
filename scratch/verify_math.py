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

# Mock session data based on the screenshot
test_session = {
    "id": 2,
    "name": "גוגל",
    "sourceTicker": "googl",
    "sourceStrike": 260.0,
    "sourceExpiry": "2026-06-19",
    "targetTicker": "googl",
    "targetDelta": 0.8,
    "targetDTE": 540,
    "numContracts": 3,
    "isActive": 1
}

print("Testing Adjusted Strike & Delta Logic...")
raw = ingestion.fetch_session_data(test_session)
if raw:
    print("\nINGESTION OUTPUT:")
    print(f"  Spot Price: {raw['spot_price']}")
    print(f"  Picked Strike: {raw['new_strike']}")
    print(f"  Actual Found Delta: {raw['actualFoundDelta']}")
    print(f"  Is Calculated: {raw['isDeltaCalculated']}")
    
    sample = calculate_roll_sample(raw)
    print("\nCALCULATED SAMPLE:")
    print(f"  Roll Cost (Forward): ${sample['rollCostMid']}")
    print(f"  Total Roll Cost (Positive): {sample['totalRollCost']}")
    print(f"  Actual Delta Display: {sample['actualFoundDelta']}")
else:
    print("Failed to fetch data.")
